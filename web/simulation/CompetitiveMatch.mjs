import {grenadeSlots, grenadeRoom, throwGrenade, updateGrenades, smokeBetween} from './Grenades.mjs'
import {fireHitscan,rememberPoses} from './Hitscan.mjs'
import {YardNavigation} from './YardNavigation.mjs'
import {STEP} from './SwitchyardMatch.mjs'
import {equipment,shop,freshItem} from './Equipment.mjs'
import {freeSpawn} from './Spawn.mjs'

const point = ([x,z]) => ({x,z})
const gap = (a,b) => Math.hypot(a.x-b.x,a.z-b.z)
const center = ([x,z,w,d]) => ({x:x+w/2,z:z+d/2})
const inside = (p,[x,z,w,d]) => p.x >= x && p.x <= x+w && p.z >= z && p.z <= z+d
const team = p => p.isAttacker ? 'attackers' : 'defenders'
const credits = (p,amount) => { p.money = Math.max(0,Math.min(16000,p.money+amount)) }
const nearest = (from,list) => list.reduce((best,p) => !best || gap(from,p)<gap(from,best) ? p : best, null)

export class CompetitiveMatch {
    constructor({mode,map,layout,players,duration,settings = {},round = 1,previous,halftime,random = Math.random}) {
        if (mode === 'hostage' && map !== 'depot') throw new Error('Hostage Rescue uses Freight Depot')
        this.mode = mode
        this.layout = layout
        this.nav = new YardNavigation({...layout,zombieAlarm:undefined},settings)
        this.settings = settings
        this.duration = duration ?? (settings.round_time_ms ?? (mode === 'deathmatch' ? 180000 : 115000))/1000
        this.random = random
        this.time = 0
        this.result = this.winner = null
        this.note = ''
        this.noteUntil = 0
        this.events = []
        this.eventId = 0
        this.drops = []
        this.effects = []
        this.nextId = 1
        this.routes = new Map()
        this.botSites = new Map()
        this.losses = halftime ? {attackers:0,defenders:0} : {...(previous?.losses ?? {attackers:0,defenders:0})}
        this.players = []
        for (const [id, member] of players.entries()) {
            const old = previous?.players[id]
            const actor = {id,name:member.name,bot:member.bot,isAttacker:member.isAttacker ?? member.zombie,zombie:false,
                kills:old?.kills ?? 0,deaths:old?.deaths ?? 0,damage:old?.damage ?? 0,money:settings.start_money ?? 800,shots:0}
            this.players.push(actor)
            this.spawn(actor, old && !halftime ? old : null)
        }
        this.hostages = mode === 'hostage' ? [[1740,1510],[4260,1520]].map(([x,z],i) => ({id:i+1,x,y:0,z,escortId:null,rescued:false})) : []
        this.extraction = layout.buyZones.defenders
        this.bomb = null
        if (mode === 'competitive' && settings.bomb_enabled !== false) {
            const attackers = this.players.filter(p => p.isAttacker)
            const carrier = attackers[(round-1)%attackers.length]
            if (carrier) {
                this.bomb = {holder:carrier.id,x:carrier.x,y:carrier.y,z:carrier.z,planted:false,explodesAt:0,worker:null,work:null,progress:0}
                carrier.inventory[3] = freshItem(50)
            }
        }
        for (const p of this.players) if (p.bot && mode !== 'deathmatch') {
            // Bot purchases obey the same buy-zone, cash and side restrictions as human purchases.
            if (!p.inventory[1] && !this.buy(p,p.isAttacker ? 1 : 7)) this.buy(p,16)
            if (this.bomb && !p.isAttacker) this.buy(p,14)
            if (p.armor<100 && !this.buy(p,10)) this.buy(p,12)
            this.equip(p,p.inventory[1] ? 1 : 2)
        }
    }

    event(kind,p,extra = {}) {
        this.events.push({seq:++this.eventId,kind,actor:p?.id ?? null,time:this.time,...extra})
        if (this.events.length > 96) this.events.shift()
    }

    spawn(p,old = null) {
        const sides = this.mode === 'deathmatch' ? ['attackers','defenders'] : [team(p)]
        const alive = this.players.filter(q => q !== p && q.hp)
        const sites = sides.flatMap(side => this.layout.spawns[side].map((xz,i) =>
            ({...point(xz),y:this.layout.spawnHeights?.[side]?.[i] ?? 0,yaw:this.layout.spawnRotations[side]*Math.PI/180})))
        let candidates = sites
        if (this.settings.randomize_spawn_position !== false) {
            const offset = Math.floor(this.random()*sites.length)
            candidates = [...sites.slice(offset),...sites.slice(0,offset)]
        }
        const clearance = site => Math.min(Infinity,...alive.map(q => gap(q,site)))
        if (this.mode === 'deathmatch') candidates.sort((a,b) => clearance(b)-clearance(a))
        const site = freeSpawn(candidates,alive,this.nav,Object.values(this.layout.spawns).flat())
        if (!site) return false
        Object.assign(p,site,{hp:100,armor:0,helmet:false,kit:false,scope:0,pitch:0,crouch:false,headHeight:190,air:0,jumped:false,jumpTop:null,
            ready:0,reloadAt:0,respawnAt:0,blindUntil:0,lastUse:-Infinity,inventory:{0:freshItem(1),2:freshItem(p.isAttacker ? 2 : 4)}})
        if (old) {
            p.money = old.money
            if (old.hp > 0) {
                p.inventory = structuredClone(old.inventory)
                delete p.inventory[3]
                for (const [slot,item] of Object.entries(p.inventory)) {
                    if (equipment.get(item.id)?.magazine) p.inventory[slot] = freshItem(item.id)
                }
                p.inventory[2] ??= freshItem(p.isAttacker ? 2 : 4)
                Object.assign(p,{armor:old.armor,helmet:old.helmet,kit:old.kit})
            }
        }
        if (this.mode === 'deathmatch') p.inventory[1] = freshItem(p.isAttacker ? 5 : 6)
        p.grenadePurchases = {}
        for (const slot of grenadeSlots) if (p.inventory[slot]) {
            p.grenadePurchases[slot] = {quantity:p.inventory[slot].quantity ?? 1}
        }
        this.equip(p,p.inventory[1] ? 1 : 2)
        this.routes.delete(p.id)
        return true
    }

    equip(p,slot) {
        const item = p.inventory[slot]
        if (!item || slot >= 10) return
        if (p.slot !== slot) p.lastShotGun = null
        Object.assign(p,{slot,scope:0,reloadAt:0,gunId:item.id,gun:equipment.get(item.id).name,ammo:item.ammo,reserve:item.reserve})
    }

    drop(p,slot) {
        const item = p.inventory[slot]
        if (!item || slot === 0 || slot >= 10) return
        if (slot === 3) Object.assign(this.bomb,{holder:null,x:p.x,y:p.y,z:p.z})
        else this.drops.push({id:this.nextId++,x:p.x,y:p.y,z:p.z,slot,item:{...item,quantity:1}})
        if (item.quantity>1) item.quantity--
        else {
            delete p.inventory[slot]
            if (slot === p.slot) this.equip(p,p.inventory[1] ? 1 : p.inventory[2] ? 2 : 0)
        }
        this.event('drop',p,{itemId:item.id})
    }

    canBuy(p) {
        return !!p.hp && this.mode !== 'deathmatch' && this.time <= (this.settings.buy_time_sec ?? 20) &&
            this.inZone(p,team(p))
    }

    inZone(p,key) {
        const volumes = this.layout.volumes?.[key]
        if (volumes) return volumes.some(([x,y,z,w,h,d]) => inside(p,[x,z,w,d]) && p.y+p.air>=y-2 && p.y+p.air<=y+h+2)
        if (key === 'sites') return this.layout.sites.some(s => inside(p,s.area))
        return inside(p,this.layout.buyZones[key])
    }

    buy(p,buy) {
        const item = shop.find(item => item.buy === buy)
        if (!item || !this.canBuy(p) || (item.team !== 'both' && item.team !== team(p))) return false
        let price = item.price
        if (item.slot === 10 && p.armor > 0 && buy === 10 && !p.helmet) price = 350
        if (p.money < price) return false
        if (item.slot === 10) {
            if (p.armor === 100 && (buy === 12 || p.helmet)) return false
            p.armor = 100
            p.helmet ||= buy === 10
            p.inventory[10] = {id:34,ammo:0,reserve:0}
        } else if (item.slot === 11) {
            if (p.kit) return false
            p.kit = true
            p.inventory[11] = freshItem(51)
        } else if (grenadeSlots.includes(item.slot)) {
            if (grenadeRoom(p.inventory,item.slot)<=0 || grenadeRoom(p.grenadePurchases,item.slot)<=0) return false
            p.grenadePurchases[item.slot] = {quantity:(p.grenadePurchases[item.slot]?.quantity ?? 0)+1}
            if (p.inventory[item.slot]) p.inventory[item.slot].quantity = (p.inventory[item.slot].quantity ?? 1) + 1
            else p.inventory[item.slot] = freshItem(item.id)
            this.equip(p,item.slot)
        } else {
            if (p.inventory[item.slot]?.id === item.id) return false
            this.drop(p,item.slot)
            p.inventory[item.slot] = freshItem(item.id)
            this.equip(p,item.slot)
        }
        credits(p,-price)
        this.event('buy',p,{itemId:item.id})
        return true
    }

    action(p,key) {
        if (this.result || !p?.hp || typeof key !== 'string') return
        if (key.startsWith('buy:')) return this.buy(p,Number(key.slice(4)))
        if (key.startsWith('equip:')) return this.equip(p,Number(key.slice(6)))
        if (key.startsWith('slot')) {
            const slots = {slot1:1,slot2:2,slot3:0,slot5:3,slot6:9}
            const owned = grenadeSlots.filter(slot => p.inventory[slot])
            return this.equip(p,key === 'slot4' ? owned[(owned.indexOf(p.slot)+1)%owned.length] : slots[key])
        }
        if (key === 'scope') p.scope = (p.scope+1)%((equipment.get(p.gunId)?.zoom ?? 0)+1)
        if (key === 'reload' && !p.reloadAt && p.reserve && p.ammo<equipment.get(p.gunId).magazine) {
            p.reloadAt = this.time+equipment.get(p.gunId).reloadMs/1000
            p.scope = 0
            this.event('reload',p,{itemId:p.gunId})
        }
        if (key === 'dropCargo') this.drop(p,p.slot)
        if (key === 'use') this.use(p)
    }

    use(p) {
        p.lastUse = this.time
        if (this.mode === 'hostage' && !p.isAttacker && !this.hostages.some(h => h.escortId === p.id)) {
            const hostage = nearest(p,this.hostages.filter(h => !h.rescued && h.escortId === null && gap(p,h)<=260 && this.nav.clear(p,h,0)))
            if (hostage) { hostage.escortId = p.id; this.event('escort',p,{hostageId:hostage.id}); return }
        }
        const bomb = this.bomb
        if (bomb && !p.air) {
            const plant = !bomb.planted && bomb.holder === p.id && this.inZone(p,'sites')
            const defuse = bomb.planted && !p.isAttacker && gap(p,bomb)<=200 && this.nav.clear(p,bomb,0)
            if (plant || defuse) {
                if (bomb.worker === null) Object.assign(bomb,{worker:p.id,work:plant ? 'plant' : 'defuse',progress:0})
                return
            }
            if (!bomb.planted && bomb.holder === null && p.isAttacker && gap(p,bomb)<=180 && this.nav.clear(p,bomb,0)) {
                bomb.holder = p.id
                p.inventory[3] = freshItem(50)
                return
            }
        }
        const item = nearest(p,this.drops.filter(d => gap(p,d)<=145 && this.nav.clear(p,d,0) &&
            (grenadeSlots.includes(d.slot) ? grenadeRoom(p.inventory,d.slot)>0 : !p.inventory[d.slot])))
        if (item) {
            if (p.inventory[item.slot]) p.inventory[item.slot].quantity = (p.inventory[item.slot].quantity ?? 1)+1
            else p.inventory[item.slot] = item.item
            this.drops.splice(this.drops.indexOf(item),1)
            this.equip(p,item.slot)
        }
    }

    damage(p,target,amount,itemId,head = false) {
        if (!target?.hp) return
        const dealt = Math.min(target.hp,Math.max(1,Math.round(amount)))
        target.hp -= dealt
        p.damage += dealt
        this.event('hit',p,{target:target.id,itemId,damage:dealt,head})
        if (target.hp) return
        target.deaths++
        const enemy = target !== p && (this.mode === 'deathmatch' || target.isAttacker !== p.isAttacker)
        p.kills += enemy ? 1 : -1
        if (this.mode !== 'deathmatch') {
            credits(p,enemy ? (itemId === 1 ? 1500 : itemId === 7 ? 100 : 300) : -300)
            this.drop(target,3)
            this.drop(target,target.inventory[1] ? 1 : 2)
        }
        target.respawnAt = this.time+(this.settings.deathmatch_respawn_ms ?? 1000)/1000
        this.event('kill',p,{target:target.id,itemId,head})
        this.note = p.name+' → '+target.name
        this.noteUntil = this.time+3
    }

    shoot(p,secondary = false) {
        if (p.ready>this.time || p.reloadAt || p.slot === 3 || !p.hp) return
        const gun = equipment.get(p.gunId)
        if (gun.magazine && !p.ammo) return
        p.shots++
        p.ready = this.time+(gun.fireMs ?? (secondary ? 900 : 410))/1000
        if (p.bot) p.ready = Math.max(p.ready,this.time+.76)
        this.event('shot',p,{itemId:p.gunId})
        if (grenadeSlots.includes(p.slot)) {
            throwGrenade(this,p,secondary)
            return
        }
        if (gun.magazine) p.inventory[p.slot].ammo = --p.ammo
        fireHitscan(this,p,gun,secondary)
    }

    objective(p) {
        if (this.mode === 'hostage') {
            if (this.hostages.some(h => h.escortId === p.id)) return {...center(this.extraction),label:'Bring the hostage to extraction'}
            const waiting = this.hostages.filter(h => !h.rescued && (p.isAttacker || h.escortId === null))
            const hostage = nearest(p,waiting)
            return hostage ? {...hostage,label:p.isAttacker ? 'Guard the hostages' : 'Escort a hostage'} : null
        }
        if (!this.bomb) return null
        if (this.bomb.planted) return {...this.bomb,label:p.isAttacker ? 'Guard the planted bomb' : 'Defuse the bomb'}
        if (this.bomb.holder === null && p.isAttacker) return {...this.bomb,label:'Recover the bomb'}
        if (p.bot) return this.botSite(p)
        const index = (p.isAttacker ? this.bomb.holder ?? p.id : p.id)%this.layout.sites.length
        const site = this.layout.sites[index]
        if (!site) return null
        const goal = center(site.area)
        return {...goal,y:this.nav.floorHeight(goal.x,goal.z,this.layout.volumes?.sites?.[index]?.[1]),
            label:(p.isAttacker ? 'Plant at ' : 'Defend ')+site.name}
    }

    botSite(p) {
        if (this.botSites.has(p.id)) return this.botSites.get(p.id)
        const origin = p.isAttacker ? this.players[this.bomb.holder] ?? p : p
        const centers = [], alternatives = []
        for (const [index,site] of this.layout.sites.entries()) {
            const [left,front,width,depth] = site.area
            for (const [u,v] of [[.5,.5],[.25,.25],[.25,.75],[.75,.25],[.75,.75]]) {
                const x = left+width*u, z = front+depth*v
                const y = this.nav.floorHeight(x,z,this.layout.volumes?.sites?.[index]?.[1])
                const goal = {x,y,z,label:(p.isAttacker ? 'Plant at ' : 'Defend ')+site.name}
                if (Number.isFinite(y) && this.nav.clear(goal,goal)) (u === .5 ? centers : alternatives).push(goal)
            }
        }
        const byDistance = (a,b) => gap(origin,a)-gap(origin,b)
        const site = [...centers.sort(byDistance),...alternatives.sort(byDistance)].find(goal => this.nav.path(p,goal).length) ?? null
        this.botSites.set(p.id,site)
        return site
    }

    bot(p) {
        const foes = this.players.filter(q => q.hp && q !== p && (this.mode === 'deathmatch' || q.isAttacker !== p.isAttacker))
        const range = p.slot === 0 ? 140 : 880
        const enemy = nearest(p,foes.filter(q => gap(p,q)<=range && this.nav.clear(p,q,0) &&
            !smokeBetween(this,[p.x,p.y+(p.air ?? 0)+145,p.z],[q.x,q.y+(q.air ?? 0)+110,q.z])))
        const objective = this.objective(p)
        if ((this.bomb?.holder === p.id && this.inZone(p,'sites')) || (objective && gap(p,objective)<190)) this.use(p)
        if (this.bomb?.worker === p.id) return
        if (!p.ammo && p.slot !== 0) {
            if (p.reserve) this.action(p,'reload')
            else this.equip(p,p.inventory[2]?.ammo ? 2 : 0)
        }
        const defusing = this.bomb?.planted && !p.isAttacker && this.bomb.worker === null
        if (!defusing && enemy && this.time>=p.blindUntil) {
            if (enemy.id !== p.trackedEnemy) p.ready = Math.max(p.ready,this.time+.5)
            p.trackedEnemy = enemy.id
            p.yaw = Math.atan2(enemy.x-p.x,enemy.z-p.z)
            p.pitch = Math.atan2(enemy.y+100-p.y-145,Math.max(1,gap(p,enemy)))
            const dx = enemy.x-p.x, dz = enemy.z-p.z, length = Math.hypot(dx,dz)
            const obstructed = this.mode !== 'deathmatch' && this.players.some(q => {
                if (!q.hp || q === p || q.isAttacker !== p.isAttacker) return false
                const along = ((q.x-p.x)*dx+(q.z-p.z)*dz)/length
                return along>0 && along<length && Math.abs((q.x-p.x)*dz-(q.z-p.z)*dx)<37*length
            })
            if (!obstructed) this.shoot(p)
            return
        }
        p.trackedEnemy = null
        const goal = objective ?? nearest(p,foes)
        if (!goal || gap(p,goal)<70) return
        let route = this.routes.get(p.id)
        if (!route || this.time>route.until || gap(route.goal,goal)>75 || gap(p,route.next)<10) {
            route = {next:this.nav.waypoint(p,goal),until:this.time+.45,goal:{x:goal.x,z:goal.z}}
            this.routes.set(p.id,route)
        }
        const dx = route.next.x-p.x, dz = route.next.z-p.z, len = Math.hypot(dx,dz)
        if (!len) return
        p.yaw = Math.atan2(dx,dz)
        const step = Math.min(340*STEP,len)
        this.nav.move(p,step*dx/len,step*dz/len)
    }

    step(inputs = {}, seconds = STEP) {
        if (this.result) return
        rememberPoses(this)
        this.time += seconds
        for (const p of this.players) {
            if (!p.hp) {
                if (this.mode === 'deathmatch' && this.time>=p.respawnAt && this.spawn(p)) this.event('respawn',p)
                continue
            }
            if (p.reloadAt && this.time>=p.reloadAt) {
                const item = p.inventory[p.slot], count = Math.min(p.reserve,equipment.get(p.gunId).magazine-p.ammo)
                p.ammo = item.ammo += count
                p.reserve = item.reserve -= count
                p.reloadAt = 0
            }
            if (p.bot) {
                this.nav.movement.update(p,{},seconds,this.players)
                this.bot(p)
                continue
            }
            const input = inputs instanceof Map ? inputs.get(p.id) ?? {} : p.id === 0 ? inputs : {}
            p.yaw = input.yaw ?? p.yaw
            p.pitch = input.pitch ?? p.pitch
            this.nav.movement.update(p,input,seconds,this.players,this.settings.moveOneMs !== undefined)
            const forward = input.forward || 0, right = input.right || 0
            p.moving = !!(forward || right)
            p.walk = !!input.walk
            const speed = (p.crouch ? 150 : input.walk ? 205 : 370)*(equipment.get(p.gunId).movePercent ?? 100)/100
            const step = speed*seconds/Math.max(1,Math.hypot(forward,right))
            if (this.settings.moveOneMs !== undefined) {
                this.nav.movement.moveGrid(p,input,seconds,this.settings)
                this.nav.movement.settle(p,seconds)
            }
            else this.nav.move(p,(Math.sin(p.yaw)*forward+Math.cos(p.yaw)*right)*step,(Math.cos(p.yaw)*forward-Math.sin(p.yaw)*right)*step)
            if (input.use || (p.slot === 3 && input.fire)) this.use(p)
            if (input.fire || ((p.slot === 0 || grenadeSlots.includes(p.slot)) && input.secondary)) this.shoot(p,!!input.secondary)
        }
        updateGrenades(this,seconds)
        this.updateObjectives()
    }

    updateObjectives() {
        for (const hostage of this.hostages) {
            if (hostage.escortId === null) continue
            const escort = this.players[hostage.escortId]
            Object.assign(hostage,{x:escort.x,y:escort.y,z:escort.z})
            if (!escort.hp) hostage.escortId = null
            else if (!escort.air && inside(escort,this.extraction)) {
                hostage.rescued = true
                hostage.escortId = null
                this.event('rescue',escort,{hostageId:hostage.id})
            }
        }
        if (this.hostages.length && this.hostages.every(h => h.rescued)) return this.finish('defenders','Both hostages rescued',4)
        const bomb = this.bomb
        if (bomb?.worker != null) {
            const p = this.players[bomb.worker], planting = bomb.work === 'plant'
            if (!p.hp || p.air || this.time-p.lastUse>.08 ||
                (planting ? bomb.holder !== p.id || !this.inZone(p,'sites') : gap(p,bomb)>200)) {
                Object.assign(bomb,{worker:null,work:null,progress:0})
            } else {
                const ms = planting ? this.settings.bomb_plant_time_ms ?? 3200 : (this.settings.bomb_defuse_time_ms ?? 9960)/(p.kit ? 2 : 1)
                bomb.progress += STEP*1000/Math.max(1,ms)
                if (bomb.progress>=1) {
                    Object.assign(bomb,{worker:null,work:null,progress:0})
                    credits(p,300)
                    if (!planting) return this.finish('defenders','Bomb defused',2)
                    Object.assign(bomb,{planted:true,holder:null,x:p.x,y:p.y,z:p.z,explodesAt:this.time+(this.settings.bomb_explode_time_ms ?? 40000)/1000})
                    delete p.inventory[3]
                    if (p.slot === 3) this.equip(p,p.inventory[1] ? 1 : 2)
                    this.event('plant',p,{x:p.x,y:p.y,z:p.z})
                }
            }
        }
        if (bomb?.planted && this.time>=bomb.explodesAt) {
            this.finish('attackers','Bomb exploded',3)
            const blastDamage = [500,92,84,74,61,49,26,12,7,4]
            for (const p of this.players) {
                const squared = (p.x-bomb.x)**2+(p.y+p.air-bomb.y)**2+(p.z-bomb.z)**2
                if (!p.hp || squared>1000**2) continue
                const amount = blastDamage[Math.max(0,Math.ceil(squared/100000)-1)]
                p.hp = Math.max(0,p.hp-amount)
                p.armor = Math.max(0,p.armor-amount)
                if (!p.hp) {
                    p.deaths++
                    this.event('kill',p,{target:p.id,itemId:50,head:false})
                }
            }
            return
        }
        if (this.mode === 'deathmatch') {
            if (this.time>=this.duration) {
                const top = Math.max(...this.players.map(p => p.kills))
                const leaders = this.players.filter(p => p.kills === top)
                this.winnerIds = leaders.map(p => p.id)
                this.result = leaders.length>1 ? 'Tie for first ('+leaders.map(p => p.name).join(', ')+')' : leaders[0].name+' wins'
            }
            return
        }
        for (const side of ['attackers','defenders']) {
            const joined = this.players.filter(p => team(p) === side)
            if (joined.length && !joined.some(p => p.hp) && !(side === 'attackers' && bomb?.planted)) {
                return this.finish(side === 'attackers' ? 'defenders' : 'attackers','Opposing team eliminated',0)
            }
        }
        if (!bomb?.planted && this.time>=this.duration) this.finish(this.mode === 'hostage' ? 'attackers' : 'defenders','Time expired',1)
    }

    finish(winner,reason,code) {
        this.winner = winner
        this.reason = code
        this.result = (winner === 'attackers' ? 'Attackers' : 'Defenders')+' win · '+reason
        const loser = winner === 'attackers' ? 'defenders' : 'attackers'
        const bonuses = this.settings.loss_bonuses ?? [1400,1900,2400,2900,3400]
        const bonus = bonuses[Math.min(this.losses[loser],bonuses.length-1)]
        this.losses[loser]++
        this.losses[winner] = 0
        for (const p of this.players) {
            const plant = this.bomb?.planted && p.isAttacker ? 800 : 0
            const loss = this.mode !== 'hostage' && !this.bomb?.planted && p.isAttacker && p.hp ? 0 : bonus
            credits(p,plant+(team(p) === winner ? (code>=2 ? 3500 : 3250) : loss))
        }
    }

    snapshot(viewer = 0) {
        const objective = this.objective(this.players[viewer])
        const bonuses = this.settings.loss_bonuses ?? [1400,1900,2400,2900,3400]
        return {mode:this.mode,players:this.players.map(p => ({...p,buyAllowed:this.canBuy(p),
                canPlant:!!p.hp && this.bomb?.holder === p.id && !p.air && this.inZone(p,'sites')})),
            lossBonus:['defenders','attackers'].map(side => bonuses[Math.max(0,Math.min(this.losses[side]-1,bonuses.length-1))]),
            objective,hostages:this.hostages,extraction:this.extraction,bomb:this.bomb,events:this.events,drops:this.drops,effects:this.effects,
            result:this.result,winner:this.winner,winnerIds:this.winnerIds ?? [],reason:this.reason,elapsed:this.time,duration:this.duration,
            standings:this.players.map(({id,kills,deaths}) => ({id,kills,deaths})).sort((a,b) => b.kills-a.kills || a.id-b.id),
            remaining:Math.max(0,Math.ceil((this.bomb?.planted ? this.bomb.explodesAt : this.duration)-this.time)),
            note:this.noteUntil>this.time ? this.note : '',spotted:[],furniture:[],supplies:[],holder:null,stage:0}
    }
}
