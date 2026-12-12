import profiles from '../../www/resources/weapon-profiles.json' with {type:'json'}
import hitboxes from '../../www/resources/model/player-hitboxes.json' with {type:'json'}

const rad = Math.PI / 180
const zones = ['head','chest','back','stomach','legs']
const pellets = [[0,0],[-3.6,0],[3.6,0],[-1.8,-3.1],[1.8,-3.1],[-1.8,3.1],[1.8,3.1]]
const stance = p => p.headHeight ?? (p.crouch ? 140 : 190)
const feet = p => (p.y ?? 0)+(p.air ?? 0)
const project = (origin,direction,t) => origin.map((n,i) => n+direction[i]*t)

// Transform the ray once per pose. The head and torso spheres are relative to
// the player's highest point, and the three leg poses are relative to the feet.
function intersectPlayer(origin,dir,pose,limit) {
    const ox = origin[0]-pose.x, oz = origin[2]-pose.z
    // Horizontal projection has a different length when the player aims up or down.
    const horizontal = dir[0]**2+dir[2]**2
    const nearer = horizontal ? Math.max(0,Math.min(limit,(-ox*dir[0]-oz*dir[2])/horizontal)) : 0
    if (Math.hypot(ox+dir[0]*nearer,oz+dir[2]*nearer)>70) return null
    const c = Math.cos(pose.yaw), s = Math.sin(pose.yaw)
    const x = ox*c-oz*s, z = oz*c+ox*s, y = origin[1]-pose.y
    const dx = dir[0]*c-dir[2]*s, dz = dir[2]*c+dir[0]*s
    let distance = limit, hit = null
    for (const zone of zones) {
        const legs = zone === 'legs'
        const spheres = legs ? hitboxes.legs[pose.height < 153 ? 140 : pose.height < 178 ? 165 : 190] : hitboxes[zone]
        for (const [sx,sy,sz,r] of spheres) {
            const rx = x-sx, ry = y-sy-(legs ? 0 : pose.height), rz = z-sz
            const along = -(rx*dx+ry*dir[1]+rz*dz)
            if (along < -r || along-r >= distance) continue
            const missSquared = rx*rx+ry*ry+rz*rz-along*along
            let entry
            if (missSquared <= r*r) entry = Math.max(0,along-Math.sqrt(r*r-missSquared))
            else {
                // Recorded matches sampled unit steps on integer game coordinates.
                // A grazing shot may round onto the sphere between analytic rays.
                if (missSquared > (r+2)**2) continue
                const cx = pose.x+Math.round(c*sx+s*sz), cz = pose.z+Math.round(c*sz-s*sx)
                const cy = pose.y+sy+(legs ? 0 : pose.height)
                for (let step=Math.max(0,Math.floor(along-r));step<=Math.ceil(along+r);step++) {
                    const x = origin[0]+Math.round(dir[0]*step)-cx, y = origin[1]+Math.round(dir[1]*step)-cy
                    const z = origin[2]+Math.round(dir[2]*step)-cz
                    if (x*x+y*y+z*z <= r*r) {entry=step; break}
                }
                if (entry === undefined) continue
            }
            if (entry < distance) {distance = entry; hit = {zone, distance}}
        }
    }
    return hit
}

// Return the crossings of an authored box. Thin margins on ordinary faces can
// be penetrated in the original game. A shot through the center stops there.
function boxHits(origin,dir,box) {
    let near = -Infinity, far = Infinity, nearAxis, farAxis
    for (let i=0;i<3;i++) {
        const lo = box[i], hi = lo+box[i+3]
        if (Math.abs(dir[i])<1e-9) {if (origin[i]<lo || origin[i]>hi) return []; continue}
        const a = (lo-origin[i])/dir[i], b = (hi-origin[i])/dir[i]
        if (Math.min(a,b)>near) {near=Math.min(a,b); nearAxis=i}
        if (Math.max(a,b)<far) {far=Math.max(a,b); farAxis=i}
        if (near>far) return []
    }
    return [[near,nearAxis],[far,farAxis]].filter(([d]) => d>0).map(([distance,axis]) => {
        const at = project(origin,dir,distance)
        const edge = at.some((n,i) => i !== axis && Math.min(n-box[i],box[i]+box[i+3]-n)<=8)
        return {distance,resistance:edge ? 10 : Infinity}
    })
}

const poseOf = p => ({x:p.x,y:feet(p),z:p.z,yaw:p.yaw,height:stance(p),deaths:p.deaths})

export function rememberPoses(match) {
    const count = match.settings.backtrack_history_tick_count ?? 1
    if (!count) return
    match.poseHistory ??= []
    match.poseHistory.push(match.players.map(p => p.hp ? poseOf(p) : null))
    if (match.poseHistory.length > count) match.poseHistory.shift()
}

function pattern(shooter,gun,profile,time,random) {
    const elapsed = time-(shooter.lastShotTime ?? -Infinity)
    const reset = (profile?.reset ?? 0)/1000
    if (elapsed > reset || shooter.lastShotGun !== gun.id) shooter.burstIndex = 0
    const scale = elapsed <= (gun.fireMs ?? 0)/1000+1/30 ? 1 : reset ? Math.max(0,1-elapsed/reset) : 0
    const [rx,ry] = profile?.recoil[shooter.burstIndex ?? 0] ?? [0,0]
    shooter.burstIndex = (shooter.burstIndex ?? 0)+1
    shooter.lastShotTime = time
    shooter.lastShotGun = gun.id
    const spread = (gun.spread ?? (gun.id === 7 && !shooter.scope ? 50 : 0))/(shooter.scope ? 50 : 10)
    const wobble = shooter.air > 0 ? 7 : shooter.moving ? (shooter.walk || shooter.crouch ? 1 : 4) : 0
    const scatter = () => (spread+wobble)*(2*random()-1)
    return [shooter.yaw+(rx*scale+scatter())*rad,shooter.pitch+(ry*scale+scatter())*rad]
}

function damageAt(gun,profile,zone,target,secondary) {
    const armor = target.armor ? (target.helmet ? 2 : 1) : 0
    if (profile) return profile.damage[zone === 'legs' ? 'leg' : zone][armor]
    if (gun.id === 1) {
        const covered = zone === 'head' ? armor === 2 : !!armor
        if (zone === 'back') return secondary ? (covered ? 153 : 180) : (covered ? 76 : 90)
        return secondary ? (covered ? 55 : 65) : (covered ? 34 : 40)
    }
    const body = gun.bodyDamage
    const value = zone === 'head' ? gun.headDamage : zone === 'stomach' ? Math.ceil(body*1.24) : zone === 'legs' ? Math.ceil(body*.72) : body
    const covered = zone === 'head' ? armor === 2 : zone !== 'legs' && armor > 0
    return covered ? Math.ceil(value*gun.armorPercent/100) : value
}

export function fireHitscan(match,shooter,gun,secondary) {
    const profile = profiles[gun.id]
    const range = profile?.range ?? gun.range ?? 145
    const origin = [shooter.x,feet(shooter)+stance(shooter)-(match.settings.playerHeadRadius ?? 10),shooter.z]
    const [yaw,pitch] = gun.id === 1 ? [shooter.yaw,shooter.pitch] : pattern(shooter,gun,profile,match.time,match.random)
    const offsets = profile ? [[0,0],...profile.pellets] : gun.family === 'shotgun' ? pellets : [[0,0]]
    for (const [dx,dy] of offsets) {
        const cos = Math.cos(pitch+dy*rad)
        const dir = [Math.sin(yaw+dx*rad)*cos,Math.sin(pitch+dy*rad),Math.cos(yaw+dx*rad)*cos]
        const hits = []
        for (const p of match.players) {
            if (p === shooter || !p.hp) continue
            let hit = intersectPlayer(origin,dir,poseOf(p),range)
            for (const frame of match.poseHistory ?? []) {
                const pose = frame[p.id]
                if (pose && pose.deaths === p.deaths) hit = intersectPlayer(origin,dir,pose,hit?.distance ?? range) ?? hit
            }
            if (hit) hits.push({...hit,player:p})
        }
        for (const box of match.nav.solids) hits.push(...boxHits(origin,dir,box))
        for (const box of match.shotObstacles ?? []) hits.push(...boxHits(origin,dir,box))
        const surface = match.nav.terrain?.rayFraction(origin,project(origin,dir,range))
        if (surface < 1) hits.push({distance:surface*range, resistance:Infinity})
        hits.sort((a,b) => a.distance-b.distance)
        const initial = profile?.power ?? gun.power ?? 1
        let power = initial
        for (const hit of hits) {
            if (hit.distance > range || power <= 0) break
            if (!hit.player) {
                const [x,y,z] = project(origin,dir,hit.distance)
                match.event('impact',shooter,{x,y,z,itemId:gun.id})
                power -= hit.resistance
                continue
            }
            const {zone,player} = hit
            const head = zone === 'head', protectedHead = player.armor && player.helmet
            const resistance = head ? (protectedHead ? 95 : 50) : player.armor ? 60 : 30
            const cover = initial === power ? 1 : .9*power/initial
            let value = damageAt(gun,profile,zone,player,secondary)
            if (hit.distance>(profile?.fullRange ?? range)) value=1
            if (match.mode !== 'deathmatch' && player.isAttacker === shooter.isAttacker) value=Math.ceil(value/2)
            if (player.armor && zone !== 'legs' && (!head || protectedHead)) {
                const loss = (gun.slot === 1 ? 20 : 10)+(head ? 30 : 0)
                player.armor = Math.max(0,player.armor-Math.ceil(loss*cover))
            }
            match.damage(shooter,player,Math.ceil(value*cover),gun.id,head)
            power -= resistance
        }
    }
}
