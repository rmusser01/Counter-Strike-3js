const standHeight = 190, crouchHeight = 140
const feetOf = p => (p.y ?? 0) + (p.air ?? 0)
const heightOf = p => p.headHeight ?? (p.crouch ? crouchHeight : standHeight)
const overlaps = (x,z,r,left,front,right,back) => x+r >= left && x-r <= right && z+r >= front && z-r <= back

export class PlayerMovement {
    constructor(nav, settings = {}) {
        this.nav = nav
        this.radius = settings.playerBoundingRadius ?? 26
        this.step = settings.playerObstacleOvercomeHeight ?? 30
        this.jump = settings.playerJumpHeight ?? 170
        this.rise = this.jump / ((settings.jumpDurationMs ?? 420)/1000)
        this.fall = (settings.fallAmountOneMs ?? 1)*1000
        this.crouchSpeed = (standHeight-crouchHeight)/((settings.crouchDurationMs ?? 250)/1000)
        this.players = []
        this.support = new WeakMap()
    }

    // The highest supporting surface and lowest overhead surface under the body.
    // A surface above the step limit is a ceiling or obstacle until a jump clears it.
    space(actor,x,z,feet,step) {
        const r = this.radius
        let ground = this.nav.terrain ? -Infinity : 0, ceiling = Infinity
        const limit = feet + step + 0.0001
        if (this.nav.terrain) {
            for (const [sx,sz] of [[x,z],[x-r,z],[x+r,z],[x,z-r],[x,z+r]]) {
                ground = Math.max(ground,this.nav.terrain.height(sx,sz,limit,0))
                ceiling = Math.min(ceiling,this.nav.terrain.ceiling(sx,sz,limit))
            }
        }
        for (const [left,base,front,w,h,d] of this.nav.solids) {
            if (!overlaps(x,z,r,left,front,left+w,front+d)) continue
            if (base+h <= limit) ground = Math.max(ground,base+h)
            else if (base >= feet) ceiling = Math.min(ceiling,base)
        }
        for (const other of this.players) {
            if (other === actor || !other.hp || Math.hypot(x-other.x,z-other.z) >= 2*r) continue
            const base = feetOf(other), top = base + heightOf(other) + 1
            if (top <= limit) ground = Math.max(ground,top)
            else if (base >= feet && base > 0) ceiling = Math.min(ceiling,base)
        }
        return {ground,ceiling}
    }

    update(actor,input,seconds,players,deferFall = false) {
        this.players = players
        actor.air ??= 0
        actor.y ??= 0
        actor.headHeight ??= standHeight
        let feet = feetOf(actor)
        this.leftFloor = false
        const floor = this.support.get(actor)
        if (deferFall && floor && !overlaps(actor.x,actor.z,this.radius,...floor)) {
            this.support.delete(actor)
            this.leftFloor = true
        }
        const {ground,ceiling} = this.space(actor,actor.x,actor.z,feet,0)
        const target = input.crouch ? crouchHeight : standHeight
        const change = this.crouchSpeed*seconds
        // Remain crouched if starting to rise would intersect the roof.
        if (target < actor.headHeight) actor.headHeight = Math.max(target,actor.headHeight-change)
        else if (feet + Math.min(target,actor.headHeight+change) < ceiling) actor.headHeight = Math.min(target,actor.headHeight+change)
        actor.crouch = actor.headHeight < standHeight
        if (input.jump && !actor.jumped && feet <= ground + 0.01) actor.jumpTop = feet + this.jump + (actor.crouch ? 10 : 0)
        actor.jumped = !!input.jump
        actor.rising = actor.jumpTop > feet
        if (actor.rising) {
            this.support.delete(actor)
            feet = Math.min(feet+this.rise*seconds,actor.jumpTop,ceiling-actor.headHeight-0.01)
            if (feet >= actor.jumpTop || feet+actor.headHeight+0.02 >= ceiling) actor.jumpTop = null
        } else if (!deferFall) {
            feet = Math.max(ground,feet-this.fall*seconds)
        }
        if (Number.isFinite(ground)) {
            actor.y = ground
            actor.air = Math.max(0,feet-ground)
        } else {
            actor.y = feet
            actor.air = 0
        }
    }

    settle(actor,seconds) {
        if (actor.rising) return
        const floor = this.support.get(actor)
        // The support checked at the start of the tick holds through horizontal
        // movement. A departure from its edge begins falling on the next tick.
        if (actor.air && floor && feetOf(actor) === floor[4]) return
        actor.air = Math.max(0,actor.air-this.fall*seconds)
        if (!actor.air && this.nav.floorRegions && floor?.[4] !== actor.y) {
            const region = this.nav.floorRegions.find(f => f[4]===actor.y && overlaps(actor.x,actor.z,this.radius,...f))
            if (region) this.support.set(actor,region)
        }
    }

    stepTo(actor,x,z) {
        const r = this.radius, nav = this.nav
        if (x < r + 1 || z < r + 1 || x > nav.size-r-1 || z > nav.size-r-1) return false
        const feet = feetOf(actor)
        const {ground,ceiling} = this.space(actor,x,z,feet,actor.air ? 0 : this.step)
        const nextY = Math.max(ground,feet)
        if (!Number.isFinite(ground) || nextY+heightOf(actor) >= ceiling) return false
        if (nav.terrain?.blocked(x,nextY,z,r+0.99999,heightOf(actor))) return false
        for (const [left,base,front,w,h,d] of nav.solids) {
            if (base+h <= nextY || base > nextY+heightOf(actor)) continue
            if (overlaps(x,z,r,left,front,left+w,front+d)) return false
        }
        for (const [i,box] of nav.obstacles.entries()) {
            if (!overlaps(x,z,r,...box)) continue
            nav.blockedBy = nav.furniture[i] ?? null
            return false
        }
        for (const other of this.players) {
            if (other === actor || !other.hp) continue
            const dy = feetOf(other) - nextY
            if (dy >= heightOf(actor) || dy <= -heightOf(other)) continue
            const d = Math.hypot(x-other.x,z-other.z)
            if (d < 2*r && d <= Math.hypot(actor.x-other.x,actor.z-other.z)) {
                this.blockedPlayer = other
                return false
            }
        }
        actor.x = x
        actor.z = z
        actor.y = ground
        actor.air = nextY-ground
        return true
    }

    // Wire recordings express speed in integer world units per tick. Advance
    // along rounded positions and use the incidence angle to slow wall sliding.
    moveGrid(actor,input,seconds,settings) {
        const forward = input.forward || 0, right = input.right || 0
        if (!forward && !right) { actor.velocityPermil = 0; return }
        if (!(forward && right) && ((forward && actor.lastForward === -forward) || (right && actor.lastRight === -right))) {
            actor.velocityPermil = 0
            actor.lastForward = forward
            actor.lastRight = right
            return
        }
        actor.lastForward = forward
        actor.lastRight = right
        actor.velocityPermil = settings.playerVelocity ? Math.min(1000,(actor.velocityPermil ?? 0)+settings.playerVelocity) : 1000
        const yaw = actor.yaw + Math.atan2(right,forward)
        const angle = (yaw*180/Math.PI%360 + 360)%360
        const angleDelta = (a,b) => Math.abs((a-b+540)%360-180)
        if (actor.air && (actor.moveAngle === null || angleDelta(angle,actor.moveAngle ?? 0) > 160)) {
            actor.moveAngle = null
            return
        }
        actor.moveAngle = angle
        const rate = actor.crouch ? settings.moveCrouchOneMs : input.walk ? settings.moveWalkOneMs : settings.moveOneMs
        const airSpeed = actor.rising ? settings.jumpMovementSpeedMultiplier : actor.air || this.leftFloor ? settings.flyingMovementSpeedMultiplier : 1
        const weaponSpeed = actor.slot === 2 ? 0.8 : actor.slot === 1 ? 0.7 : 1
        let distance = Math.ceil(Math.ceil(rate*seconds*1000-1e-9)*weaponSpeed*(airSpeed ?? 1)*actor.velocityPermil/1000)
        const dx = Math.sin(yaw), dz = Math.cos(yaw)
        const round = n => Math.sign(n)*Math.floor(Math.abs(n)+0.5)
        while (distance > 0) {
            const x = actor.x, z = actor.z
            let remaining = 0
            for (let i=1;i<=distance;i++) {
                const nx = x+round(dx*i), nz = z+round(dz*i)
                if (nx===actor.x && nz===actor.z) continue
                if (this.stepTo(actor,nx,nz)) continue
                const oldX = actor.x, oldZ = actor.z
                if (angle % 90 === 0) break
                const diagonal = nx !== oldX && nz !== oldZ
                if (!(diagonal && (this.stepTo(actor,nx,oldZ) || this.stepTo(actor,oldX,nz)))) {
                    if (actor.air || (!this.stepTo(actor,oldX+Math.sign(dx),oldZ) && !this.stepTo(actor,oldX,oldZ+Math.sign(dz)))) break
                }
                const slid = (Math.atan2(actor.x-oldX,actor.z-oldZ)*180/Math.PI+360)%360
                const delta = angleDelta(angle,slid), left = distance-i
                if (delta < 90 && left > 1) remaining = Math.round(left+(1-left)*(Math.min(80,Math.max(20,delta))-20)/60)-1
                break
            }
            distance = remaining
        }
    }

    move(actor,dx,dz) {
        this.nav.blockedBy = null
        this.blockedPlayer = null
        const length = Math.hypot(dx,dz), r = this.radius
        // Delivery escorts already follow a coordinated route through their doorway.
        if (actor.bot && length && !this.nav.guardedPair) {
            const ux = dx/length, uz = dz/length
            for (const other of this.players) {
                if (other === actor || !other.hp || Math.abs(feetOf(other)-feetOf(actor)) >= standHeight) continue
                const ox = other.x-actor.x, oz = other.z-actor.z
                const cross = ux*oz-uz*ox
                if (Math.hypot(ox,oz) >= 3.5*r || ox*ux+oz*uz <= 0 || Math.abs(cross) >= 2*r) continue
                // Sidestep before making contact. Test both shoulders for a clear lane.
                const side = cross > 0 ? 1 : -1
                for (const sign of [side,-side]) {
                    const x = sign*uz, z = -sign*ux
                    if (!this.nav.clear(actor,{x:actor.x+x*2.5*r,z:actor.z+z*2.5*r})) continue
                    dx = x*length
                    dz = z*length
                    break
                }
                break
            }
        }
        // Never cross a narrow riser or wall in a single long packet/tick.
        const steps = Math.ceil(Math.max(Math.abs(dx),Math.abs(dz))/12)
        for (let n=0; n<steps; n++) {
            const startX = actor.x, startZ = actor.z
            if (dx) this.stepTo(actor,actor.x+dx/steps,actor.z)
            if (dz) this.stepTo(actor,actor.x,actor.z+dz/steps)
            if (actor.x !== startX || actor.z !== startZ) continue
            if (actor.bot && this.blockedPlayer && !this.nav.blockedBy) {
                // Take a tangent to the other body while preserving the goal on the next tick.
                const sign = (actor.x-this.blockedPlayer.x)*dz - (actor.z-this.blockedPlayer.z)*dx >= 0 ? 1 : -1
                if (this.stepTo(actor,actor.x+sign*dz/steps,actor.z-sign*dx/steps)) continue
            }
            break
        }
    }
}
