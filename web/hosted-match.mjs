import {createMatch} from './simulation/Match.mjs'
import {STEP, deliveryRoster, objectiveSpawnPicker} from './simulation/SwitchyardMatch.mjs'

const stepMs = STEP * 1000
const actions = new Set(['use', 'dropCargo', 'reload', 'unload', 'drop1', 'drop5', 'panic', 'horde', 'scope'])
const bounded = (value, min, max) => Number.isFinite(value) ? Math.max(min, Math.min(max, value)) : 0

export function matchSettings(mode, solo, overrides) {
    if (!overrides || typeof overrides !== 'object' || Array.isArray(overrides)) throw new Error('Expected match settings object')
    const alarm = mode.startsWith('zombie-alarm') || mode === 'infection'
    const competitive = mode === 'competitive'
    const hostage = mode === 'hostage'
    const deathmatch = mode === 'deathmatch'
    const practice = competitive && solo
    const variant = mode === 'zombie-alarm-objective' ? 'objective' : mode === 'zombie-alarm-hardcore' ? 'hardcore' : 'survival'
    const defaults = {
        max_rounds: deathmatch ? 1 : competitive && !practice ? 24 : 6,
        round_time_ms: (deathmatch || alarm && variant === 'objective' ? 180 : competitive || hostage ? 115 : 90) * 1000,
        freeze_time_sec: deathmatch ? 1 : alarm || hostage || practice ? 5 : 10,
        half_time_freeze_sec: hostage || practice ? 5 : 15,
        round_end_cool_down_sec: 4, buy_time_sec: 20, randomize_spawn_position: true,
        start_money: practice ? 16000 : alarm || deathmatch ? 0 : 800,
        bomb_enabled: competitive, swap_teams_at_halftime: competitive || hostage,
        bomb_explode_time_ms: 40000, bomb_plant_time_ms: 3200, bomb_defuse_time_ms: 9960,
        hostage_rescue_enabled: hostage, zombie_alarm_variant: alarm ? variant : '',
        infection_respawn_ms: alarm ? 2000 : 0, deathmatch_respawn_ms: deathmatch ? 1000 : 0,
        backtrack_history_tick_count: 1, loss_bonuses: [1400, 1900, 2400, 2900, 3400],
    }
    for (const [key, value] of Object.entries(overrides)) {
        let valid
        if (key === 'zombie_alarm_spawn_seed') valid = alarm && Number.isInteger(value) && value >= 1 && value <= 2147483647
        else if (key === 'loss_bonuses') valid = Array.isArray(value) && value.length > 0 && value.every(n => Number.isInteger(n) && n >= 0 && n <= 16000)
        else if (typeof defaults[key] === 'number') valid = Number.isSafeInteger(value) && value >= (key === 'max_rounds' || key === 'round_time_ms' ? 1 : 0)
        else valid = Object.hasOwn(defaults, key) && typeof value === typeof defaults[key]
        if (!valid) throw new Error('Invalid match setting: ' + key)
    }
    const settings = {...defaults, ...overrides}
    if (alarm && (!settings.infection_respawn_ms || settings.bomb_enabled || settings.swap_teams_at_halftime || settings.zombie_alarm_variant !== variant)
        || deathmatch && (!settings.deathmatch_respawn_ms || settings.max_rounds !== 1 || settings.swap_teams_at_halftime || settings.bomb_enabled)
        || hostage && (!settings.hostage_rescue_enabled || settings.bomb_enabled)) throw new Error('Incompatible match settings for ' + mode)
    return settings
}

function spawnRandom(seed) {
    if (seed === undefined) return Math.random
    return () => {
        seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
        return seed / 0x100000000
    }
}

function roster(members, mode, layout, count, soloCode, direct) {
    const alarm = mode.startsWith('zombie-alarm') || mode === 'infection'
    const carrier = members.find(peer => peer.carrierVolunteer) ?? members[0]
    const players = members.map((peer, id) => {
        peer.playerId = id
        const code = peer.teamCode ?? soloCode
        const isAttacker = code ? code === 'acode' : alarm ? peer === carrier : id % 2 === 0
        return {name: peer.name ?? 'Player ' + (id + 1), isAttacker, zombie: alarm && isAttacker, bot: false}
    })
    if (!direct && mode === 'zombie-alarm-objective' && layout.zombieAlarm?.objectives?.some(stage => stage.kind === 'deliver')) {
        return deliveryRoster(players, count).map(p => ({...p, isAttacker: p.zombie}))
    }
    const preferAttackers = players.filter(p => p.isAttacker).length >= players.length / 2
    while (players.length < count) {
        const attackers = players.filter(p => p.isAttacker).length
        const isAttacker = alarm ? attackers === 0 : attackers < players.length / 2 || attackers === players.length / 2 && preferAttackers
        players.push({name: 'Bot ' + (players.length + 1), isAttacker, zombie: alarm && isAttacker, bot: true})
    }
    if ((alarm || mode === 'hostage') && (!players.some(p => p.isAttacker) || players.every(p => p.isAttacker))) {
        throw new Error('Both sides need a player in ' + mode)
    }
    return players
}

export class HostedMatch {
    constructor({mode, map, layout, members, playerCount, settings = {}, soloCode, direct = false}) {
        this.mode = mode
        this.map = map
        this.layout = layout
        this.members = members
        this.roster = roster(members, mode, layout, playerCount, soloCode, direct)
        this.settings = matchSettings(mode, members.length < playerCount, settings)
        this.rounds = this.settings.max_rounds
        this.duration = this.settings.round_time_ms / 1000
        this.pickSpawn = objectiveSpawnPicker(spawnRandom(this.settings.zombie_alarm_spawn_seed))
        this.inputs = new Map()
        this.scores = {attackers: 0, defenders: 0}
        this.round = 0
    }

    nextRound() {
        this.round++
        const halftime = this.settings.swap_teams_at_halftime && this.round > 1 && this.round === Math.floor(this.rounds / 2) + 1
        if (halftime) {
            for (const p of this.roster) p.isAttacker = !p.isAttacker
            this.scores = {attackers: this.scores.defenders, defenders: this.scores.attackers}
        }
        this.simulation = createMatch({mode: this.mode, map: this.map, layout: this.layout, players: this.roster,
            previous: this.simulation, settings: this.settings, choose: this.pickSpawn, duration: this.duration,
            round: this.round, halftime})
        this.resumeAt = performance.now() + this.settings.freeze_time_sec * 1000
        this.nextStepAt = this.resumeAt + stepMs
        this.inputs.clear()
        for (const peer of this.members) peer.commands = []
    }

    send(peer, packet) {
        if (peer.socket.readyState !== 1) return
        if (peer.socket.bufferedAmount > 512 * 1024) {
            peer.socket.close(1013, 'The connection could not keep up with the match.')
            return
        }
        if (peer.sendMatch) peer.sendMatch(packet)
        else peer.socket.send(JSON.stringify(packet))
    }

    broadcast(freezeSeconds = 0) {
        this.freezeSeconds = freezeSeconds
        for (const peer of this.members) {
            const state = this.simulation.snapshot(peer.playerId)
            Object.assign(state, {mode: this.mode, map: this.map, freezeSeconds, duration: this.duration,
                round: this.round, rounds: this.rounds, scores: this.scores})
            this.send(peer, {kind: 'snapshot', state})
        }
    }

    start(finished) {
        this.nextRound()
        for (const peer of this.members) this.send(peer, {kind: 'start', playerId: peer.playerId,
            player: this.simulation.snapshot(peer.playerId).players[peer.playerId],
            playersCount: this.roster.length, mode: this.mode, map: this.map})
        this.broadcast(this.settings.freeze_time_sec)
        const schedule = () => {
            const now = performance.now()
            // Re-arm from the fixed-step deadline so an early wake never costs an entire interval.
            let deadline = this.nextStepAt
            if (now < this.resumeAt) {
                deadline = this.simulation.result ? this.resumeAt : Math.min(this.resumeAt, now + stepMs)
            }
            this.timer = setTimeout(run, Math.max(1, Math.ceil(deadline - now)))
        }
        const run = () => {
            try {
                if (this.tick()) {
                    this.stop()
                    finished()
                } else if (this.timer) {
                    schedule()
                }
            } catch (error) {
                this.stop()
                finished(error)
            }
        }
        schedule()
    }

    tick() {
        const now = performance.now()
        const waiting = this.resumeAt - now
        if (waiting > 0) {
            if (!this.simulation.result) {
                for (const peer of this.members) {
                    for (const packet of peer.sampleInput?.() ?? []) this.command(peer, packet)
                    const actor = this.simulation.players[peer.playerId]
                    const aim = this.inputs.get(peer.playerId)
                    if (aim) Object.assign(actor, {yaw: aim.yaw, pitch: aim.pitch})
                    for (const {action} of peer.commands) this.simulation.action(actor, action, aim)
                    peer.commands.length = 0
                }
                this.broadcast(Math.ceil(waiting / 1000))
            }
            return false
        }
        if (this.simulation.result) {
            this.nextRound()
            this.broadcast(this.settings.freeze_time_sec)
            return false
        }
        if (now < this.nextStepAt) return false
        // Bound catch-up work after a stalled clock, preserving input order on every simulation step.
        this.nextStepAt = Math.max(this.nextStepAt, now - 3 * stepMs)
        while (!this.simulation.result && this.nextStepAt <= now) {
            for (const peer of this.members) {
                for (const packet of peer.sampleInput?.() ?? []) this.command(peer, packet)
                for (const {action, aim} of peer.commands) this.simulation.action(this.simulation.players[peer.playerId], action, aim)
                peer.commands.length = 0
            }
            this.simulation.step(this.inputs)
            this.nextStepAt += stepMs
            if (this.simulation.result && Object.hasOwn(this.scores, this.simulation.winner)) this.scores[this.simulation.winner]++
            this.broadcast()
        }
        if (!this.simulation.result) return false
        const halftime = this.settings.swap_teams_at_halftime && this.round === Math.floor(this.rounds / 2)
        this.resumeAt = performance.now() + (halftime ? this.settings.half_time_freeze_sec : this.settings.round_end_cool_down_sec) * 1000
        return this.round === this.rounds
    }

    command(peer, data) {
        let packet = data
        if (typeof data === 'string' || ArrayBuffer.isView(data)) {
            try { packet = JSON.parse(data) } catch { return }
        }
        if (packet?.kind === 'input') {
            const input = packet.input
            if (!input || typeof input !== 'object' || Array.isArray(input)) return
            this.inputs.set(peer.playerId, {
                forward: bounded(input.forward, -1, 1), right: bounded(input.right, -1, 1),
                yaw: Number.isFinite(input.yaw) ? input.yaw % (2 * Math.PI) : this.simulation.players[peer.playerId].yaw,
                pitch: bounded(input.pitch, -Math.PI / 2, Math.PI / 2),
                sprint: input.sprint === true, fire: input.fire === true, use: input.use === true,
                crouch: input.crouch === true, jump: input.jump === true, walk: input.walk === true,
                secondary: input.secondary === true,
            })
        } else if (packet?.kind === 'action' && typeof packet.action === 'string' && peer.commands.length < 8
            && (actions.has(packet.action) || /^(?:buy:\d{1,3}|equip:\d{1,2}|slot[1-6])$/.test(packet.action))
            && !this.simulation.result && (performance.now() >= this.resumeAt || packet.action.startsWith('buy:'))) {
            peer.commands.push({action: packet.action, aim: this.inputs.get(peer.playerId)})
        }
    }

    team(id) {
        if (this.mode === 'deathmatch' || this.simulation.result) return
        const p = this.simulation.players[id]
        if (p) return Number(this.mode.startsWith('zombie-alarm') || this.mode === 'infection' ? p.zombie : p.isAttacker)
    }

    stop() {
        clearTimeout(this.timer)
        this.timer = null
    }
}
