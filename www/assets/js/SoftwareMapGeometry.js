import {Box3, BufferAttribute, BufferGeometry, DynamicDrawUsage, Frustum, Matrix4, Mesh, Plane, Vector3} from 'three'

const cellSize = 640

function partition(mesh) {
    const source = mesh.geometry, indices = source.index.array
    const cells = [], lookup = new Map(), triangleCells = new Uint32Array(indices.length / 3)
    const a = new Vector3(), b = new Vector3(), c = new Vector3()
    const positions = source.attributes.position
    mesh.updateWorldMatrix(true, false)
    for (let i = 0; i < indices.length; i += 3) {
        a.fromBufferAttribute(positions, indices[i]).applyMatrix4(mesh.matrixWorld)
        b.fromBufferAttribute(positions, indices[i + 1]).applyMatrix4(mesh.matrixWorld)
        c.fromBufferAttribute(positions, indices[i + 2]).applyMatrix4(mesh.matrixWorld)
        const x = Math.floor((a.x + b.x + c.x) / (3 * cellSize))
        const z = Math.floor((a.z + b.z + c.z) / (3 * cellSize))
        const key = x + ',' + z
        let id = lookup.get(key)
        if (id === undefined) {
            id = cells.length
            lookup.set(key, id)
            cells.push({box: new Box3(), visible: false})
        }
        // A large triangle can cross several cells. Test the full bounds of the assigned faces.
        cells[id].box.expandByPoint(a).expandByPoint(b).expandByPoint(c)
        triangleCells[i / 3] = id
    }
    const geometry = new BufferGeometry()
    for (const [name, attribute] of Object.entries(source.attributes)) geometry.setAttribute(name, attribute)
    geometry.boundingSphere = source.boundingSphere
    geometry.boundingBox = source.boundingBox
    geometry.setIndex(new BufferAttribute(new indices.constructor(indices.length), 1).setUsage(DynamicDrawUsage))
    geometry.setDrawRange(0, 0)
    const draw = new Mesh(geometry, mesh.material)
    draw.renderOrder = mesh.renderOrder
    draw.matrixAutoUpdate = false
    // World raycasts still see the original mesh and BVH, including its original face indices.
    mesh.layers.disable(0)
    mesh.add(draw)
    return {mesh, draw, cells, triangleCells, indices}
}

export class SoftwareMapGeometry {
    #parts
    #frustum = new Frustum()
    #projection = new Matrix4()
    #fogPlane = new Plane()
    #corner = new Vector3()

    constructor(meshes) {
        this.#parts = meshes.filter(mesh => mesh.layers.isEnabled(0) && mesh.geometry.index?.count >= 3000
            && !mesh.geometry.groups.length && !Array.isArray(mesh.material)).map(partition)
    }

    update(camera, fog) {
        if (!this.#parts.length) return
        camera.updateWorldMatrix(true, false)
        this.#frustum.setFromProjectionMatrix(this.#projection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse))
        if (fog?.isFog) this.#fogPlane.setComponents(0, 0, 1, fog.far).applyMatrix4(camera.matrixWorld)
        for (const {mesh, draw, cells, triangleCells, indices} of this.#parts) {
            let changed = false
            for (const cell of cells) {
                const visible = this.#frustum.intersectsBox(cell.box)
                    && (!fog?.isFog || !mesh.material.fog || this.#insideFog(cell.box))
                if (cell.visible !== visible) changed = true
                cell.visible = visible
            }
            if (!changed) continue

            // Compact in original order, including double-sided alpha surfaces, into one draw per material.
            const index = draw.geometry.index, output = index.array
            let count = 0
            for (let face = 0; face < triangleCells.length; face++) {
                if (!cells[triangleCells[face]].visible) continue
                const i = face * 3
                output[count++] = indices[i]
                output[count++] = indices[i + 1]
                output[count++] = indices[i + 2]
            }
            draw.geometry.setDrawRange(0, count)
            if (count) {
                index.clearUpdateRanges()
                index.addUpdateRange(0, count)
                index.needsUpdate = true
            }
        }
    }

    #insideFog({min, max}) {
        const {normal} = this.#fogPlane
        this.#corner.set(normal.x >= 0 ? max.x : min.x, normal.y >= 0 ? max.y : min.y, normal.z >= 0 ? max.z : min.z)
        return this.#fogPlane.distanceToPoint(this.#corner) >= 0
    }

    dispose() {
        for (const {mesh, draw} of this.#parts) {
            draw.removeFromParent()
            draw.geometry.dispose()
            mesh.layers.enable(0)
        }
        this.#parts.length = 0
    }
}
