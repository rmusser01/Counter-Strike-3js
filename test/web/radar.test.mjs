import assert from 'node:assert/strict'
import {register} from 'node:module'
import {test} from 'node:test'

const three = new URL('../../www/assets/threejs/three.min.js', import.meta.url)
register('data:text/javascript,' + encodeURIComponent(`export function resolve(name, context, next) {
    return next(name === 'three' ? ${JSON.stringify(three.href)} : name, context)
}`))
const THREE = await import('three')
const {Radar} = await import('../../www/assets/js/hud/Radar.js')
const {Player} = await import('../../www/assets/js/Player.js')
const {Utils} = await import('../../www/assets/js/Utils.js')
const map = await import('../../www/assets/js/MapLayout.js')

test('a radar ray into detailed static cover tests only nearby triangles', () => {
    const geometry = new THREE.PlaneGeometry(1000, 1000, 100, 100)
    const mesh = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial())
    mesh.position.set(20, 40, -30)
    mesh.scale.set(2, 3, 4)
    mesh.updateMatrixWorld()
    const ray = new THREE.Raycaster(new THREE.Vector3(23, 45, 200), new THREE.Vector3(0, 0, -1), 0, 231)
    ray.firstHitOnly = true
    const position = geometry.getAttribute('position')
    let reads = 0
    const getX = position.getX.bind(position)
    position.getX = index => { reads++; return getX(index) }
    const expected = ray.intersectObject(mesh)[0]
    assert(expected)
    const fullScan = reads

    map.indexStaticMapMesh(mesh)
    reads = 0
    const [hit] = ray.intersectObject(mesh)
    assert.equal(hit.distance, expected.distance)
    assert.equal(hit.faceIndex, expected.faceIndex)
    assert(reads < fullScan / 20, `Read ${reads} vertex positions after indexing, compared with ${fullScan} before`)
    ray.far = 229
    assert.deepEqual(ray.intersectObject(mesh), [])
})

test('radar spots living enemies in view, respects cover and updates when the viewing team changes', () => {
    const dots = []
    const centers = []
    const transform = new THREE.Matrix4()
    const operation = new THREE.Matrix4()
    const mapImage = {}
    const ctx = {
        resetTransform() { transform.identity() }, clearRect() {}, save() {}, restore() {}, rect() {}, clip() {},
        drawImage(image) { assert.equal(image, mapImage, 'Draw the map directly, without reading back the HUD canvas') },
        translate(x, y) { transform.multiply(operation.makeTranslation(x, y, 0)) },
        scale(x, y) { transform.multiply(operation.makeScale(x, y, 1)) },
        rotate(angle) { transform.multiply(operation.makeRotationZ(angle)) },
        beginPath() {}, fill() {}, stroke() {},
        arc(x, y) {
            centers.push(new THREE.Vector3(x, y, 0).applyMatrix4(transform))
            if (this.fillStyle === '#FF0000') dots.push([x, y])
        },
    }
    const player = (id, z, isAttacker, horizontal) => new Player({id, isAttacker, health: 100, color: 1, slots: {},
        position: {x: 0, y: 0, z}, sight: 180, look: {horizontal, vertical: 0}, scopeLevel: 0})
    const viewer = player(1, 0, false, 0)
    const enemy = player(2, 400, true, 180)
    const players = [viewer, enemy]
    const scene = new THREE.Scene()
    const wall = new THREE.Mesh(new THREE.BoxGeometry(200, 240, 12), new THREE.MeshBasicMaterial())
    wall.layers.enable(Utils.LAYER_WORLD)
    scene.add(wall)
    // The rendered avatar can contain thousands of animated triangles.
    const avatar = new THREE.Mesh()
    avatar.layers.set(Utils.LAYER_PLAYERS)
    let avatarRaycasts = 0
    avatar.raycast = () => { avatarRaycasts++ }
    scene.add(avatar)
    const game = {players, getScene: () => scene,
        getEnemyPlayers: (p) => players.filter((other) => other.isAttacker() !== p.isAttacker()),
        intersectWorld: (ray) => ray.intersectObjects([wall], false),
    }
    const canvas = {width: 1135, height: 1135, clientWidth: 160, getContext: () => ctx}
    ctx.canvas = canvas
    const radar = new Radar(canvas, mapImage,
        {radarImgBoundary: 1000, boundary: {min: [-500,-500], max: [500,500]}}, game)
    radar.setZoom(1, true)
    const redraw = (p = viewer) => {
        dots.length = 0
        scene.updateMatrixWorld()
        radar.update([p], p.getId(), p.data.look.horizontal, null)
        return dots.slice()
    }
    wall.position.set(0, 120, -450)
    assert.deepEqual(redraw(), [[0,-400]])
    assert.equal(canvas.width, 160)
    wall.position.z = -390
    assert.deepEqual(redraw(), [])
    wall.position.x = 200
    assert.deepEqual(redraw(enemy), [[0,-0]])
    viewer.data.look.horizontal = 180
    assert.deepEqual(redraw(), [])
    viewer.data.look.horizontal = 0
    const obstruction = player(3, 200, false, 180)
    players.push(obstruction)
    assert.deepEqual(redraw(), [])
    obstruction.data.health = 0
    assert.deepEqual(redraw(), [[0,-400]])
    enemy.data.health = 0
    assert.deepEqual(redraw(), [])
    assert.equal(avatarRaycasts, 0)

    viewer.data.position.x = 120
    viewer.data.position.z = 100
    radar.setZoom(2, true)
    centers.length = 0
    radar.update([viewer], viewer.getId(), 90, {x: 220, z: 100})
    assert(centers[0].distanceTo(new THREE.Vector3(80, 80, 0)) < 1e-8, 'The viewer stays at the center')
    assert(centers.at(-1).distanceTo(new THREE.Vector3(80, 48, 0)) < 1e-8, 'Zoom and rotation apply to the bomb')
})
