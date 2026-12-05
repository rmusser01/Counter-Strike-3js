// The dimensions and durations here are in the game's map units and match clock.
export const grenadeSlots = [6, 5, 8, 7, 4]
const radius = 10
export const grenadeCellSize = 48
const lifetime = {30:15, 31:0.1, 32:0.1, 33:7, 35:7, 36:18}
const isFire = id => id === 33 || id === 35
const dot = (a,b) => a.reduce((total,n,i) => total + n*b[i],0)
const at = (p,d,t) => p.map((n,i) => n+d[i]*t)
const xyz = p => [p.x,p.y,p.z]

// Sweep against the 3-D boxes (expanded by the game object's radius) and the
// authored polygon faces. Return the first impact with its outward normal.
function surface(nav, from, to, pad=0) {
    const d = to.map((n,i) => n-from[i])
    const normal = [0,0,0]
    let t = nav.terrain?.rayFraction(from,to,false,normal) ?? 1
    if (t < 1 && pad) t = Math.max(0,t - pad / Math.max(1,Math.abs(dot(normal,d))))
    if (!nav.terrain && d[1]<0 && from[1]>=pad) {
        const floor = (pad-from[1])/d[1]
        if (floor<t) {t=floor; normal[0]=normal[2]=0; normal[1]=1}
    }
    for (const box of nav.solids) {
        let near=-Infinity, far=Infinity, axis=-1
        for (let i=0; i<3; i++) {
            const min=box[i]-pad, max=box[i]+box[i+3]+pad
            if (!d[i]) {
                if (from[i]<min || from[i]>max) {far=-Infinity; break}
            } else {
                const a=(min-from[i])/d[i], b=(max-from[i])/d[i]
                if (Math.min(a,b)>near) {near=Math.min(a,b); axis=i}
                far=Math.min(far,Math.max(a,b))
            }
        }
        if (axis>=0 && near>=0 && near<=far && near<t) {
            t=near
            normal.fill(0)
            normal[axis]=-Math.sign(d[axis])
        }
    }
    return {t,normal}
}

export function grenadeRoom(inventory,slot) {
    const total = grenadeSlots.reduce((n,s) => n+(inventory[s]?.quantity ?? Number(!!inventory[s])),0)
    const owned = inventory[slot]?.quantity ?? Number(!!inventory[slot])
    return Math.min(4-total,(slot===7 ? 2 : 1)-owned)
}

export function throwGrenade(game,p,secondary) {
    const speed = (secondary ? 500 : 1000)*(p.moving ? 1.3 : 1)
    const level = Math.cos(p.pitch)
    const feet = p.y+(p.air ?? 0)
    const location = [p.x,feet+(p.height ?? (p.crouch ? 140 : 190))-14,p.z]
    const direction = [Math.sin(p.yaw)*level,Math.sin(p.pitch),Math.cos(p.yaw)*level]
    const hit = surface(game.nav,location,at(location,direction,35),radius)
    const [x,y,z] = at(location,direction,Math.max(0,hit.t*35-1))
    game.effects.push({id:game.nextId++,itemId:p.gunId,actor:p.id,x,y,z,bounces:0,burst:false,columns:[],
        velocity:[direction[0]*speed,direction[1]*speed+100,direction[2]*speed],spawned:game.time})
    const held = p.inventory[p.slot]
    if (held.quantity>1) held.quantity--
    else {
        delete p.inventory[p.slot]
        game.equip(p,p.inventory[1] ? 1 : p.inventory[2] ? 2 : 0)
    }
}

function smoky(game,point) {
    return game.effects.some(e => e.itemId===36 && e.burst && e.columns.some(c =>
        Math.abs(point[0]-c.x)<=grenadeCellSize/2 && Math.abs(point[2]-c.z)<=grenadeCellSize/2 && point[1]>=c.y && point[1]<=c.y+c.height))
}

export function smokeBetween(game,a,b) {
    if (!game.effects.some(e => e.itemId===36 && e.columns.length)) return false
    const d=b.map((n,i)=>n-a[i])
    const steps=Math.max(1,Math.ceil(Math.hypot(...d)/(grenadeCellSize/2)))
    for(let i=0;i<=steps;i++) if(smoky(game,at(a,d,i/steps))) return true
    return false
}

function blast(game,e) {
    for (const p of game.players) {
        if (!p.hp) continue
        const feet=p.y+(p.air ?? 0), height=p.height ?? (p.crouch ? 140 : 190)
        if (e.itemId===31) {
            const eye=[p.x,feet+height-10,p.z], target=xyz(e)
            const diff=target.map((n,i)=>n-eye[i])
            const facing=[Math.sin(p.yaw)*Math.cos(p.pitch),Math.sin(p.pitch),Math.cos(p.yaw)*Math.cos(p.pitch)]
            if (dot(facing,diff)>0 && surface(game.nav,eye,target).t===1 && !smokeBetween(game,eye,target)) {
                p.blindUntil=Math.max(p.blindUntil ?? 0,game.time+4)
                e.flashed.push(p.id)
            }
            continue
        }
        let amount=0
        for (let i=0;i<5;i++) {
            const target=[p.x,feet+4+i*Math.floor((height-8)/4),p.z]
            const distance2=(target[0]-e.x)**2+(target[1]-e.y)**2+(target[2]-e.z)**2
            if (distance2<400**2 && surface(game.nav,xyz(e),target).t===1) {
                amount+=Math.ceil(20*(1-Math.max(1,distance2)/400**2)*(p.armor ? .3 : 1))
            }
        }
        if (amount) game.damage(game.players[e.actor],p,amount,e.itemId)
    }
}

function volumeCells(game,e) {
    // Flood neighboring floor cells so connected doorways, stairs, tunnels and
    // low ceilings shape each effect. Unconnected areas behind a wall stay clear.
    const smoke=e.itemId===36
    const area=smoke ? 550000 : e.itemId===33 ? 200000 : 450000
    const limit=Math.ceil(area/grenadeCellSize**2)
    const cells=[{x:e.x,y:e.y-radius,z:e.z}]
    const seen=new Set([cells[0].x+','+cells[0].z])
    for (let i=0;i<cells.length && cells.length<limit;i++) {
        const c=cells[i]
        for (const [dx,dz] of [[1,0],[0,1],[-1,0],[0,-1]]) {
            const x=c.x+dx*grenadeCellSize,z=c.z+dz*grenadeCellSize,key=x+','+z
            if (seen.has(key) || x<=0 || z<=0 || x>=game.layout.size || z>=game.layout.size) continue
            const y=game.nav.floorHeight(x,z,c.y), baseline=Math.max(y,c.y)+15
            if (!Number.isFinite(y) || Math.abs(c.y-y)>30 || surface(game.nav,[c.x,baseline,c.z],[x,baseline,z]).t<1) continue
            seen.add(key)
            cells.push({x,y,z})
            if (cells.length===limit) break
        }
    }
    for (const c of cells) {
        const maxHeight=smoke ? Math.max(270,350-Math.hypot(c.x-e.x,c.z-e.z)*.18) : 38
        c.height=Math.max(1,Math.min(maxHeight,game.nav.ceilingHeight(c.x,c.z,c.y+1)-c.y))
    }
    return cells
}

function burst(game,e) {
    e.burst=true
    e.until=game.time+lifetime[e.itemId]
    e.burstAt=game.time
    e.nextDamage=game.time
    if (e.itemId===32 || e.itemId===31) {
        e.flashed=[]
        blast(game,e)
    } else if (isFire(e.itemId) || e.itemId===36) {
        // Keep expansion queues private. Snapshots carry only the active columns.
        Object.defineProperty(e,'cells',{value:volumeCells(game,e)})
        e.cursor=0
    }
}

function fly(game,e,dt) {
    const velocity=e.velocity
    velocity[1]-=1300*dt
    const from=xyz(e), to=at(from,velocity,dt)
    const {t,normal}=surface(game.nav,from,to,radius)
    const impact=at(from,velocity,dt*t)
    if (t<1) {
        const inward=dot(velocity,normal)
        for (let i=0; i<3; i++) velocity[i]=(velocity[i]-2*inward*normal[i])*.55
        e.bounces++
        for(let i=0;i<3;i++) impact[i]+=normal[i]*.02
    }
    Object.assign(e,{x:impact[0],y:impact[1],z:impact[2]})
    const onFloor=t<1 && normal[1]>.65
    if (e.itemId===31 || e.itemId===32) {
        if(game.time-e.spawned>=1.2) burst(game,e)
    } else if(onFloor && (isFire(e.itemId) || Math.hypot(...velocity)<90 || (e.itemId===36 &&
        game.effects.some(f=>isFire(f.itemId) && f.columns.some(c=>Math.hypot(c.x-e.x,c.z-e.z)<grenadeCellSize && Math.abs(c.y-e.y)<50))))) {
        burst(game,e)
    }
}

export function updateGrenades(game,dt) {
    for (const e of game.effects) {
        if (!e.burst) fly(game,e,dt)
        if (!e.cells) continue
        const count=Math.min(e.cells.length,1+Math.floor((game.time-e.burstAt)*e.cells.length/1.4))
        while(e.cursor<count) {
            const c=e.cells[e.cursor++]
            if (e.itemId===36 || !smoky(game,[c.x,c.y+1,c.z])) e.columns.push(c)
        }
    }
    for (const e of game.effects) {
        if (!isFire(e.itemId) || !e.burst) continue
        e.columns=e.columns.filter(c=>!smoky(game,[c.x,c.y+1,c.z]))
        const fraction=Math.min(1,Math.max(0,(e.until-game.time)/1.4))
        e.columns.length=Math.min(e.columns.length,Math.ceil(e.cells.length*fraction))
        if (game.time<e.nextDamage || game.time>=e.until) continue
        e.nextDamage+=.1
        for(const p of game.players) {
            const feet=p.y+(p.air ?? 0)
            if(p.hp && e.columns.some(c=>c.y+c.height>=feet && c.y<=feet+(p.height ?? 190) &&
                Math.hypot(c.x-p.x,c.z-p.z)<=grenadeCellSize*.7)) {
                const damage=e.itemId===33 ? (p.armor ? 7 : 3) : (p.armor ? 8 : 4)
                game.damage(game.players[e.actor],p,damage,e.itemId)
            }
        }
    }
    game.effects=game.effects.filter(e=>e.burst ? e.until>game.time : game.time-e.spawned<30)
}
