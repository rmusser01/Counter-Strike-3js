import * as THREE from 'three'

const HOSTAGE_COLOR = 0xffc76d
const EXTRACTION_COLOR = 0x62e5cf

function addBox(group, geometry, material, width, height, depth, x, y, z) {
    const mesh = new THREE.Mesh(geometry, material)
    mesh.scale.set(width, height, depth)
    mesh.position.set(x, y, z)
    group.add(mesh)
}

function createHostage(id) {
    const root = new THREE.Group()
    root.name = `hostage-${id}`
    const figure = new THREE.Group()
    const box = new THREE.BoxGeometry()
    const coveralls = new THREE.MeshLambertMaterial({color: 0x273943})
    const vest = new THREE.MeshLambertMaterial({color: 0xe49c38})
    const accent = new THREE.MeshBasicMaterial({color: HOSTAGE_COLOR, toneMapped: false})
    const face = new THREE.MeshLambertMaterial({color: 0xa96f4f})

    // Kneeling worker with a high-visibility vest and hard hat.
    for (const side of [-1, 1]) {
        addBox(figure, box, coveralls, 24, 27, 52, side * 17, 14, 0)
        addBox(figure, box, coveralls, 16, 34, 23, side * 34, 55, 13)
    }
    addBox(figure, box, vest, 52, 60, 38, 0, 58, 0)
    addBox(figure, box, accent, 53, 6, 39, 0, 45, 0)

    const head = new THREE.Mesh(new THREE.IcosahedronGeometry(20, 1), face)
    head.position.y = 106
    const helmet = new THREE.Mesh(new THREE.SphereGeometry(23, 12, 5, 0, 2 * Math.PI, 0, Math.PI / 2), vest)
    helmet.position.y = 108
    const ring = new THREE.Mesh(new THREE.RingGeometry(59, 65, 24), accent)
    ring.rotation.x = -Math.PI / 2
    ring.position.y = 2
    figure.add(head, helmet, ring)

    const beacon = new THREE.Mesh(new THREE.OctahedronGeometry(19), accent)
    root.add(figure, beacon)
    return {root, figure, beacon}
}

function createExtraction(area, index) {
    const {x, y, z, width, depth} = area
    const pad = new THREE.Group()
    pad.name = `hostage-extraction-${index}`
    pad.position.set(x + width / 2, y, -z - depth / 2)
    const floor = new THREE.Mesh(
        new THREE.PlaneGeometry(width, depth),
        new THREE.MeshBasicMaterial({
            color: EXTRACTION_COLOR,
            transparent: true,
            opacity: 0.18,
            depthWrite: false,
            toneMapped: false,
        }),
    )
    floor.rotation.x = -Math.PI / 2
    floor.position.y = 2
    pad.add(floor)

    const box = new THREE.BoxGeometry()
    const line = new THREE.MeshBasicMaterial({color: EXTRACTION_COLOR, toneMapped: false})
    const post = new THREE.MeshLambertMaterial({color: 0x29534f})
    const edge = 16
    for (const side of [-1, 1]) {
        const edgeX = side * (width - edge) / 2
        const edgeZ = (depth - edge) / 2
        addBox(pad, box, line, width, 4, edge, 0, 3, side * edgeZ)
        addBox(pad, box, line, edge, 4, depth, edgeX, 3, 0)

        for (const corner of [-edgeZ, edgeZ]) {
            addBox(pad, box, post, 28, 110, 28, edgeX, 55, corner)
            addBox(pad, box, line, 30, 17, 30, edgeX, 111, corner)
        }
    }
    return pad
}

export class HostageRescueView {
    #root = new THREE.Group()
    #hostages = new Map()

    constructor(scene, extraction) {
        this.#root.name = 'hostage-rescue'
        extraction.forEach((area, index) => this.#root.add(createExtraction(area, index)))
        scene.add(this.#root)
    }

    update(hostages, viewPlayerId) {
        for (const {root} of this.#hostages.values()) root.visible = false
        for (const {id, position, escortId, rescued} of hostages) {
            let marker = this.#hostages.get(id)
            if (!marker) {
                marker = createHostage(id)
                this.#hostages.set(id, marker)
                this.#root.add(marker.root)
            }
            marker.root.visible = !rescued && escortId !== viewPlayerId
            marker.root.position.set(position.x, position.y, -position.z)
            marker.figure.visible = escortId === null
            marker.beacon.position.y = escortId === null ? 167 : 225
        }
    }

    dispose() {
        this.#root.removeFromParent()
        const resources = new Set()
        this.#root.traverse((object) => {
            if (object.isMesh) {
                resources.add(object.geometry)
                resources.add(object.material)
            }
        })
        for (const resource of resources) resource.dispose()
    }
}
