import * as THREE from 'three'
import {Utils} from './Utils.js'

const PALETTE = {
    housing: 0x34414a,
    hardware: 0x182329,
    power: 0xf5b951,
    radio: 0x74d8ec,
    extract: 0x9ae5b3,
    ammo: 0xd7aa57,
    medkit: 0xf7827a,
    smg: 0xa8c4eb,
    shotgun: 0xb9a7eb,
    payload: 0xffc369,
    receiver: 0x66e1cd,
    furnitureMetal: 0x557577,
    furnitureCloth: 0x865f53,
    furnitureCushion: 0xaa7c68,
    timber: 0x6e4d35,
    timberLight: 0x957350,
    marking: 0xf3eee0,
}

function shape(parent, geometry, material, size, position) {
    const mesh = new THREE.Mesh(geometry, material)
    mesh.scale.set(...size)
    mesh.position.set(...position)
    parent.add(mesh)
    return mesh
}

export class ZombieAlarmView {
    #root = new THREE.Group()
    #objects = new Map()
    #spots = new Map()
    #furniture = new Map()
    #movingFurniture = new Set()
    #box = new THREE.BoxGeometry()
    #ring = new THREE.RingGeometry(0.87, 1, 32)
    #beacon = new THREE.OctahedronGeometry(1)
    #spotDiamond = new THREE.RingGeometry(0.68, 1, 4)
    #spotMaterial = new THREE.MeshBasicMaterial({
        color: 0xff8959,
        depthTest: false,
        depthWrite: false,
        fog: false,
        toneMapped: false,
        transparent: true,
    })
    #cameraPosition = new THREE.Vector3()
    #cameraRotation = new THREE.Quaternion()
    #furnitureCollision = new THREE.MeshBasicMaterial({visible: false})
    #materials = Object.fromEntries(Object.entries(PALETTE).map(([kind, color]) => [kind,
        (['hardware', 'housing', 'timber', 'timberLight'].includes(kind) || kind.startsWith('furniture'))
            ? new THREE.MeshStandardMaterial({color, roughness: 0.86})
            : new THREE.MeshBasicMaterial({color, toneMapped: false}),
    ]))

    #models

    constructor(scene, wear = null, models = {}) {
        this.#models = models
        for (const material of Object.values(this.#materials)) {
            if (material.isMeshStandardMaterial) material.map = wear
        }
        this.#root.name = 'zombie-alarm-field'
        scene.add(this.#root)
    }

    update(field, barricades = [], spots = [], furniture = [], payloadHolder = null) {
        const active = new Set()
        const track = (key, position, create, parent = this.#root) => {
            active.add(key)
            let object = this.#objects.get(key)
            if (!object) {
                object = create()
                this.#objects.set(key, object)
            }
            if (object.parent !== parent) parent.add(object)
            const {x, y, z} = position
            object.position.set(x, y, -z)
            return object
        }
        if (field?.objective) {
            const objective = field.objective
            const key = `stage-${objective.index}`
            if (objective.kind === 'deliver') {
                track(`${key}-receiver`, objective.destination, () => this.#createProp('receiver'))
                const held = objective.carrierId != null
                if (!held || payloadHolder) {
                    const position = held ? {x: -34, y: 102, z: -14} : objective.pickup
                    const payload = track(`${key}-payload`, position, () => this.#createProp('payload'), payloadHolder ?? this.#root)
                    payload.getObjectByName('alarm-ground-ring').visible = !held
                    payload.getObjectByName('alarm-prop-beacon').visible = !held
                    payload.scale.setScalar(held ? 0.72 : 1)
                }
            } else {
                track(`${key}-${objective.kind}`, objective.position, () => this.#createProp(objective.kind))
            }
        }
        for (const supply of field?.supplies ?? []) {
            const prop = track(`supply-${supply.id}-${supply.kind}`, supply.position, () => this.#createProp(supply.kind))
            if (supply.ammoType) prop.scale.setScalar(0.65)
        }
        for (const barricade of barricades) {
            track(`barricade-${barricade.id}-${barricade.state}`, barricade.position, () => this.#createBarricade(barricade))
        }

        for (const [key, object] of this.#objects) {
            if (active.has(key)) continue
            object.removeFromParent()
            this.#objects.delete(key)
        }
        this.#updateSpots(spots)
        this.#updateFurniture(furniture)
    }

    #updateFurniture(furniture) {
        const active = new Set()
        const now = performance.now()
        this.animateFurniture(now)
        for (const prop of furniture) {
            const {id, kind, orientation, width, depth, height, position: [x, y, z]} = prop
            const signature = `${kind}-${orientation}-${width}-${depth}-${height}`
            active.add(id)
            let entry = this.#furniture.get(id)
            if (entry?.signature !== signature) {
                if (entry) {
                    entry.root.removeFromParent()
                    this.#movingFurniture.delete(entry)
                }
                entry = this.#createFurniture(prop)
                entry.signature = signature
                entry.root.position.set(x, y, -z)
                this.#root.add(entry.root)
                entry.root.updateMatrixWorld()
                this.#furniture.set(id, entry)
            }
            const {root, appearance, offset} = entry
            if (root.position.x === x && root.position.y === y && root.position.z === -z) continue
            offset.set(root.position.x - x, root.position.y - y, root.position.z + z).add(appearance.position)
            root.position.set(x, y, -z)
            root.updateMatrixWorld()
            if (offset.lengthSq() <= 96 ** 2) {
                appearance.position.copy(offset)
                entry.moveStarted = now
                this.#movingFurniture.add(entry)
            } else {
                appearance.position.set(0, 0, 0)
                this.#movingFurniture.delete(entry)
            }
        }
        for (const [id, entry] of this.#furniture) {
            if (active.has(id)) continue
            entry.root.removeFromParent()
            this.#movingFurniture.delete(entry)
            this.#furniture.delete(id)
        }
    }

    animateFurniture(now = performance.now()) {
        for (const entry of this.#movingFurniture) {
            const blend = Math.min(1, (now - entry.moveStarted) / 95)
            if (blend === 1) {
                entry.appearance.position.set(0, 0, 0)
                this.#movingFurniture.delete(entry)
            } else {
                entry.appearance.position.copy(entry.offset).multiplyScalar(1 - blend)
            }
        }
    }

    // Fit the visible model only. The authoritative box stays on the world layer.
    #fit(parent, name, width, height, depth, x = 0, y = 0) {
        const mesh = this.#models[name].scene.children[0].clone()
        const {min, max} = mesh.geometry.boundingBox
        mesh.scale.set(width/(max.x-min.x), height/(max.y-min.y), depth/(max.z-min.z))
        mesh.position.set(x-(max.x+min.x)*mesh.scale.x/2, y-min.y*mesh.scale.y, -(max.z+min.z)*mesh.scale.z/2)
        parent.add(mesh)
    }

    #createFurniture({id, kind, orientation, width, depth, height}) {
        const root = new THREE.Group()
        root.name = `zombie-alarm-furniture-${id}`
        const appearance = new THREE.Group()
        appearance.name = 'furniture-appearance'
        const across = orientation === 'z'
        const w = across ? depth : width
        const d = across ? width : depth
        appearance.rotation.y = across ? Math.PI / 2 : 0
        const part = (material, partWidth, partHeight, partDepth, x, y, z) => shape(
            appearance, this.#box, this.#materials[material],
            [partWidth * w, partHeight * height, partDepth * d],
            [x * w, y * height, z * d],
        )

        if (kind === 'cabinet' && this.#models.metal_locker) {
            for (const side of [-1,1]) this.#fit(appearance, 'metal_locker', w/2, height, d, side*w/4)
            part('power', .1, .018, .016, .35, .82, .495)
        } else if (kind === 'table' && this.#models.metal_desk) {
            this.#fit(appearance, 'metal_desk', w, height, d)
            part('power', .11, .02, .012, -.34, .95, .5)
        } else if (kind === 'cabinet') {
            part('furnitureMetal', 1, 0.92, 0.88, 0, 0.54, -0.06)
            part('hardware', 0.95, 0.09, 1, 0, 0.045, 0)
            for (const side of [-1, 1]) {
                part('housing', 0.44, 0.79, 0.1, side * 0.235, 0.52, 0.4)
                part('hardware', 0.025, 0.15, 0.045, side * 0.095, 0.49, 0.473)
                for (const y of [0.69, 0.72, 0.75]) part('hardware', 0.22, 0.009, 0.013, side * 0.235, y, 0.453)
            }
            part('power', 0.095, 0.016, 0.016, 0.35, 0.82, 0.455)
        } else if (kind === 'table') {
            part('timberLight', 1, 0.13, 1, 0, 0.935, 0)
            for (const x of [-0.43, 0.43]) {
                for (const z of [-0.4, 0.4]) part('furnitureMetal', 0.095, 0.89, 0.13, x, 0.445, z)
                part('housing', 0.065, 0.08, 0.76, x, 0.3, 0)
            }
            part('timber', 0.83, 0.08, 0.06, 0, 0.82, 0.37)
            part('power', 0.11, 0.016, 0.01, -0.34, 0.917, 0.493)
        } else if (kind === 'sofa') {
            part('furnitureCloth', 1, 0.22, 1, 0, 0.23, 0)
            part('furnitureCloth', 1, 0.53, 0.21, 0, 0.735, -0.395)
            for (const side of [-1, 1]) {
                part('furnitureCloth', 0.145, 0.45, 0.94, side * 0.427, 0.51, 0.02)
                part('furnitureCushion', 0.39, 0.13, 0.73, side * 0.2, 0.39, 0.09)
                part('furnitureCushion', 0.38, 0.46, 0.14, side * 0.2, 0.69, -0.232)
                for (const z of [-0.4, 0.4]) part('hardware', 0.1, 0.15, 0.12, side * 0.4, 0.075, z)
            }
            part('power', 0.038, 0.02, 0.01, 0.36, 0.25, 0.494)
        }

        const collider = shape(root, this.#box, this.#furnitureCollision, [width, height, depth], [0, height / 2, 0])
        collider.layers.set(Utils.LAYER_WORLD)
        root.add(appearance)
        return {root, appearance, offset: new THREE.Vector3(), moveStarted: 0}
    }

    #updateSpots(spots) {
        const active = new Set()
        const now = performance.now()
        for (const {id, ms, position} of spots) {
            if (ms <= 0) continue
            active.add(id)
            let marker = this.#spots.get(id)
            if (!marker) {
                marker = new THREE.Mesh(this.#spotDiamond, this.#spotMaterial)
                marker.name = `zombie-alarm-spotted-${id}`
                marker.renderOrder = 1200
                this.#spots.set(id, marker)
                this.#root.add(marker)
            }
            marker.position.copy(position)
            marker.userData.expiresAt = now + ms
        }
        for (const [id, marker] of this.#spots) {
            if (active.has(id)) continue
            marker.removeFromParent()
            this.#spots.delete(id)
        }
    }

    orientSpots(camera) {
        if (!this.#spots.size) return
        const now = performance.now()
        camera.getWorldPosition(this.#cameraPosition)
        camera.getWorldQuaternion(this.#cameraRotation)
        for (const marker of this.#spots.values()) {
            marker.visible = now < marker.userData.expiresAt
            marker.quaternion.copy(this.#cameraRotation)
            const distance = marker.position.distanceTo(this.#cameraPosition)
            marker.scale.setScalar(THREE.MathUtils.clamp(distance * 0.025, 10, 54))
        }
    }

    #createProp(kind) {
        const root = new THREE.Group()
        root.name = `zombie-alarm-${kind}`
        const box = (material, w, h, d, x, y, z) => {
            return shape(root, this.#box, this.#materials[material], [w, h, d], [x, y, z])
        }
        const accent = this.#materials[kind] ?? this.#materials.marking
        const supply = ['ammo', 'medkit', 'smg', 'shotgun', 'payload'].includes(kind)
        const radius = supply ? 54 : 77
        const ring = shape(root, this.#ring, accent, [radius, radius, 1], [0, 2, 0])
        ring.name = 'alarm-ground-ring'
        ring.rotation.x = -Math.PI / 2
        const beaconSize = kind === 'payload' ? [14, 23, 14] : supply ? [7, 10, 7] : [11, 19, 11]
        const beacon = shape(root, this.#beacon, accent, beaconSize, [0, kind === 'payload' ? 105 : supply ? 76 : 151, 0])
        beacon.name = 'alarm-prop-beacon'

        const prop = {
            power:['fuse_box', 62, 102, 38, 12],
            radio:['desk_radio', 60, 70, 32, 54],
            payload:['toolbox_red', 67, 46, 45, 0],
            ammo:['military_ammo_box', 65, 37, 43, 0],
            medkit:['medkit', 58, 46, 32, 0],
        }[kind]
        if (prop && this.#models[prop[0]]) {
            const [name,w,h,d,y] = prop
            if (y) box('housing', w+4, y, d+4, 0, y/2, 0)
            this.#fit(root, name, w,h,d, 0,y)
            if (kind === 'payload') box('payload', w+1, 5, d+1, 0, 8, 0)
            return root
        }

        switch (kind) {
            case 'power':
                box('hardware', 75, 12, 65, 0, 6, 0)
                box('housing', 57, 100, 43, 0, 62, 0)
                box('power', 60, 8, 46, 0, 103, 0)
                for (const side of [-1, 1]) {
                    box('hardware', 34, 38, 3, 0, 72, side * 22)
                    box('power', 10, 26, 4, 0, 75, side * 25).rotation.z = -0.28
                    box('marking', 17, 4, 3, 0, 52, side * 24)
                }
                break
            case 'radio':
                box('hardware', 62, 11, 64, 0, 5.5, 0)
                box('housing', 22, 70, 22, 0, 41, 0)
                box('housing', 70, 38, 45, 0, 80, 0)
                box('hardware', 6, 35, 6, 23, 110, -12)
                for (const side of [-1, 1]) {
                    box('radio', 31, 16, 3, -10, 83, side * 23)
                    box('marking', 5, 5, 3, 21, 79, side * 23)
                }
                break
            case 'extract':
                for (const side of [-1, 1]) {
                    box('hardware', 18, 128, 19, side * 61, 64, 0)
                    box('extract', 21, 52, 22, side * 61, 94, 0)
                }
                box('hardware', 140, 14, 20, 0, 122, 0)
                box('extract', 44, 7, 22, 0, 122, 0)
                break
            case 'payload':
                box('hardware', 67, 34, 45, 0, 20, 0)
                box('payload', 68, 6, 46, 0, 7, 0)
                box('payload', 68, 7, 46, 0, 33, 0)
                box('housing', 28, 4, 9, 0, 47, 0)
                for (const x of [-11, 11]) {
                    box('housing', 5, 12, 9, x, 41, 0)
                    box('marking', 6, 12, 3, x * 1.8, 26, 23)
                    box('marking', 6, 12, 3, x * 1.8, 26, -23)
                }
                break
            case 'receiver':
                box('hardware', 76, 10, 76, 0, 5, 0)
                box('housing', 36, 67, 36, 0, 42, 0)
                box('hardware', 86, 18, 86, 0, 82, 0)
                box('receiver', 57, 4, 53, 0, 92, 0)
                for (const x of [-32, 32]) {
                    for (const z of [-30, 30]) {
                        box('housing', 11, 20, 11, x, 98, z)
                        box('receiver', 12, 5, 12, x, 110, z)
                    }
                }
                break
            case 'medkit':
                box('housing', 62, 35, 44, 0, 28, 0)
                box('marking', 66, 8, 48, 0, 44, 0)
                box('medkit', 8, 2, 31, 0, 49, 0)
                box('medkit', 31, 2, 8, 0, 49, 0)
                for (const side of [-1, 1]) {
                    box('medkit', 22, 7, 3, 0, 29, side * 23)
                    box('medkit', 7, 22, 3, 0, 29, side * 23)
                }
                break
            case 'ammo':
                box('hardware', 60, 14, 42, 0, 15, 0)
                box('housing', 68, 25, 50, 0, 30, 0)
                box('ammo', 70, 6, 51, 0, 43, 0)
                for (const x of [-13, 0, 13]) {
                    box('ammo', 6, 14, 2, x, 28, 26)
                    box('ammo', 6, 14, 2, x, 28, -26)
                }
                break
            case 'smg':
            case 'shotgun': {
                const shotgun = kind === 'shotgun'
                box('hardware', 80, 12, 48, 0, 6, 0)
                box('housing', 83, 30, 53, 0, 26, 0)
                box(kind, 84, 4, 13, 0, 43, 18)
                box(kind, 84, 4, 13, 0, 43, -18)
                box('hardware', 39, 9, 10, shotgun ? -4 : -8, 53, 0)
                box('hardware', shotgun ? 35 : 15, 4, 6, shotgun ? 24 : 18, 55, 0)
                box(kind, 15, 6, 10, shotgun ? -29 : -23, 51, 0)
                if (!shotgun) box(kind, 9, 8, 9, -2, 48, 0).rotation.z = -0.2
                break
            }
        }
        return root
    }

    #createBarricade({id, state, orientation, width}) {
        const root = new THREE.Group()
        root.name = `zombie-alarm-barricade-${id}-${state}`
        root.rotation.y = orientation === 'z' ? Math.PI / 2 : 0
        const box = (material, w, h, d, x, y, z) => {
            return shape(root, this.#box, this.#materials[material], [w, h, d], [x, y, z])
        }
        for (const side of [-1, 1]) {
            const edge = side * (width / 2 - 7)
            box('housing', 16, 218, 33, edge, 109, 0)
            box(state === 'broken' ? 'hardware' : 'power', 18, 13, 35, edge, 191, 0)
            if (state === 'open') box('timberLight', 17, 105, 24, edge - side * 18, 56, -12).rotation.z = side * 0.09
            if (state === 'broken') {
                box('timber', width * 0.26, 25, 22, side * width * 0.27, 19, 0).rotation.z = side * 0.25
                box('timberLight', width * 0.23, 23, 14, side * width * 0.3, 70, 0).rotation.z = -side * 0.37
            }
        }
        if (state === 'boarded') {
            for (let slat = 0; slat < 6; slat++) {
                const plank = box(slat % 2 === 0 ? 'timberLight' : 'timber', width, 35, 23, 0, 18 + slat * 36.6, 0)
                plank.layers.enable(Utils.LAYER_WORLD)
                plank.castShadow = plank.receiveShadow = true
                for (const side of [-1, 1]) {
                    box('hardware', 8, 8, 25, side * (width / 2 - 18), plank.position.y, 0)
                }
            }
        }
        return root
    }

    getRoot() {
        return this.#root
    }

    dispose() {
        this.#materials.housing.map?.dispose()
        for (const object of this.#objects.values()) object.removeFromParent()
        this.#root.removeFromParent()
        this.#root.clear()
        this.#objects.clear()
        this.#spots.clear()
        this.#furniture.clear()
        this.#movingFurniture.clear()
        for (const geometry of [this.#box, this.#ring, this.#beacon, this.#spotDiamond]) geometry.dispose()
        this.#spotMaterial.dispose()
        this.#furnitureCollision.dispose()
        for (const material of Object.values(this.#materials)) material.dispose()
    }
}
