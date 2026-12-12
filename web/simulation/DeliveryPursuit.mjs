const gap = (a, b) => Math.hypot(a.x - b.x, a.z - b.z)
const at = ([x, z]) => ({x, z})
const positionOf = ({x, z}) => ({x, z})
const aliveBot = p => p?.bot && p.hp > 0
const closestTo = (players, point) => players.reduce((best, p) =>
    !best || gap(p, point) < gap(best, point) ? p : best, null)
const pathLength = path => path.reduce((length, p, i) => i ? length + gap(path[i - 1], p) : length, 0)
const offsetFrom = (point, angle, distance) =>
    ({x:point.x + Math.cos(angle) * distance, z:point.z + Math.sin(angle) * distance})

export class DeliveryPursuit {
    constructor(game) {
        this.game = game
        this.cooldowns = new Map()
        this.reset()
    }

    reset() {
        if (this.order) {
            for (const actor of [this.order.chaser, this.order.guard, this.order.escort]) {
                if (actor) this.game.routes.delete(actor.id)
            }
        }
        this.order = null
        this.game.nav.guardedPair = null
    }

    handoff(giver, receiver) {
        const order = this.order
        if (!order?.swapped || order.holder !== giver) {
            this.reset()
            return
        }
        for (const actor of [giver, receiver, order.chaser, order.escort]) {
            if (actor) this.game.routes.delete(actor.id)
        }
        Object.assign(order, {holder:receiver, escort:null, route:null, escortRoute:null, decoy:null, contact:null, relayed:true})
    }

    current() {
        const {layout, stage, players, holder, result} = this.game
        const objective = layout.zombieAlarm?.objectives?.[stage]
        const carrier = players.find(p => p.id === holder && p.hp > 0 && !p.zombie)
        if (result || !carrier || objective?.kind !== 'deliver') {
            this.reset()
            return null
        }
        let order = this.order
        if (!order || order.holder !== carrier || !aliveBot(order.guard) || !order.guard.zombie ||
            !aliveBot(order.chaser) || !order.chaser.zombie) {
            this.reset()
            const horde = players.filter(p => aliveBot(p) && p.zombie)
            if (horde.length < 2) {
                return null
            }
            const station = at(objective.position)
            const guard = closestTo(horde, station)
            const chaser = closestTo(horde.filter(p => p !== guard), carrier)
            const post = this.guardPost(guard, carrier, station)
            this.order = order = {holder: carrier, station, guard, chaser, post,
                escort: null, piece: null, covered: false, passed: false, swapped: false,
                outside: null, contact: null, detourUntil: 0, nextPlan: 0}
            this.game.nav.guardedPair = order
        }
        if (!aliveBot(order.escort) || order.escort.zombie) {
            order.escort = closestTo(players.filter(p => aliveBot(p) && !p.zombie && p !== carrier), carrier)
            order.escortRoute = null
        }
        return order
    }

    guardPost(guard, holder, station) {
        const range = gap(guard, station)
        if (range >= 140 && range <= 350 && this.game.nav.clear(guard, station, 0)) return positionOf(guard)
        const angle = Math.atan2(holder.z - station.z, holder.x - station.x)
        for (const offset of [0, 0.8, -0.8, 1.6, -1.6, Math.PI]) {
            const post = {x: station.x + 295 * Math.cos(angle + offset), z: station.z + 295 * Math.sin(angle + offset)}
            if (this.game.nav.clear(station, post)) return post
        }
        return station
    }

    observePass(order) {
        if (order.swapped) return
        const {holder, guard, station, post} = order
        if (gap(guard, post) > 70 || gap(guard, holder) > 600) {
            order.outside = null
            order.passed = false
            return
        }
        const range = gap(guard, station)
        if (range < 26) return
        const dx = (station.x - guard.x) / range, dz = (station.z - guard.z) / range
        const along = (holder.x - guard.x) * dx + (holder.z - guard.z) * dz
        if (along < -26) {
            order.outside = positionOf(holder)
            order.passed = false
        } else if (along >= 26 && order.outside && gap(holder, station) < 410 &&
            (holder.x - order.outside.x) * dx + (holder.z - order.outside.z) * dz >= 52) {
            order.passed = true
        }
    }

    carrierRoute(order, maxDrift = 60, holder = order.holder) {
        const {nav} = this.game
        const {guard, station} = order
        const key = holder === order.holder ? 'route' : 'escortRoute'
        const old = order[key]
        if (old && old.revision === nav.revision && gap(old.guard, guard) <= maxDrift && gap(old.holder, holder) <= maxDrift &&
            this.game.time < old.expires) return old
        const danger = [guard.x - 105, guard.z - 105, guard.x + 105, guard.z + 105]
        const obstacles = [...nav.obstacles, danger]
        // The station accepts use within 200 units. Choose a reachable approach
        // which skirts the living guard, including the ambulance's rear corner.
        const goals = order.swapped && gap(holder, station) <= 190 ? [positionOf(holder), station] : [station]
        for (const goal of [{x: station.x, z: holder.z}, {x: holder.x, z: station.z}]) {
            if (gap(goal, station) <= 180) goals.push(goal)
        }
        for (const [x, z] of [[1, 0], [-1, 0], [0, 1], [0, -1], [0.7, 0.7], [-0.7, 0.7], [0.7, -0.7], [-0.7, -0.7]]) {
            goals.push({x: station.x + x * 175, z: station.z + z * 175})
        }
        let best
        for (const goal of goals) {
            if (!nav.clear(goal, station, 0) || !nav.clear(goal, goal, 26, obstacles)) continue
            const path = nav.path(holder, goal, obstacles)
            if (!path.length) continue
            const length = pathLength(path)
            if (!best || length < best.length) best = {goal, path, length}
            if (!order.swapped || length === 0) break
        }
        if (best) return order[key] = {...best, guard:positionOf(guard), holder:positionOf(holder), obstacles,
            revision:nav.revision, expires:this.game.time + 0.7}
        // If the carrier has been cornered, keep moving toward the objective.
        return order[key] = {goal: station, path: [], length:Infinity, guard: positionOf(guard), holder: positionOf(holder), obstacles: nav.obstacles,
            revision: nav.revision, expires: this.game.time + 0.4}
    }

    retreatPoint(escort, holder, chaser) {
        const away = Math.atan2(escort.z - chaser.z, escort.x - chaser.x)
        for (const turn of [0, 1, -1, 1.8, -1.8]) {
            const goal = offsetFrom(escort, away + turn, 200)
            if (gap(goal, holder) >= gap(escort, holder) + 45 && gap(goal, chaser) >= gap(escort, chaser) + 30 &&
                this.game.nav.clear(escort, goal)) return goal
        }
        return null
    }

    drawChaser(order) {
        const {holder, chaser, escort} = order
        const {nav, time} = this.game
        if (order.decoy) {
            if (order.decoy.actor !== escort || !order.decoy.goal || time >= order.decoy.until) return false
            if (gap(escort, order.decoy.goal) < 25 || !nav.clear(escort, order.decoy.goal)) {
                order.decoy.goal = this.retreatPoint(escort, holder, chaser)
            }
            if (!order.decoy.goal) return false
            this.game.steer(escort, order.decoy.goal, 330)
            return true
        }
        if (gap(escort, chaser) > 1000) return false
        if (gap(escort, chaser) + 65 < gap(holder, chaser) && this.game.nearby(chaser, escort, 440)) {
            const goal = this.retreatPoint(escort, holder, chaser)
            if (!goal) return false
            order.decoy = {actor:escort, goal, until:time + 2}
            this.game.routes.delete(chaser.id)
            this.game.message(escort.name + ' drew the chasing zombie away.')
            this.game.steer(escort, goal, 330)
            return true
        }
        if (gap(holder, chaser) < 200) return false
        if (time >= (order.nextDecoyPlan ?? 0)) {
            order.nextDecoyPlan = time + 0.35
            const angle = Math.atan2(chaser.z - holder.z, chaser.x - holder.x)
            const flanks = [-1, 1].map(turn => offsetFrom(chaser, angle + turn, 220)).sort((a,b) => gap(escort,a) - gap(escort,b))
            order.flank = flanks.find(goal => this.game.nearby(chaser, goal, 440) &&
                this.retreatPoint(goal, holder, chaser) && nav.path(escort, goal).length)
        }
        if (!order.flank) return false
        this.game.steer(escort, order.flank, 330)
        return true
    }

    cover(order) {
        const {nav, layout, time} = this.game
        if (time < order.nextPlan) return
        order.nextPlan = time + 0.35
        const route = this.carrierRoute(order)
        const definitions = layout.zombieAlarm.furniture
        order.candidate = null
        if (!route.path.length) return
        // A running carrier can cross a doorway before the escort even reaches
        // the push face. Stage there when the chase is approaching the opening.
        const ahead = route.path.find(p => gap(p, order.holder) >= 500) ?? route.goal
        for (const piece of nav.furniture) {
            const {position, barricadePosition} = definitions[piece.id]
            if (!barricadePosition) continue
            const end = at(barricadePosition), start = at(position)
            const dx = Math.sign(end.x - start.x), dz = Math.sign(end.z - start.z)
            if ((piece.x - start.x) * dz !== 0 || (piece.z - start.z) * dx !== 0 ||
                (end.x - piece.x) * dx + (end.z - piece.z) * dz <= 0) continue
            const otherProps = nav.obstacles.filter((_, id) => id !== piece.id)
            const chase = nav.path(order.chaser, order.holder, otherProps)
            const crossing = nav.cutsPath(chase, piece, end)
            if (!crossing && !nav.cutsPath(nav.path(order.chaser, ahead, otherProps), piece, end)) continue
            const behind = {x: piece.x - dx * (piece.width / 2 + 62), z: piece.z - dz * (piece.depth / 2 + 62)}
            if (!order.candidate || gap(order.escort, behind) < gap(order.escort, order.candidate.behind)) {
                order.candidate = {piece, behind, end, dx, dz}
            }
        }
    }

    survivor(actor) {
        const order = this.current()
        if (!order) return false
        if (actor === order.holder) {
            const {guard, station, chaser, escort} = order
            let route = this.carrierRoute(order)
            if (order.swapped) {
                if (!order.relayed && escort && this.game.time >= this.game.handoffReady &&
                    this.game.nearby(actor, escort, 235) && gap(escort, chaser) > 145 &&
                    gap(escort, chaser) + 55 >= gap(actor, chaser)) {
                    const relay = this.carrierRoute(order, 60, escort)
                    if (relay.length + 95 < route.length) {
                        route = this.carrierRoute(order, 0)
                        if (this.carrierRoute(order, 0, escort).length + 95 < route.length &&
                            this.game.handoff(actor, escort)) return true
                    }
                }
            } else if (this.game.time >= this.game.handoffReady && gap(guard, actor) < 350 && gap(guard, station) < gap(actor, station)) {
                const receiver = this.game.players.find(p => p !== actor && !p.zombie && p.hp > 0 &&
                    gap(p, actor) <= 200 && gap(p, station) + 80 < gap(actor, station) &&
                    this.game.nav.clear(p, station) && this.game.nav.clear(actor, p, 0))
                if (receiver && this.game.handoff(actor, receiver)) return true
            }
            this.game.steer(actor, route.goal, 330, route.obstacles)
            return true
        }
        if (actor !== order.escort) return false
        if (order.swapped) return !order.relayed && this.drawChaser(order)
        if (order.covered) return false
        this.cover(order)
        const plan = order.candidate
        if (!plan) return false
        const {piece, end, dx, dz} = plan
        const behind = {x: piece.x - dx * (piece.width / 2 + 62), z: piece.z - dz * (piece.depth / 2 + 62)}
        if (gap(actor, behind) > 30) this.game.steer(actor, behind, 330)
        else if (this.game.time >= (this.cooldowns.get(piece.id) ?? 0)) {
            const route = this.carrierRoute(order, 0)
            if (route.path.length && !this.game.nav.cutsPath(route.path, piece, end) && this.push(piece, dx, dz, actor)) {
                order.piece = piece
                order.covered = gap(piece, end) < 1
            }
        }
        return true
    }

    push(piece, dx, dz, actor) {
        const {nav, players, time} = this.game
        if (time < (this.cooldowns.get(piece.id) ?? 0) || !nav.push(piece, dx * 24, dz * 24, players)) return false
        this.cooldowns.set(piece.id, time + 0.12)
        if (this.order?.candidate?.piece === piece && actor !== this.order.escort) {
            this.order.candidate = null
            this.order.nextPlan = time
        }
        if (this.order?.piece === piece && actor !== this.order.escort) {
            this.order.piece = null
            this.order.contact = null
        }
        const door = this.game.layout.zombieAlarm.furniture[piece.id].barricadePosition
        if (!actor.zombie && door && piece.x === door[0] && piece.z === door[1]) {
            if (!actor.bot && this.order) Object.assign(this.order, {piece, contact:null, detourUntil:0})
            this.game.message('Barricade placed.')
        }
        return true
    }

    shove(actor) {
        const {nav} = this.game
        const dx = Math.sin(actor.yaw), dz = Math.cos(actor.yaw)
        const aim = {x: actor.x + dx * 170, z: actor.z + dz * 170}
        for (const piece of nav.furniture) {
            const face = {x: Math.max(piece.x - piece.width / 2, Math.min(actor.x, piece.x + piece.width / 2)),
                z: Math.max(piece.z - piece.depth / 2, Math.min(actor.z, piece.z + piece.depth / 2))}
            if (gap(actor, face) > 170 || !nav.cutsPath([actor, aim], piece, piece, 0) ||
                !nav.clear(actor, face, 0, nav.obstacles.filter((_, id) => id !== piece.id))) continue
            const x = face.x - actor.x, z = face.z - actor.z
            return Math.abs(x) > Math.abs(z) ? this.push(piece, Math.sign(x), 0, actor) : this.push(piece, 0, Math.sign(z), actor)
        }
        return false
    }

    zombie(actor) {
        const order = this.current()
        if (!order || (actor !== order.chaser && actor !== order.guard)) return false
        const {nav, time} = this.game
        const {holder, piece} = order
        this.observePass(order)
        if (actor === order.guard) {
            const post = order.swapped ? order.station : order.post
            if (this.game.nearby(actor, holder, 125)) this.game.strike(actor, holder)
            if (gap(actor, post) > 15) this.game.steer(actor, post, 255)
            return true
        }
        const decoy = order.decoy
        const target = decoy?.goal && decoy.actor === order.escort && time < decoy.until &&
            gap(actor, decoy.actor) < 550 ? decoy.actor : holder
        if (this.game.nearby(actor, target, 125)) {
            order.contact = null
            this.game.strike(actor, target)
            return true
        }
        if (!piece || order.swapped || time < order.detourUntil) {
            this.game.steer(actor, target, 255)
            return true
        }
        // Try the pursuit line and measure actual collision at the escort's prop.
        // Walking nearby, sliding past its face or walking into a wall cannot arm the swap.
        if (order.propRevision !== nav.revision) {
            order.propRevision = nav.revision
            order.otherProps = nav.obstacles.filter((_, id) => id !== piece.id)
        }
        nav.blockedBy = null
        this.game.steer(actor, holder, 255, order.otherProps)
        if (nav.blockedBy !== piece) {
            order.contact = null
            return true
        }
        if (!order.contact || gap(actor, order.contact) > 9) {
            order.contact = {...positionOf(actor), since: time}
        }
        const stalled = time - order.contact.since
        if (stalled >= 0.45 && order.passed) {
            order.chaser = order.guard
            order.guard = actor
            order.swapped = true
        } else if (stalled >= 1.4) {
            if (!this.shove(actor)) order.detourUntil = time + 2.5
            order.contact = null
        }
        return true
    }
}
