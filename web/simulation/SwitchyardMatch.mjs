import {YardNavigation} from './YardNavigation.mjs'
import {DeliveryPursuit} from './DeliveryPursuit.mjs'
import {freeSpawn} from './Spawn.mjs'
import {equipment} from './Equipment.mjs'
import {fireHitscan,rememberPoses} from './Hitscan.mjs'

export const STEP = 1 / 30
// One unit pays for one running tick (ten seconds from full).
const FULL_STAMINA = Math.round(10 / STEP)
const ZOMBIE_HP = 180
const SPOT_RANGE = 1200
const point = ([x, z]) => ({x, z})
const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z)
const guns = {
    knife: {clip:0,max:0,damage:40,interval:.4},
    pistol: {clip: 12, max: 48, damage: 30, interval: 0.26, type: 'light'},
    smg: {clip: 24, max: 96, damage: 22, interval: 0.13, type: 'light'},
    shotgun: {clip: 6, max: 24, damage: 75, interval: 0.85, type: 'shells'},
}
const nativeGuns = {
    knife:guns.knife,
    pistol:{clip:12,max:24,damage:34,interval:.17,reload:2.2,type:'light'},
    smg:{clip:24,max:72,damage:23,interval:.08,reload:1.75,type:'light'},
    shotgun:{clip:5,max:15,damage:75,interval:.8,reload:2.65,type:'shells'},
}
const gunSlot = gun => gun === 'pistol' ? 2 : gun === 'knife' ? 0 : 1
const gunId = {knife:1,pistol:4,smg:8,shotgun:9}
const carried = p => ({gun:p.gun,ammo:p.ammo,reserve:p.reserve})

export function deliveryRoster(humans, minimumPlayers = 0) {
    const roster = [...humans]
    function add(name, zombie) {
        roster.push({name, zombie, bot:true})
    }
    // Keep the human reservations; give each bot job a player when seats are available.
    if (roster.length < 20 && !roster.some(p => p.bot && !p.zombie)) add('Scout', false)
    while (roster.length < 20 && roster.filter(p => p.bot && p.zombie).length < 2) {
        add(roster.some(p => p.zombie) ? 'Runner ' + (roster.length + 1) : 'Carrier', true)
    }
    if (roster.length < 20 && roster.filter(p => p.bot && !p.zombie).length < 2) add('Porter', false)
    while (roster.length < Math.min(minimumPlayers, 20)) add('Survivor ' + (roster.length + 1), false)
    return roster
}

// Reuse a picker across rounds. Every authored site is used once before the next shuffle.
export function objectiveSpawnPicker(random = Math.random) {
    const pools = new Map()
    return (item, id) => {
        const sites = [item.pickup ?? item.position, ...(item.spawnOptions ?? [])]
        const key = JSON.stringify([id, ...sites])
        let pool = pools.get(key)
        if (!pool) {
            pool = {remaining:[], last:null}
            pools.set(key, pool)
        }
        const fresh = !pool.remaining.length
        if (fresh) pool.remaining = sites.map((_, i) => i)
        const choices = fresh && sites.length > 1 ? pool.remaining.filter(i => i !== pool.last) : pool.remaining
        const index = choices[Math.floor(random() * choices.length)]
        pool.remaining.splice(pool.remaining.indexOf(index), 1)
        pool.last = index
        return point(sites[index])
    }
}

function spawn(id, name, zombie, location, bot, zombieHp) {
    return {id, name, zombie, isAttacker:zombie, bot, air:0, headHeight:190, crouch:false, jumped:false, jumpTop:null, ...point(location), yaw: 0, pitch:0, hp: zombie ? zombieHp : 100,
        feed: zombie ? 50 : null, berserkUntil: 0, markedUntil: 0, meal: null, mealUntil: 0,
        staminaTicks: zombie ? null : FULL_STAMINA, panicUntil: 0, panicReady: 0,
        gun: zombie ? null : 'pistol', ammo: zombie ? 0 : 12, reserve: zombie ? 0 : 12,stowed:{},
        ready: 0, reloadAt: 0, respawnAt: 0, turnAt: 0, useReady: 0, shots: 0}
}

function movementMultiplier(actor, time) {
    if (actor.zombie) return time < actor.panicUntil ? 1.8 : time < actor.berserkUntil ? 1.25 : 1
    if (time < actor.panicUntil) return 1.45
    const load = [actor,...Object.values(actor.stowed)].reduce((total,item) =>
        total+(item.gun === 'knife' ? 0 : item.gun === 'pistol' ? .03 : .08) + item.reserve*.0008,0)
    const fatigue = Math.max(0, 1 - actor.staminaTicks / (0.6 * FULL_STAMINA))
    return (1 - Math.min(0.2, load)) * (1 - 0.25 * fatigue)
}

export class SwitchyardMatch {
    constructor(layout, random = Math.random, role = 'survivor', roster, choose = objectiveSpawnPicker(random), duration = 90, variant = 'objective') {
        this.layout = layout
        this.variant = variant
        this.mode = 'infection'
        this.settings = {}
        this.random = random
        this.nav = new YardNavigation(layout)
        this.stage = 0
        this.stages = variant === 'objective' ? layout.zombieAlarm?.objectives ?? [] : []
        if (variant === 'objective' && !this.stages.length) throw new Error('Objective mode needs an authored objective route')
        this.pickups = this.stages.map((stage, i) => stage.kind === 'deliver' ? choose(stage, 'cargo:' + i) : null)
        this.delivery = this.stages.find(stage => stage.kind === 'deliver')
        this.guns = this.delivery ? guns : nativeGuns
        this.zombieHp = this.delivery ? ZOMBIE_HP : 100
        this.cargo = this.pickups.find(Boolean) ?? null
        this.holder = null
        this.handoffReady = 0
        this.duration = duration
        this.respawnSeconds = 2
        const carrier = role === 'carrier'
        roster ??= [{name:'You', zombie:carrier, bot:false}, {name:'Scout', zombie:false, bot:true},
            {name:carrier ? 'Porter' : 'Carrier', zombie:!carrier, bot:true}]
        const used = {attackers:0, defenders:0}
        this.spawnSites = Object.fromEntries(Object.entries(layout.spawns).map(([side, locations]) =>
            [side,locations.map((location,index) => ({...point(location),y:layout.spawnHeights?.[side]?.[index] ?? 0}))]))
        this.players = []
        roster.forEach(({name,zombie,bot}, id) => {
            const side = zombie ? 'attackers' : 'defenders'
            const starts = this.spawnSites[side]
            const index = used[side]++ % starts.length
            const site = freeSpawn([...starts.slice(index),...starts.slice(0,index)],this.players,this.nav,Object.values(layout.spawns).flat())
            if (!site) throw new Error('There is no clear spawn for '+name)
            const player = spawn(id,name,zombie,[site.x,site.z],bot,this.zombieHp)
            player.y = site.y
            player.yaw = layout.spawnRotations[side] * Math.PI / 180
            this.players.push(player)
        })
        this.carrierId = this.players.find(p => p.zombie)?.id
        this.carriers = new Set(this.players.filter(p => p.zombie && (!this.delivery || p.id === this.carrierId)).map(p => p.id))
        this.reinforcements = variant === 'objective' ? null : this.players.filter(p => !p.zombie).length * (variant === 'hardcore' ? 2 : 1)
        const uses = Math.ceil(roster.length / 3)
        const supplies = layout.zombieAlarm?.supplies?.length ? layout.zombieAlarm.supplies : [
            {kind:'smg',position:layout.spawns.defenders[0],y:layout.spawnHeights?.defenders[0]},
            {kind:'ammo',position:layout.spawns.defenders.at(-1),y:layout.spawnHeights?.defenders.at(-1)},
            {kind:'medkit',position:layout.spawns.attackers[0],y:layout.spawnHeights?.attackers[0]},
            {kind:'shotgun',position:layout.spawns.attackers.at(-1),y:layout.spawnHeights?.attackers.at(-1)},
        ]
        this.supplies = supplies.map((s,id) => {
            const position = choose(s,id)
            return {id,kind:s.kind,uses,...position,y:this.nav.floorHeight(position.x,position.z,s.y)}
        })
        this.stockSize = this.supplies.length
        this.events = []
        this.sequence = 0
        this.barricades = (layout.zombieAlarm?.barricades ?? []).map((socket, index) => {
            const {x,z} = point(socket.position), half = socket.width / 2
            const dx = socket.orientation === 'x' ? half : 3, dz = socket.orientation === 'z' ? half : 3
            return {...socket, id:index + 1, x,z, box:[x-dx,z-dz,x+dx,z+dz], state:'open', worker:null, due:0}
        })
        this.nextId = this.supplies.length
        this.time = 0
        this.result = null
        this.routes = new Map()
        this.note = ''
        this.noteUntil = 0
        this.pursuit = new DeliveryPursuit(this)
    }

    message(text) {
        this.note = text
        this.noteUntil = this.time + 3
    }

    event(kind,actor,extra = {}) {
        this.events.push({seq:++this.sequence,kind,actor:actor.id,itemId:gunId[actor.gun] ?? 1,...extra})
        if (this.events.length>96) this.events.shift()
    }

    objective() {
        const stage = this.stages[this.stage]
        if (!stage) return null
        const pickup = stage.kind === 'deliver' && this.holder === null
        return {kind:stage.kind, item:stage.item, label: pickup ? 'Recover the ' + stage.item.toLowerCase() : stage.label,
            ...(pickup ? this.cargo : point(stage.position))}
    }

    nearby(actor, target, range = 200) {
        return Math.hypot(distance(actor,target),(actor.y ?? 0)+(actor.air ?? 0)-(target.y ?? 0)-(target.air ?? 0)) <= range &&
            this.nav.clear(actor, target, 0)
    }

    useObjective(actor) {
        const target = this.objective()
        if (this.result || !actor.hp || !target || actor.zombie || !this.nearby(actor, target)) return false
        if (target.kind === 'deliver') {
            if (this.holder === null) {
                this.setHolder(actor.id)
                this.message(actor.name + ' picked up the ' + target.item.toLowerCase() + '.')
                return true
            }
            if (this.holder !== actor.id) return false
            this.setHolder(null)
        }
        this.stage++
        if (this.stages[this.stage]?.kind === 'deliver') {
            this.delivery = this.stages[this.stage]
            this.cargo = this.pickups[this.stage]
        }
        if (!this.objective()) this.result = 'Survivors escaped'
        return true
    }

    setHolder(id) {
        this.holder = id
        this.pursuit.reset()
    }

    handoff(giver, receiver) {
        if (this.result || this.holder !== giver.id || this.time < this.handoffReady || receiver === giver ||
            this.players[receiver.id] !== receiver || this.players[giver.id] !== giver || !receiver.hp || !giver.hp ||
            receiver.zombie || giver.zombie || !this.nearby(giver, receiver, 235)) return false
        this.holder = receiver.id
        this.pursuit.handoff(giver, receiver)
        this.handoffReady = this.time + 1.8
        this.message(giver.name + ' passed the ' + this.delivery.item.toLowerCase() + ' to ' + receiver.name + '.')
        return true
    }

    take(actor, supply) {
        if (this.result || !actor.hp || actor.zombie || !this.supplies.includes(supply) || !this.nearby(actor, supply, 170)) return false
        if (supply.kind === 'loose' || supply.kind === 'ammo') {
            const receiver = [actor,...Object.values(actor.stowed)].find(p => {
                const weapon = this.guns[p.gun]
                return weapon?.clip && (!supply.type || weapon.type === supply.type) && p.reserve<weapon.max
            })
            if (!receiver) return false
            const gun = this.guns[receiver.gun]
            const count = Math.min(supply.rounds ?? gun.clip, gun.max - receiver.reserve)
            receiver.reserve += count
            this.message(actor.name + ' picked up ' + count + ' ' + gun.type + (count === 1 ? ' round.' : ' rounds.'))
            if (supply.kind === 'loose' && (supply.rounds -= count) > 0) return true
        } else if (supply.kind === 'medkit') {
            const cure = actor.turnAt && this.variant === 'hardcore'
            if (actor.hp >= 100 && !cure) return false
            if (cure) actor.turnAt = 0
            actor.hp = Math.min(100, actor.hp + 40)
        } else {
            const slot = gunSlot(supply.kind)
            if (!this.guns[supply.kind] || gunSlot(actor.gun) === slot || actor.stowed[slot]) return false
            if (!this.delivery && actor.gun !== 'knife') actor.stowed[gunSlot(actor.gun)] = carried(actor)
            actor.gun = supply.kind
            actor.ammo = supply.ammo ?? this.guns[actor.gun].clip
            actor.reserve = supply.reserve ?? actor.ammo
            actor.reloadAt = 0
        }
        if (supply.kind === 'loose' || --supply.uses <= 0) this.supplies.splice(this.supplies.indexOf(supply), 1)
        return true
    }

    isMarked(actor) {
        return !this.result && actor.hp > 0 && !actor.zombie && this.time < actor.markedUntil
    }

    aimedPlayer(actor, range, yaw, pitch, friendsBlock = false) {
        let closest = null, nearest = Infinity
        const sin = Math.sin(yaw), cos = Math.cos(yaw)
        for (const p of this.players) {
            if (p === actor || !p.hp || (!friendsBlock && p.zombie === actor.zombie)) continue
            const dx = p.x - actor.x, dz = p.z - actor.z
            const along = dx * sin + dz * cos
            if (along <= 0 || along >= nearest || Math.abs(dx * cos - dz * sin) >= 48) continue
            if (Math.abs((actor.y ?? 0) + 145 + Math.tan(pitch) * along - (p.y ?? 0) - 100) >= 100 || !this.nearby(actor, p, range)) continue
            nearest = along
            closest = p
        }
        return closest
    }

    action(actor, key, aim = {}) {
        if (this.result || actor.hp <= 0) return
        if (key === 'use') {
            if (actor.useReady > this.time) return
            actor.useReady = this.time + 0.15
        }
        if (actor.zombie) {
            if (key === 'use') { this.useBarricade(actor) || this.pursuit.shove(actor); return }
            if (key === 'panic' && actor.feed >= 25 && this.time >= actor.panicReady) {
                actor.feed -= 25
                actor.panicUntil = this.time + 0.34
                actor.panicReady = this.time + 6
                return
            }
            if (key !== 'horde' || actor.feed < 25 || this.time < actor.berserkUntil) return
            if (actor.feed === 100) {
                actor.feed = 0
                actor.berserkUntil = this.time + 6
            } else if (this.carriers.has(actor.id)) {
                const target = this.aimedPlayer(actor, SPOT_RANGE, aim.yaw ?? actor.yaw, aim.pitch ?? 0, true)
                if (target && !target.zombie && !this.isMarked(target)) {
                    target.markedUntil = this.time + 5
                    target.markedBy = actor.id
                    actor.feed -= 25
                }
            }
            return
        }
        if (key.startsWith('equip:') || ['slot1','slot2','slot3'].includes(key)) {
            const slot = key.startsWith('equip:') ? Number(key.slice(6)) : {slot1:1,slot2:2,slot3:0}[key]
            const other = slot === 0 ? {gun:'knife',ammo:0,reserve:0} : actor.stowed[slot]
            if (other && gunSlot(actor.gun) !== slot) {
                if (actor.gun !== 'knife') actor.stowed[gunSlot(actor.gun)] = carried(actor)
                delete actor.stowed[slot]
                Object.assign(actor,other,{reloadAt:0})
            }
            return
        }
        const gun = this.guns[actor.gun]
        if (key === 'panic' && this.time >= actor.panicReady) {
            actor.staminaTicks = FULL_STAMINA
            actor.panicUntil = this.time + 1.8
            actor.panicReady = this.time + 12
            for (const item of Object.values(actor.stowed)) this.dropWeapon(actor,item)
            actor.stowed = {}
        } else if (key === 'use') {
            if (!this.useObjective(actor) && !this.useBarricade(actor) && !this.pursuit.shove(actor)) {
                const taken = this.supplies.some(supply => this.take(actor, supply))
                if (!taken && gun.clip && actor.reserve >= gun.clip && !actor.sharing) {
                    const friend = this.aimedPlayer(actor,235,aim.yaw ?? actor.yaw,aim.pitch ?? 0,true)
                    if (friend && !friend.zombie) {
                        const receiver = [friend,...Object.values(friend.stowed)].find(p => p.gun === actor.gun && p.reserve <= gun.max-gun.clip)
                        if (receiver) {
                            receiver.reserve += gun.clip
                            actor.reserve -= gun.clip
                            actor.sharing = true
                            this.message(actor.name+' passed a magazine to '+friend.name+'.')
                        }
                    }
                }
            }
        } else if (key === 'dropCargo' && this.holder === actor.id) {
            const receiver = this.aimedPlayer(actor, 235, aim.yaw ?? actor.yaw, aim.pitch ?? 0, true)
            if (receiver && this.handoff(actor, receiver)) return
            this.releaseCargo(actor)
            this.message(this.delivery.item + ' dropped.')
        } else if (key === 'dropCargo' && actor.gun !== 'knife') {
            this.dropWeapon(actor,carried(actor))
            const next = Object.values(actor.stowed)[0] ?? {gun:'knife',ammo:0,reserve:0}
            delete actor.stowed[gunSlot(next.gun)]
            Object.assign(actor,next,{reloadAt:0})
        } else if (!actor.reloadAt) {
            if (key === 'reload' && actor.reserve && actor.ammo < gun.clip) {
                actor.reloadAt = this.time + (gun.reload ?? 1.4)
                this.event('reload',actor)
            }
            if (key === 'unload') {
                const count = Math.min(actor.ammo, gun.max - actor.reserve)
                actor.ammo -= count
                actor.reserve += count
            }
            if (key === 'drop1' || key === 'drop5') {
                const rounds = Math.min(actor.reserve, key === 'drop1' ? 1 : 5)
                if (!rounds || actor.air) return
                const pack = this.supplies.find(s => s.kind === 'loose' && s.type === gun.type && distance(s, actor) < 8)
                if (!pack && this.supplies.length>=this.stockSize+40) return
                actor.reserve -= rounds
                if (pack) pack.rounds += rounds
                else this.supplies.push({id: this.nextId++, x: actor.x, y:actor.y,z: actor.z,kind:'loose',type:gun.type,rounds})
                this.message('Dropped ' + rounds + ' ' + gun.type + (rounds === 1 ? ' round.' : ' rounds.'))
            }
        }
    }

    dropWeapon(actor,item) {
        this.supplies.push({id:this.nextId++,kind:item.gun,ammo:item.ammo,reserve:item.reserve,uses:1,x:actor.x,y:actor.y,z:actor.z})
    }

    releaseCargo(holder) {
        if (this.holder === holder.id) {
            if (!holder.air && !holder.y) this.cargo = {x:holder.x,z:holder.z}
            this.setHolder(null)
        }
    }

    useBarricade(actor) {
        const socket = this.barricades.find(b => b.state === (actor.zombie ? 'boarded' : 'open') && distance(actor, b) <= 235 &&
            this.nav.clear(actor, b, 0, this.nav.obstacles.filter(box => box !== b.box)))
        if (!socket) return false
        if (actor.zombie) {
            if (socket.worker === null) {
                socket.worker = actor.id
                socket.due = this.time + 1.5
            }
        } else {
            const [x,z,endX,endZ] = socket.box
            if (this.players.some(p => p.hp && p.x >= x-26 && p.x <= endX+26 && p.z >= z-26 && p.z <= endZ+26) ||
                this.nav.obstacles.some(b => x < b[2] && endX > b[0] && z < b[3] && endZ > b[1])) return false
            socket.state = 'boarded'
            this.nav.obstacles = [...this.nav.obstacles, socket.box]
            this.nav.fields.clear()
            this.nav.revision++
        }
        return true
    }

    checkSurvivors() {
        if (!this.players.some(p => !p.zombie && (p.hp > 0 || (!this.delivery && this.time<p.respawnAt)))) {
            this.result = this.layout.title === 'Switchyard' ? 'Horde overran the yard' : 'Horde overran ' + this.layout.title
        }
    }

    get shotObstacles() {
        return this.nav.obstacles.map(([x,z,ex,ez],i) => [x,0,z,ex-x,this.nav.furniture[i]?.height ?? 220,ez-z])
    }

    fire(actor,target,secondary = false) {
        if (!this.delivery && actor.bot && target) {
            actor.yaw = Math.atan2(target.x-actor.x,target.z-actor.z)
            actor.pitch = Math.atan2(target.y+target.air+target.headHeight-48-(actor.y+actor.air+actor.headHeight-10),
                Math.max(1,distance(actor,target)))
        }
        this.strike(actor,target,secondary,!this.delivery)
    }

    strike(actor,target,secondary = false,trace = false) {
        const gun = this.guns[actor.gun]
        if (actor.hp <= 0 || this.time < actor.ready || actor.reloadAt || (gun?.clip && !actor.ammo)) return
        actor.shots++
        this.event('shot',actor)
        // Survivor bots take aimed shots at the hosted bot cadence.
        const interval = secondary ? 1 : gun?.interval ?? (actor.bot ? 0.9 : 0.4)
        actor.ready = this.time + (gun && actor.bot ? Math.max(0.76, interval) : interval)
        if (gun?.clip) actor.ammo--
        if (trace) {
            fireHitscan(this,actor,equipment.get(gunId[actor.gun] ?? 1),secondary)
            return
        }
        this.damage(actor,target,gun?.damage ?? (this.delivery ? 24 : 40),gunId[actor.gun] ?? 1,false)
    }

    damage(actor,target,amount,itemId,head) {
        if (!target || !target.hp || target.zombie === actor.zombie) return
        if (actor.zombie) {
            const marked = this.isMarked(target)
            const feed = Math.min(100 - actor.feed, marked ? 50 : 25)
            const health = this.time < actor.berserkUntil ? Math.max(0,Math.min(15,this.zombieHp-actor.hp)) : 0
            actor.feed += feed
            actor.hp += health
            actor.meal = {feed, health, marked}
            actor.mealUntil = this.time + 1.5
        }
        amount = Math.min(target.hp,amount)
        target.hp -= amount
        actor.damage = (actor.damage ?? 0)+amount
        this.event('hit',actor,{target:target.id,damage:amount,itemId,head})
        if (target.hp) {
            if (this.carriers.has(actor.id) && actor.zombie && !target.turnAt) target.turnAt = this.time + (this.variant === 'hardcore' ? 6 : 12)
            return
        }
        target.markedUntil = target.berserkUntil = target.mealUntil = 0
        actor.kills = (actor.kills ?? 0)+1
        target.deaths = (target.deaths ?? 0)+1
        this.event('kill',actor,{target:target.id,itemId,head})
        for (const player of this.players) if (player.markedBy === target.id) player.markedUntil = 0
        this.releaseCargo(target)
        target.respawnAt = this.time + this.respawnSeconds * (target.zombie ? 2 : 1)
        if (target.zombie && this.reinforcements !== null) {
            if (this.reinforcements) this.reinforcements--
            else target.respawnAt = Infinity
        } else if (!target.zombie && this.variant === 'hardcore') this.duration += 10
        target.turnAt = 0
        target.reloadAt = 0
        this.checkSurvivors()
    }

    steer(actor, goal, speed, obstacles = this.nav.obstacles, threat = null) {
        let route = this.routes.get(actor.id)
        if (!route || obstacles !== route.obstacles || this.nav.revision !== route.revision ||
            distance(route.goal, goal) > 75 || this.time >= route.until || distance(actor, route.next) < 10) {
            route = {next: this.nav.waypoint(actor, goal, obstacles), goal: {x: goal.x, z: goal.z},
                until: this.time + 0.4, obstacles, revision:this.nav.revision}
            this.routes.set(actor.id, route)
        }
        let dx = route.next.x - actor.x, dz = route.next.z - actor.z
        const length = Math.hypot(dx, dz)
        if (!length) return
        const step = Math.min(speed * movementMultiplier(actor, this.time) * STEP, length)
        dx /= length
        dz /= length
        // Keep shooting distance when the way to a mission station runs into a zombie.
        if (threat && this.nearby(actor, threat, speed)) {
            const away = Math.atan2(actor.x - threat.x, actor.z - threat.z)
            const side = dx * Math.cos(away) - dz * Math.sin(away) >= 0 ? 1 : -1
            for (const turn of [side * Math.PI / 4, -side * Math.PI / 4, 0]) {
                const x = Math.sin(away + turn), z = Math.cos(away + turn)
                if (this.nav.clear(actor, {x:actor.x + x * 110, z:actor.z + z * 110})) {
                    dx = x
                    dz = z
                    break
                }
            }
        }
        actor.yaw = Math.atan2(dx, dz)
        this.nav.move(actor, step * dx, step * dz)
    }

    bot(actor) {
        const enemies = this.players.filter(p => p.hp > 0 && p.zombie !== actor.zombie)
            .sort((a, b) => distance(actor, a) - distance(actor, b))
        const enemy = (actor.zombie && enemies.find(p => this.isMarked(p))) || enemies[0]
        if (actor.zombie) {
            if (this.barricades.some(b => b.state === 'boarded' && distance(actor,b) < 220) && this.useBarricade(actor)) return
            if (this.pursuit.zombie(actor)) return
            if (!enemy) return
            const gap = distance(actor, enemy)
            if (actor.feed === 100 && gap <= SPOT_RANGE) this.action(actor, 'horde')
            else if (this.carriers.has(actor.id) && actor.feed >= 50 && gap > 520 && gap <= SPOT_RANGE) {
                this.action(actor, 'horde', {yaw: Math.atan2(enemy.x - actor.x, enemy.z - actor.z)})
            }
            if (this.nearby(actor, enemy, 125)) this.fire(actor, enemy)
            else this.steer(actor, enemy, 255)
            return
        }
        if (actor.staminaTicks < FULL_STAMINA * 0.6 && enemy && this.nearby(actor, enemy, 520)) this.action(actor, 'panic')
        if (!actor.ammo) this.action(actor, 'reload')
        const holder = this.players[this.holder]
        let target = enemy && this.nearby(actor, enemy, 880) ? enemy : null
        if (holder && !holder.bot) {
            for (const threat of enemies) {
                if ((!target || distance(holder, threat) < distance(holder, target)) && this.nearby(actor, threat, 880)) {
                    target = threat
                }
            }
        }
        if (target) this.fire(actor, target)
        if (this.result) return
        const gun = this.guns[actor.gun]
        const usablePack = s => s.kind === 'loose' && s.type === gun.type && actor.reserve < gun.max
        if (this.supplies.some(s => usablePack(s) && this.take(actor, s))) return
        if (this.holder !== null && (this.useObjective(actor) || this.pursuit.survivor(actor))) return
        const pack = this.supplies.find(s => usablePack(s) && distance(actor, s) < 950)
        if (pack) {
            this.steer(actor, pack, 330)
            return
        }
        this.supplies.some(s => s.kind !== 'loose' && this.take(actor, s))
        if (this.time < 5) return
        if (this.useBarricade(actor)) return
        if (this.variant !== 'objective') {
            const closest = list => list.sort((a,b) => distance(actor,a)-distance(actor,b))[0]
            const ally = closest(this.players.filter(p => p !== actor && p.hp && !p.zombie))
            const needs = s => (s.kind === 'medkit' && (actor.turnAt || actor.hp<=70)) ||
                (s.kind === 'ammo' && !actor.reserve) || (['smg','shotgun'].includes(s.kind) && actor.gun === 'pistol' &&
                (!ally || distance(actor,ally)<480))
            const supply = closest(this.supplies.filter(needs))
            if (supply && (actor.turnAt || distance(actor,supply)<1200)) this.steer(actor,supply,330)
            else if (enemy && distance(actor,enemy) < 490) {
                const shelter = this.layout.spawns.defenders.map(point).sort((a,b) => distance(enemy,b)-distance(enemy,a))[0]
                this.steer(actor, shelter, 330, this.nav.obstacles, enemy)
            }
            else if (ally && distance(actor,ally)>480) this.steer(actor,ally,330)
            return
        }
        if (this.useObjective(actor) || this.result) return
        if (holder && holder !== actor) {
            if (!this.nearby(actor, holder, 120)) this.steer(actor, holder, 330)
        } else {
            this.steer(actor, this.objective(), 330, this.nav.obstacles, enemy)
        }
    }

    step(inputs = {}) {
        if (this.result) return
        if (!this.delivery) rememberPoses(this)
        this.time += STEP
        for (const b of this.barricades) {
            if (b.worker === null) continue
            const worker = this.players[b.worker]
            if (!worker.hp || distance(worker,b) > 235) b.worker = null
            else if (this.time >= b.due) {
                b.worker = null
                b.state = 'broken'
                this.nav.obstacles = this.nav.obstacles.filter(box => box !== b.box)
                this.nav.fields.clear()
                this.nav.revision++
            }
        }
        for (const actor of this.players) {
            if (actor.hp <= 0) {
                if (this.time >= actor.respawnAt) {
                    const starts = this.spawnSites.attackers, index = actor.id % starts.length
                    const site = freeSpawn([...starts.slice(index),...starts.slice(0,index)],this.players.filter(p => p.hp),this.nav)
                    if (!site) continue
                    Object.assign(actor,spawn(actor.id,actor.name,true,[site.x,site.z],actor.bot,this.zombieHp),
                        {y:site.y,yaw:this.layout.spawnRotations.attackers*Math.PI/180})
                    this.routes.delete(actor.id)
                    this.message(actor.name + ' returned as a zombie.')
                }
                continue
            }
            if (actor.turnAt && this.time >= actor.turnAt) {
                if (this.variant === 'hardcore') {
                    this.carriers.add(actor.id)
                    this.duration += 10
                }
                this.releaseCargo(actor)
                const yaw = actor.yaw
                Object.assign(actor, spawn(actor.id, actor.name, true, [actor.x, actor.z], actor.bot,this.zombieHp), {yaw})
                this.routes.delete(actor.id)
                this.message(actor.name + ' turned into a zombie.')
                this.checkSurvivors()
                if (this.result) break
                continue
            }
            if (actor.reloadAt && this.time >= actor.reloadAt) {
                const count = Math.min(this.guns[actor.gun].clip - actor.ammo, actor.reserve)
                actor.ammo += count
                actor.reserve -= count
                actor.reloadAt = 0
            }
            const startX = actor.x, startZ = actor.z
            const input = inputs instanceof Map ? inputs.get(actor.id) ?? {} : actor.id === 0 ? inputs : {}
            this.nav.movement.update(actor,input,STEP,this.players)
            if (actor.bot) {
                this.bot(actor)
            } else {
                actor.yaw = input.yaw ?? actor.yaw
                actor.pitch = input.pitch ?? actor.pitch
                const forward = input.forward || 0, right = input.right || 0
                const baseSpeed = actor.crouch ? 150 : actor.zombie ? 330 : input.sprint ? 470 : 350
                const speed = baseSpeed * movementMultiplier(actor, this.time) * STEP / Math.max(1, Math.hypot(forward, right))
                this.nav.move(actor, (Math.sin(actor.yaw) * forward + Math.cos(actor.yaw) * right) * speed,
                    (Math.cos(actor.yaw) * forward - Math.sin(actor.yaw) * right) * speed)
                if (input.use) this.action(actor, 'use', input)
                else actor.sharing = false
                if (input.fire || (input.secondary && (!actor.gun || actor.gun === 'knife'))) {
                    const target = this.aimedPlayer(actor, actor.zombie || actor.gun === 'knife' ? 140 : 2400, actor.yaw, input.pitch ?? 0)
                    this.fire(actor,target,!!input.secondary)
                }
            }
            if (!actor.zombie && this.time >= actor.panicUntil) {
                const moved = actor.x !== startX || actor.z !== startZ
                // Survivor bots run when following a route. A blocked step counts as rest.
                const delta = !moved ? 3 : (actor.bot || input.sprint) ? -1 : 1
                actor.staminaTicks = Math.min(FULL_STAMINA, Math.max(0, actor.staminaTicks + delta))
            }
            if (this.result) break
        }
        if (this.holder !== null) {
            const p = this.players[this.holder]
            if (!p.y && !p.air) this.cargo = {x:p.x,z:p.z}
        }
        if (!this.result) this.checkSurvivors()
        if (!this.result && this.reinforcements === 0 &&
            !this.players.some(p => p.zombie && (p.hp || Number.isFinite(p.respawnAt)) || p.turnAt || (!p.zombie && !p.hp))) this.result = 'Survivors defeated the horde'
        if (!this.result && this.time >= this.duration && this.players.some(p => !p.zombie && p.hp))
            this.result = this.variant === 'objective' ? 'Time expired — horde wins' : 'Survivors held out'
    }

    get winner() { return this.result ? (this.result.startsWith('Survivors') ? 'defenders' : 'attackers') : null }

    snapshot(viewerId = 0) {
        const players = this.players.map(({staminaTicks, panicUntil, panicReady, markedUntil, markedBy, berserkUntil, mealUntil, meal, feed, turnAt, ...player}) => {
            if (staminaTicks === null) return {...player, isAttacker:true, feed, carrier: this.carriers.has(player.id),
                lungeCooldown: Math.max(0, Math.ceil(panicReady - this.time)),
                berserkSeconds: Math.max(0, Math.ceil(berserkUntil - this.time)), meal: this.time < mealUntil ? meal : null}
            const inventory = {0:{id:1}}
            for (const item of [player,...Object.values(player.stowed)]) inventory[gunSlot(item.gun)] = {id:gunId[item.gun],ammo:item.ammo,reserve:item.reserve}
            return {...player,isAttacker:false,inventory,slot:gunSlot(player.gun),gunId:gunId[player.gun],stamina: Math.ceil(100 * staminaTicks / FULL_STAMINA),
                ...(turnAt && player.hp ? {turnSeconds:Math.max(0, Math.ceil(turnAt - this.time))} : {}),
                panicActive: this.time < panicUntil, panicCooldown: Math.max(0, Math.ceil(panicReady - this.time))}
        })
        const viewer = this.players[viewerId]
        const spotted = viewer.zombie && viewer.hp ? this.players.filter(p => this.isMarked(p))
            .map(p => ({id: p.id, seconds: Math.ceil(p.markedUntil - this.time)})) : []
        const barricades = this.barricades.map(({id,x,z,orientation,width,state,worker,due}) => ({
            id,position:{x,y:0,z},orientation,width,state,tearMs:worker === null ? null : Math.max(0,Math.round((due-this.time)*1000))}))
        return {players, spotted, supplies: this.supplies, furniture:this.nav.furniture, objective: this.objective(), stage: this.stage,
            variant:this.variant, reinforcements:this.reinforcements, barricades, winner:this.winner, elapsed:this.time,events:this.events,
            reason:this.result ? (this.result === 'Survivors escaped' ? 5 : ['Time expired — horde wins','Survivors held out'].includes(this.result) ? 1 : 0) : undefined,
            holder: this.holder, remaining: Math.max(0, Math.ceil(this.duration - this.time)), result: this.result,
            note: this.time < this.noteUntil ? this.note : ''}
    }
}
