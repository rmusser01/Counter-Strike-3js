import {MapTerrain} from './MapTerrain.mjs'
import {PlayerMovement} from './PlayerMovement.mjs'

const CELL = 80
const RADIUS = 26
const sizes = {cabinet: [160, 90, 225], table: [212, 104, 112], sofa: [230, 106, 105]}

function footprint(piece, x = piece.x, z = piece.z) {
    return [x - piece.width / 2, z - piece.depth / 2, x + piece.width / 2, z + piece.depth / 2]
}

// Clip a finite segment against the footprint of a solid map box.
function intersects(ax, az, bx, bz, box, padding) {
    const left = box[0] - padding, right = box[2] + padding
    const top = box[1] - padding, bottom = box[3] + padding
    if (Math.max(ax, bx) < left || Math.min(ax, bx) > right ||
        Math.max(az, bz) < top || Math.min(az, bz) > bottom) return false
    if (ax === bx || az === bz) return true
    const x1 = (left - ax) / (bx - ax), x2 = (right - ax) / (bx - ax)
    const z1 = (top - az) / (bz - az), z2 = (bottom - az) / (bz - az)
    return Math.max(Math.min(x1, x2), Math.min(z1, z2)) <= Math.min(Math.max(x1, x2), Math.max(z1, z2))
}

export class YardNavigation {
    constructor(layout, movementSettings) {
        this.movement = new PlayerMovement(this, movementSettings)
        this.floorRegions = layout.floorRegions
        this.terrain = layout.polygons?.length ? new MapTerrain(layout) : null
        this.size = layout.size
        this.solids = layout.boxes
        this.boxes = layout.boxes.filter(box => box[1] < 170)
            .map(([x, , z, w, , d]) => [x, z, x + w, z + d])
        this.cells = []
        this.fields = new Map()
        this.obstacles = []
        this.guardedPair = null
        this.revision = 0
        if (layout.navigation) {
            this.cells = layout.navigation.map(([x,y,z], id) => ({x,y,z,id}))
            this.cells.forEach((node, i) => { node.links = layout.navigation[i][3].map(id => this.cells[id]) })
        } else {
            this.buildGrid()
        }
        this.neighborhoods = new Map()
        for (const node of this.cells) {
            const key = Math.floor(node.x / CELL) + ',' + Math.floor(node.z / CELL)
            if (!this.neighborhoods.has(key)) this.neighborhoods.set(key, [])
            this.neighborhoods.get(key).push(node)
        }
        this.furniture = (layout.zombieAlarm?.furniture ?? []).map(({position, orientation, kind}, id) => {
            const [long, short, height] = sizes[kind]
            return {id, kind, x: position[0], z: position[1], orientation, height,
                width: orientation === 'x' ? long : short, depth: orientation === 'x' ? short : long}
        })
        this.obstacles = this.furniture.map(piece => footprint(piece))
    }

    buildGrid() {
        const columns = Math.ceil(this.size / CELL)
        let previous = []
        for (let z = 0; z < columns; z++) {
            const row = []
            for (let x = 0; x < columns; x++) {
                const worldX = (x + 0.5) * CELL, worldZ = (z + 0.5) * CELL
                const levels = this.terrain?.levels(worldX, worldZ) ?? [0]
                const column = []
                for (const y of levels) {
                    const node = {x: worldX, y, z: worldZ, links: [], id: this.cells.length}
                    if (!this.clear(node, node)) continue
                    this.cells.push(node)
                    column.push(node)
                    for (const neighbor of [...(row[x-1] ?? []), ...(previous[x] ?? [])]) {
                        if (this.clear(node, neighbor) && (!this.terrain || this.clear(neighbor, node))) {
                            neighbor.links.push(node)
                            node.links.push(neighbor)
                        }
                    }
                }
                row.push(column)
            }
            previous = row
        }
    }

    floorHeight(x, z, y = Infinity) {
        let ground = this.terrain ? this.terrain.height(x, z, y) : 0
        for (const [left,base,front,width,height,depth] of this.solids) {
            const top = base + height
            if (top > ground && top <= y + 30 && x >= left && x <= left + width && z >= front && z <= front + depth) ground = top
        }
        return ground
    }

    ceilingHeight(x,z,y) {
        let ceiling = this.terrain?.ceiling(x,z,y) ?? Infinity
        for (const [left,base,front,width,,depth] of this.solids) {
            if (base > y && base < ceiling && x >= left && x <= left+width && z >= front && z <= front+depth) ceiling = base
        }
        return ceiling
    }

    clear(a, b, padding = RADIUS, obstacles = this.obstacles) {
        return (!this.terrain || (padding === 0 ? this.terrain.visible(a, b) : this.terrain.clear(a, b, padding))) &&
            !this.boxes.some(box => intersects(a.x, a.z, b.x, b.z, box, padding)) &&
            !obstacles.some(box => intersects(a.x, a.z, b.x, b.z, box, padding))
    }

    nearest(point, obstacles) {
        let best, min = Infinity
        // Most points occupy a grid square. Try the local neighborhood before
        // testing long routes to nodes on the opposite side of the map.
        const check = node => {
            const distance = (node.x - point.x) ** 2 + (node.z - point.z) ** 2 + ((point.y ?? node.y) - node.y) ** 2
            if (distance < min && this.clear(point, node, RADIUS, obstacles)) {
                best = node
                min = distance
            }
        }
        const cx = Math.floor(point.x / CELL), cz = Math.floor(point.z / CELL)
        for (let z = cz-2; z <= cz+2; z++) {
            for (let x = cx-2; x <= cx+2; x++) {
                for (const node of this.neighborhoods.get(x + ',' + z) ?? []) check(node)
            }
        }
        if (min > (2*CELL)**2) this.cells.forEach(check)
        return best
    }

    // The grid's fixed links already clear walls. Only moving props and optional
    // avoidance areas need to be checked when building a new destination field.
    field(goal, obstacles) {
        let entry = this.fields.get(goal.id)
        if (!entry || entry.obstacles !== obstacles) {
            const field = new Map([[goal.id, goal]])
            const queue = [goal]
            for (let i = 0; i < queue.length; i++) {
                const current = queue[i]
                for (const node of current.links) {
                    if (field.has(node.id)) continue
                    if (obstacles.some(box => intersects(current.x, current.z, node.x, node.z, box, RADIUS))) continue
                    field.set(node.id, current)
                    queue.push(node)
                }
            }
            if (this.fields.size >= 16) this.fields.delete(this.fields.keys().next().value)
            entry = {field, obstacles}
            this.fields.set(goal.id, entry)
        }
        return entry.field
    }

    waypoint(from, target, obstacles = this.obstacles) {
        if (this.clear(from, target, RADIUS, obstacles)) return target
        const goal = this.nearest(target, obstacles), start = this.nearest(from, obstacles)
        if (!goal || !start) return from
        const field = this.field(goal, obstacles)
        let next = field.get(start.id)
        if (!next) return from
        if (!this.clear(from, next, RADIUS, obstacles)) return start
        // Look past collinear grid cells so runners clear corners without taking
        // a right-angle detour for every cell on a diagonal approach.
        while (next !== goal) {
            const after = field.get(next.id)
            if (!this.clear(from, after, RADIUS, obstacles)) break
            next = after
        }
        return next
    }

    path(from, target, obstacles = this.obstacles) {
        if (this.clear(from, target, RADIUS, obstacles)) return [from, target]
        const goal = this.nearest(target, obstacles)
        let node = this.nearest(from, obstacles)
        if (!node || !goal) return []
        const field = this.field(goal, obstacles)
        if (!field.has(node.id)) return []
        const path = [from, node]
        while (node !== goal) {
            node = field.get(node.id)
            path.push(node)
        }
        path.push(target)
        return path
    }

    cutsPath(path, piece, end = piece, padding = RADIUS) {
        const startBox = this.obstacles[piece.id], endBox = footprint(piece, end.x, end.z)
        const swept = [Math.min(startBox[0], endBox[0]), Math.min(startBox[1], endBox[1]),
            Math.max(startBox[2], endBox[2]), Math.max(startBox[3], endBox[3])]
        return path.some((p, i) => i > 0 && intersects(path[i - 1].x, path[i - 1].z, p.x, p.z, swept, padding))
    }

    // Keep both the furniture and every living body clear throughout a shove.
    push(piece, dx, dz, players) {
        const box = footprint(piece, piece.x + dx, piece.z + dz)
        const old = this.obstacles[piece.id]
        const swept = [Math.min(box[0], old[0]), Math.min(box[1], old[1]),
            Math.max(box[2], old[2]), Math.max(box[3], old[3])]
        const overlap = b => swept[0] < b[2] && swept[2] > b[0] && swept[1] < b[3] && swept[3] > b[1]
        if (this.boxes.some(overlap) || this.obstacles.some(b => b !== old && overlap(b)) ||
            players.some(p => p.hp > 0 && intersects(p.x, p.z, p.x, p.z, swept, RADIUS - 0.01))) return false
        piece.x += dx
        piece.z += dz
        this.obstacles = this.obstacles.map((b, id) => id === piece.id ? box : b)
        this.fields.clear()
        this.revision++
        return true
    }

    move(actor, dx, dz) {
        return this.movement.move(actor,dx,dz)
    }
}
