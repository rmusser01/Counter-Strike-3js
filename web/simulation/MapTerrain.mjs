// Game coordinates are X/Y-up/Z. Bucket the authored faces so height and wall
// queries only inspect the part of the map occupied by the actor.
const BUCKET = 320
const STEP_HEIGHT = 30
const EPSILON = 0.00001

// Visit each cell a ray crosses. At tied boundaries step one axis at a time,
// so a segment passing through a corner stays face-connected in both directions.
export function* traversedCells(from, to, size = 1) {
    const cell = from.map(v => Math.floor(v/size)), end = to.map(v => Math.floor(v/size))
    const delta = to.map((v,i) => v - from[i]), direction = delta.map(Math.sign)
    const stride = delta.map(d => d === 0 ? Infinity : size/Math.abs(d))
    const next = cell.map((v,i) => delta[i] === 0 ? Infinity :
        ((v + (direction[i] > 0 ? 1 : 0))*size - from[i]) / delta[i])
    yield [...cell]
    while (true) {
        let axis = -1
        for (let i = 0; i < 3; i++) {
            if (cell[i] !== end[i] && (axis < 0 || next[i] < next[axis])) axis = i
        }
        if (axis < 0) return
        cell[axis] += direction[axis]
        next[axis] += stride[axis]
        yield [...cell]
    }
}

function distanceToEdge(x, z, a, b) {
    const dx = b[0] - a[0], dz = b[2] - a[2]
    const t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[2]) * dz) / (dx * dx + dz * dz || 1)))
    return Math.hypot(x - a[0] - t * dx, z - a[2] - t * dz)
}

function triangleHeight([a, b, c], x, z) {
    const ux = b[0] - a[0], uz = b[2] - a[2], vx = c[0] - a[0], vz = c[2] - a[2]
    const det = ux * vz - uz * vx
    const u = ((x - a[0]) * vz - (z - a[2]) * vx) / det
    const v = ((z - a[2]) * ux - (x - a[0]) * uz) / det
    if (u >= -EPSILON && v >= -EPSILON && u + v <= 1 + EPSILON) {
        return a[1] + u * (b[1] - a[1]) + v * (c[1] - a[1])
    }
}

// Segment/triangle intersection in 3-D, including rotated walls and ramps.
function hitFace(from, direction, [a,b,c]) {
    const [dx,dy,dz] = direction
    const ux = b[0]-a[0], uy = b[1]-a[1], uz = b[2]-a[2]
    const vx = c[0]-a[0], vy = c[1]-a[1], vz = c[2]-a[2]
    const hx = dy*vz-dz*vy, hy = dz*vx-dx*vz, hz = dx*vy-dy*vx
    const det = ux*hx+uy*hy+uz*hz
    if (Math.abs(det) < EPSILON) return false
    const sx = from[0]-a[0], sy = from[1]-a[1], sz = from[2]-a[2]
    const u = (sx*hx+sy*hy+sz*hz)/det
    if (u < 0 || u > 1) return false
    const qx = sy*uz-sz*uy, qy = sz*ux-sx*uz, qz = sx*uy-sy*ux
    const v = (dx*qx+dy*qy+dz*qz)/det
    const t = (vx*qx+vy*qy+vz*qz)/det
    return v >= 0 && u+v <= 1 && t > 0 && t < 1 ? t : false
}

export class MapTerrain {
    constructor(layout) {
        this.buckets = new Map()
        const boundary = new Set(layout.boundaryPolygons)
        for (const [id, polygon] of layout.polygons.entries()) {
            const [a, b, c, d] = polygon
            const triangles = [[a,b,c]]
            if (d) triangles.push([a,c,d])
            for (const points of triangles) {
                const [p,q,r] = points
                const ux = q[0]-p[0], uy = q[1]-p[1], uz = q[2]-p[2]
                const vx = r[0]-p[0], vy = r[1]-p[1], vz = r[2]-p[2]
                const floor = Math.abs(uz*vx - ux*vz) >= 0.7 * Math.hypot(uy*vz - uz*vy, uz*vx - ux*vz, ux*vy - uy*vx)
                const normal = [uy*vz-uz*vy, uz*vx-ux*vz, ux*vy-uy*vx]
                const length = Math.hypot(...normal) || 1
                const face = {points, normal: normal.map(n => n/length), floor, walkable: floor && !boundary.has(id),
                    low: Math.min(p[1],q[1],r[1]), high: Math.max(p[1],q[1],r[1])}
                const minX = Math.min(p[0],q[0],r[0]), maxX = Math.max(p[0],q[0],r[0])
                const minZ = Math.min(p[2],q[2],r[2]), maxZ = Math.max(p[2],q[2],r[2])
                // Include the neighbor bucket for players standing alongside a wall.
                for (let z = Math.floor((minZ - 60) / BUCKET); z <= Math.floor((maxZ + 60) / BUCKET); z++) {
                    for (let x = Math.floor((minX - 60) / BUCKET); x <= Math.floor((maxX + 60) / BUCKET); x++) {
                        const key = x + ',' + z
                        if (!this.buckets.has(key)) this.buckets.set(key, [])
                        this.buckets.get(key).push(face)
                    }
                }
            }
        }
    }

    faces(x, z) {
        return this.buckets.get(Math.floor(x / BUCKET) + ',' + Math.floor(z / BUCKET)) ?? []
    }

    levels(x, z) {
        const heights = new Set()
        for (const face of this.faces(x, z)) {
            if (!face.walkable) continue
            const y = triangleHeight(face.points, x, z)
            if (y !== undefined) heights.add(Math.round(y * 1000) / 1000)
        }
        return [...heights]
    }

    height(x, z, previous = Infinity, stepHeight = STEP_HEIGHT) {
        let best = -Infinity
        for (const face of this.faces(x, z)) {
            if (!face.walkable || face.low > previous + stepHeight || face.high < best) continue
            const y = triangleHeight(face.points, x, z)
            if (y !== undefined && y <= previous + stepHeight && y > best) best = y
        }
        return best
    }

    ceiling(x,z,y) {
        let lowest = Infinity
        for (const face of this.faces(x,z)) {
            if (!face.floor || face.high <= y || face.low >= lowest) continue
            const surface = triangleHeight(face.points,x,z)
            if (surface > y && surface < lowest) lowest = surface
        }
        return lowest
    }

    blocked(x, y, z, radius, height = 170) {
        for (const face of this.faces(x, z)) {
            if (face.high <= y + STEP_HEIGHT || face.low >= y + height) continue
            if (face.floor) {
                const ceiling = triangleHeight(face.points, x, z)
                if (ceiling > y + STEP_HEIGHT && ceiling < y + height) return true
            } else {
                const [a,b,c] = face.points
                if ((a[0] === b[0] && a[0] === c[0]) || (a[2] === b[2] && a[2] === c[2])) {
                    if (x >= Math.min(a[0],b[0],c[0])-radius && x <= Math.max(a[0],b[0],c[0])+radius &&
                        z >= Math.min(a[2],b[2],c[2])-radius && z <= Math.max(a[2],b[2],c[2])+radius) return true
                    continue
                }
                if (distanceToEdge(x,z,a,b) <= radius || distanceToEdge(x,z,b,c) <= radius ||
                    distanceToEdge(x,z,c,a) <= radius) return true
            }
        }
        return false
    }

    visible(a, b) {
        const y = (a.y ?? this.height(a.x, a.z)) + 125
        const targetY = (b.y ?? this.height(b.x, b.z)) + 125
        if (!Number.isFinite(y) || !Number.isFinite(targetY)) return false
        return this.rayFraction([a.x,y,a.z], [b.x,targetY,b.z], true) === 1
    }

    rayFraction(from, to, anyHit = false, hitNormal) {
        const direction = to.map((n,i) => n-from[i])
        let closest = 1
        const tested = new Set()
        for (const [x,,z] of traversedCells([from[0],0,from[2]], [to[0],0,to[2]], BUCKET)) {
            for (const face of this.buckets.get(x + ',' + z) ?? []) {
                if (tested.has(face)) continue
                tested.add(face)
                const fraction = hitFace(from, direction, face.points)
                if (fraction !== false && fraction < closest) {
                    if (hitNormal) {
                        const sign = face.normal.reduce((dot,n,i) => dot + n*direction[i], 0) > 0 ? -1 : 1
                        for (let i=0; i<3; i++) hitNormal[i] = sign*face.normal[i]
                    }
                    if (anyHit) return fraction
                    closest = fraction
                }
            }
        }
        return closest
    }

    clear(a, b, radius) {
        let y = this.height(a.x, a.z, a.y)
        if (!Number.isFinite(y)) return false
        const distance = Math.hypot(b.x - a.x, b.z - a.z)
        const steps = Math.max(1, Math.ceil(distance / 20))
        for (let i = 1; i <= steps; i++) {
            const x = a.x + (b.x - a.x) * i / steps, z = a.z + (b.z - a.z) * i / steps
            const next = this.height(x, z, y)
            if (!Number.isFinite(next) || y - next > 100 || this.blocked(x, next, z, Math.max(1, radius))) return false
            y = next
        }
        return b.y === undefined || Math.abs(y - b.y) <= STEP_HEIGHT
    }
}
