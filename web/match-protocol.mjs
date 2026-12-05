// The desktop renderer uses one-based player IDs, degrees, equipment slots and event
// records. The simulation uses zero-based IDs, radians and continuous input.
import {EventList, GameOverReason, InventorySlot, PauseReason, SoundType} from '../www/assets/js/Enums.js'
import {equipment} from './simulation/Equipment.mjs'
import {grenadeEvents} from './grenade-protocol.mjs'

const radians = Math.PI / 180
const degrees = n => Math.round((n ?? 0) / radians * 100) / 100
const id = value => Number.isInteger(value) && value >= 0 ? value + 1 : null
const point = p => ({x: p.x, y: p.y ?? 0, z: p.z})
const flat = ([x, z]) => ({x, y: 0, z})
const event = (code, data = {}) => ({code, data})
const weaponIds = {pistol: 4, shotgun: 9, smg: 8}
const attacker = p => p.stamina != null || p.feed != null ? p.zombie : p.isAttacker ?? p.zombie
const alarmMode = mode => mode === 'infection' || mode.startsWith('zombie-alarm')

function playerState(p) {
    const itemId = p.gunId ?? weaponIds[p.gun] ?? 1
    const slot = p.slot ?? (itemId === 1 ? 0 : itemId === 4 ? 2 : 1)
    const item = {id: itemId, slot}
    const slots = {0: {id: 1, slot: 0}}
    for (const [key, entry] of Object.entries(p.inventory ?? {})) {
        if (entry) slots[key] = {id: entry.id, slot: Number(key), pcs: entry.pcs ?? entry.quantity ?? 1}
    }
    slots[slot] = {...slots[slot],...item}
    if (p.kit) slots[InventorySlot.SLOT_KIT] = {id: 51, slot: InventorySlot.SLOT_KIT}
    return {
        id: id(p.id), color: 1 + (p.id % 5), isBot: !!p.bot, isAttacker: !!attacker(p), position: {...point(p),y:(p.y ?? 0)+(p.air ?? 0)},
        look: {horizontal: (degrees(p.yaw) % 360 + 360) % 360, vertical: degrees(p.pitch)},
        health: p.hp, sight: (p.headHeight ?? (p.crouch ? 140 : 190))-10, money: p.money ?? 0, armor: p.armor ?? 0,
        armorType: p.helmet ? 2 : p.armor ? 1 : 0, canBuy: !!p.buyAllowed, canPlant: !!p.canPlant,
        item, slots, canAttack: p.hp > 0 && !p.reloadAt, ammo: p.ammo ?? null, ammoReserve: p.reserve ?? null,
        isReloading: !!p.reloadAt, scopeLevel: p.scope ?? 0,
        ...(p.stamina != null || p.feed != null ? {
            alarmAbility: {stamina: p.stamina, feed: p.feed, activeMs: p.panicActive ? 1000 : 0,
                cooldownMs: 1000 * (p.lungeCooldown ?? p.panicCooldown ?? 0),
                berserkMs: 1000 * (p.berserkSeconds ?? 0), meal: p.meal ?? undefined},
            ammoType: {pistol:'light', smg:'light', shotgun:'shells'}[p.gun],
        } : {}),
    }
}

function alarmState(s, layout, variant) {
    const authored = layout.zombieAlarm?.objectives ?? []
    let objective = null
    if (s.objective) {
        const stage = authored[s.stage]
        objective = {...s.objective, position:point(s.objective), index:s.stage+1, total:authored.length}
        if (stage?.kind === 'deliver') Object.assign(objective, {destination:flat(stage.position),
            pickup:s.holder == null ? point(s.objective) : flat(stage.pickup), carrierId:id(s.holder)})
    }
    return {variant, remainingMs: s.remaining * 1000, reinforcements: s.reinforcements ?? null,
        carriers: s.players.filter(p => p.carrier).map(p => id(p.id)),
        respawning: s.players.filter(p => !p.hp && p.respawnAt).map(p => id(p.id)),
        turning:s.players.filter(p => p.turnSeconds).map(p => ({id:id(p.id), ms:1000*p.turnSeconds})),
        spotted:(s.spotted ?? []).map(p => ({id:id(p.id), ms:1000*p.seconds})),
        field:{objective, supplies:(s.supplies ?? []).map(p => ({...p, position:point(p), ammoType:p.type}))},
        barricades:(s.barricades ?? []).map(b => ({...b, position: b.position ?? point(b)})),
        furniture:(s.furniture ?? []).map(p => ({...p, position:[p.x, p.y ?? 0, p.z]}))}
}

export class PacedSnapshots {
    #awaiting = false
    #pending = null
    #elapsedTicks = 0

    offer(frame) {
        this.#elapsedTicks += frame.elapsedTicks ?? 1
        // An event carries its own roster and supersedes any older unsent pose.
        if (frame.events.length) return this.#take(frame)
        this.#pending = frame
        return this.#flushPose()
    }

    acknowledge() {
        this.#awaiting = false
        return this.#flushPose()
    }

    #flushPose() {
        if (this.#awaiting || !this.#pending) return null
        this.#awaiting = true
        return this.#take(this.#pending)
    }

    #take(frame) {
        this.#pending = null
        frame.elapsedTicks = this.#elapsedTicks
        this.#elapsedTicks = 0
        return frame
    }
}

export class MatchProtocol {
    constructor({playerId, mode, map, settings = {}, playerCount, layout = {}}) {
        Object.assign(this, {playerId, mode, map, playerCount, layout})
        this.settings = {...settings}
        delete this.settings.zombie_alarm_spawn_seed
        this.yaw = this.pitch = 0
        this.crouch = this.walk = false
        this.round = 0
        this.history = {}
    }

    command(text) {
        if (typeof text !== 'string' || text.length > 960) return []
        const input = {forward:0, right:0, use:false, fire:false, jump:false}
        let {yaw, pitch, walk, crouch} = this
        const actions = []
        for (const part of text ? text.split('|') : []) {
            const [key, ...args] = part.split(' ')
            if (key === 'look') {
                if (args.length !== 2 || args.some(n => !n || !Number.isFinite(Number(n)))) return []
                yaw = Number(args[0]) % 360 * radians
                pitch = Math.max(-90, Math.min(90, Number(args[1]))) * radians
            } else if (['buy', 'equip', 'alarmAmmo'].includes(key)) {
                if (args.length !== 1 || !/^\d{1,3}$/.test(args[0])) return []
                const n = Number(args[0])
                const action = key === 'buy' ? 'buy:' + n : key === 'equip' ? 'equip:' + n : {0:'unload',1:'drop1',5:'drop5'}[n]
                if (action) actions.push(action)
            } else {
                if (args.length) return []
                switch (key) {
                    case 'forward': input.forward = 1; break
                    case 'backward': input.forward = -1; break
                    case 'left': input.right = -1; break
                    case 'right': input.right = 1; break
                    case 'use': input.use = true; break
                    case 'jump': input.jump = true; break
                    case 'attack': input.fire = true; break
                    case 'attack2': input.secondary = true; actions.push('scope'); break
                    case 'stand': crouch = false; break
                    case 'crouch': crouch = true; break
                    case 'walk': walk = true; break
                    case 'run': walk = false; break
                    case 'reload': actions.push('reload'); break
                    case 'drop': actions.push('dropCargo'); break
                    case 'alarmAbility': actions.push('panic'); break
                    case 'alarmHorde': actions.push('horde'); break
                    default: return []
                }
            }
        }
        Object.assign(this, {yaw,pitch,walk,crouch})
        return [{kind:'input', input:{...input, yaw,pitch,walk,crouch,sprint:!walk}}, ...actions.map(action => ({kind:'action', action}))]
    }

    snapshot(message) {
        const frame = this.frame(message)
        return frame ? JSON.stringify(frame) : null
    }

    frame(message) {
        if (message.kind === 'start') {
            this.playerId = message.playerId
            this.start = message
            if (!message.player) return null
            return {players:[], events:[this.startEvent(message.player)]}
        }
        if (message.kind !== 'snapshot') return null
        const s = message.state
        const events = []
        if (this.start) events.push(this.startEvent(s.players[this.playerId]))
        const players = s.players.map(playerState)
        const rows = s.players.map(p => ({id:id(p.id),kills:p.kills ?? 0,deaths:p.deaths ?? 0,damage:p.damage ?? 0}))
        const tally = [s.scores?.defenders ?? 0, s.scores?.attackers ?? 0]
        const halftime = this.settings.swap_teams_at_halftime !== false && s.round > Math.floor(s.rounds / 2) && s.rounds > 1
        const score = {score:tally, history:this.history, firstHalfScore:this.firstHalf ?? tally,
            secondHalfScore:this.firstHalf ? tally.map((n,i) => n - this.firstHalf[1-i]) : [],
            halfTimeRoundNumber:halftime ? Math.floor(s.rounds/2) : null, lossBonus:s.lossBonus ?? [1400,1400],
            scoreboard:[false,true].map(side => rows.filter((_, i) => !!attacker(s.players[i]) === side))}
        if (s.round !== this.round) {
            if (halftime && !this.firstHalf) this.firstHalf = [...tally].reverse()
            this.round = s.round
            this.waiting = true
            this.previous = null
            this.sequence = 0
            this.drops = new Set()
            this.grenades = new Map()
            events.push(event(EventList.PauseStartEvent, {reason:halftime && s.round === Math.floor(s.rounds/2)+1 ?
                PauseReason.HALF_TIME : PauseReason.FREEZE_TIME, score, ms:1000 * s.freezeSeconds}))
        }
        if (this.waiting && !s.freezeSeconds) {
            this.waiting = false
            events.push(event(EventList.PauseEndEvent), event(EventList.RoundStartEvent, {
                attackers: players.filter(p => p.isAttacker).length, defenders: players.filter(p => !p.isAttacker).length}))
        }
        const frame = {players, events, elapsedTicks:1}
        if (alarmMode(this.mode)) frame.zombieAlarm = alarmState(s, this.layout,
            s.variant ?? this.settings.zombie_alarm_variant ?? 'survival')
        if (this.mode === 'hostage' && s.hostages) {
            const areas = s.extraction ?? this.layout.buyZones?.defenders ?? []
            const boxes = typeof areas[0] === 'number' ? [areas] : areas
            frame.hostageRescue = {hostages:s.hostages.map(h => ({...h,position:point(h),escortId:id(h.escortId)})),
                extraction:boxes.map(b => Array.isArray(b) ? {x:b[0],y:0,z:b[1],width:b[2],depth:b[3]} : b)}
        }
        if (this.mode === 'deathmatch') frame.deathmatch = {standings:rows.toSorted((a,b) => b.kills-a.kills || a.deaths-b.deaths)}
        if (s.bomb?.planted && !this.previous?.planted) events.push(event(EventList.PlantEvent,
            {position:point(s.bomb), timeMs:1000 * Math.max(0, s.bomb.explodesAt - s.elapsed)}))
        this.combatEvents(s, players, events)
        if (!s.events) for (const p of players) {
            const current = s.players[p.id - 1]
            const prev = this.previous?.shots[p.id - 1]
            if (prev !== undefined && current.shots > prev) events.push(event(EventList.SoundEvent,
                {type:SoundType.ITEM_ATTACK,player:p.id,item:p.item,position:p.position,extra:{}}))
        }
        if (s.result && !this.previous?.result) {
            const attackersWins = ['attackers','zombies','horde'].includes(s.winner) || /horde wins/i.test(s.result)
            const reason = s.reason ?? (/expir|time out/i.test(s.result) ? 1 : /escaped/i.test(s.result) ? 5 : 0)
            this.history[s.round] = {attackersWins,reason,scoreAttackers:tally[1],scoreDefenders:tally[0]}
            events.push(event(EventList.RoundEndEvent, {attackersWins,reason,newRoundNumber:s.round+1,score}))
            if (s.round === s.rounds || s.matchOver) {
                const standings = frame.deathmatch?.standings
                events.push(event(EventList.GameOverEvent, standings ? {reason:GameOverReason.DEATHMATCH_COMPLETE,
                    winnerIds:standings.filter(p => p.kills === standings[0]?.kills).map(p => p.id)} :
                    {reason:tally[1] === tally[0] ? GameOverReason.TIE : tally[1] > tally[0] ? GameOverReason.ATTACKERS_WINS : GameOverReason.DEFENDERS_WINS}))
            }
        }
        this.previous = {result:s.result, planted:s.bomb?.planted, shots:s.players.map(p => p.shots)}
        return frame
    }

    combatEvents(state, players, events) {
        const sound = (type, player, item, position, extra = {}) =>
            events.push(event(EventList.SoundEvent, {type,player,item,position,extra}))
        for (const e of state.events ?? []) {
            if (e.seq <= this.sequence) continue
            this.sequence = e.seq
            const who = players[e.actor], victim = players[e.target]
            if (!who) continue
            const item = {id:e.itemId, slot:equipment.get(e.itemId)?.slot ?? who.item.slot}
            if (e.kind === 'kill' && victim) events.push(event(EventList.KillEvent,
                {playerDead:victim.id, playerCulprit:who.id, itemId:item.id, headshot:!!e.head}))
            if (e.kind === 'hit' && victim) sound(e.head ? SoundType.BULLET_HIT_HEADSHOT : SoundType.BULLET_HIT,
                victim.id,item,victim.position,{damage:e.damage,origin:who.position,shooter:who.id})
            if (e.kind === 'impact') sound(SoundType.BULLET_HIT,null,item,point(e),{origin:who.position,shooter:who.id})
            const type = {shot:SoundType.ITEM_ATTACK,buy:SoundType.ITEM_BUY,reload:SoundType.ITEM_RELOAD}[e.kind]
            if (type != null) sound(type,who.id,item,who.position)
        }
        const currentDrops = new Set()
        for (const drop of state.drops ?? []) {
            currentDrops.add(drop.id)
            if (this.drops.has(drop.id)) continue
            const item = {id:drop.item.id, slot:drop.slot}
            events.push(event(EventList.DropEvent,{id:drop.id,item}))
            sound(SoundType.ITEM_DROP_LAND,null,item,point(drop),{id:drop.id})
        }
        for (const old of this.drops) if (!currentDrops.has(old)) sound(SoundType.ITEM_PICKUP,null,null,{x:0,y:0,z:0},{id:old})
        this.drops = currentDrops
        grenadeEvents(this.grenades,state.effects ?? [],events)
    }

    startEvent(p) {
        const opts = this.start
        this.start = null
        this.yaw = p.yaw ?? 0
        this.pitch = p.pitch ?? 0
        return event(EventList.GameStartEvent, {playerId:id(this.playerId), playersCount:opts.playersCount ?? this.playerCount,
            map:this.map, player:playerState(p), tickMs:1000/30, warmupSec:0, setting:this.settings})
    }
}
