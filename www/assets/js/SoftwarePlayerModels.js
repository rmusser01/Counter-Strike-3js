import {BufferGeometry, FileLoader, Frustum, Group, Matrix4, Sphere, Vector3} from 'three'

// In player-root coordinates this encloses the standing/crouching rig, its outstretched arms and its weapons.
const playerBounds = new Sphere(new Vector3(0, 95, 0), 200)
const playerHeight = 190
const fullDetailPixels = 96

export class SoftwarePlayerModels {
    #indices
    #reduced = new Map()
    #players = []
    #frustum = new Frustum()
    #projection = new Matrix4()
    #sphere = new Sphere()
    #viewCenter = new Vector3()

    constructor(indices) {
        this.#indices = indices
    }

    static async load() {
        const indices = await new FileLoader().setResponseType('json').loadAsync('./resources/model/player-lod.json')
        return new SoftwarePlayerModels(indices)
    }

    track(player) {
        // Gameplay owns visibility of the player and figure, including first-person spectating.
        const figure = player.getObjectByName('figure')
        const visual = new Group()
        visual.add(...figure.children)
        figure.add(visual)
        const parts = []
        const skeletons = new Map()
        visual.traverse(mesh => {
            // SkeletonUtils clones a skeleton per mesh, even for parts driven by the same player rig.
            const rig = mesh.skeleton
            if (rig) {
                const shared = skeletons.get(rig.boneInverses)
                if (shared && shared.bones.length === rig.bones.length && shared.bones.every((bone, i) => bone === rig.bones[i])) {
                    mesh.skeleton = shared
                } else {
                    skeletons.set(rig.boneInverses, rig)
                }
            }
            const indices = this.#indices[mesh.name]
            if (!mesh.isSkinnedMesh || !indices) return
            const full = mesh.geometry
            let reduced = this.#reduced.get(full)
            if (!reduced) {
                reduced = new BufferGeometry()
                for (const [name, attribute] of Object.entries(full.attributes)) reduced.setAttribute(name, attribute)
                reduced.setIndex(indices)
                this.#reduced.set(full, reduced)
            }
            parts.push({mesh, full, reduced})
        })
        this.#players.push({player, visual, parts, distant: false})
    }

    update(camera, fog, bufferHeight) {
        camera.updateWorldMatrix(true, false)
        this.#frustum.setFromProjectionMatrix(this.#projection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse))
        const focalPixels = bufferHeight * camera.projectionMatrix.elements[5] * 0.5
        for (const actor of this.#players) {
            if (!actor.player.visible) continue
            actor.player.updateWorldMatrix(true, false)
            const bounds = this.#sphere.copy(playerBounds).applyMatrix4(actor.player.matrixWorld)
            const depth = -this.#viewCenter.copy(bounds.center).applyMatrix4(camera.matrixWorldInverse).z
            actor.visual.visible = this.#frustum.intersectsSphere(bounds) && (!fog?.isFog || depth - bounds.radius < fog.far)
            if (!actor.visual.visible) continue
            // The visibility sphere includes outstretched weapons. Size the body LOD at the body itself.
            const distant = playerHeight * focalPixels / Math.max(1, depth) < fullDetailPixels
            if (distant === actor.distant) continue
            for (const {mesh, full, reduced} of actor.parts) mesh.geometry = distant ? reduced : full
            actor.distant = distant
        }
    }

    dispose() {
        for (const geometry of this.#reduced.values()) geometry.dispose()
        this.#reduced.clear()
        this.#players.length = 0
    }
}
