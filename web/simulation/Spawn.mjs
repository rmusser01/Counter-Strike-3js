// After the authored seats are occupied, search around them while reserving
// both teams' initial positions. Respawns use the same clearance test.
export function freeSpawn(sites, players, nav, reserved = []) {
    const free = site => !players.some(p => Math.abs((p.y ?? 0) - site.y)<180 && Math.hypot(site.x-p.x,site.z-p.z)<52)
    const authored = sites.find(free)
    if (authored) return authored
    for (const radius of [54,108,162]) {
        for (const site of sites) {
            for (const [dx,dz] of [[1,0],[0,1],[-1,0],[0,-1],[1,1],[-1,1],[-1,-1],[1,-1]]) {
                const next = {...site,x:site.x+radius*dx,z:site.z+radius*dz}
                if (!free(next) || reserved.some(s => Math.hypot(s[0]-next.x,s[1]-next.z)<52)) continue
                delete next.y
                if (!nav.clear(site,next)) continue
                next.y = nav.floorHeight(next.x,next.z,site.y)
                return next
            }
        }
    }
    return null
}
