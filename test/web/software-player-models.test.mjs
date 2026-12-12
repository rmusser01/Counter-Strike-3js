import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {register} from 'node:module'
import {test} from 'node:test'

const three = new URL('../../www/assets/threejs/three.min.js', import.meta.url)
register('data:text/javascript,' + encodeURIComponent(`export function resolve(name, context, next) {
    return next(name === 'three' ? ${JSON.stringify(three.href)} : name, context)
}`))
const {BoxGeometry, Float32BufferAttribute, Fog, Group, PerspectiveCamera, SkinnedMesh, Uint16BufferAttribute} = await import('three')
const {SoftwarePlayerModels} = await import('../../www/assets/js/SoftwarePlayerModels.js')

function actor(geometry) {
    const player = new Group(), figure = new Group(), sight = new Group()
    figure.name = 'figure'
    const body = new SkinnedMesh(geometry)
    body.name = 'body'
    figure.add(body)
    player.add(figure, sight)
    return {player, figure, body, sight}
}

function drawn(player, object) {
    let found = false
    player.traverseVisible(child => { if (child === object) found = true })
    return found
}

test('cloned parts upload one pose per rig and keep separate players and skins independent', async () => {
    const {Bone, Skeleton} = await import('three')
    const {clone} = await import('../../www/assets/threejs/utils/SkeletonUtils.js')
    const {player, figure, body} = actor(new BoxGeometry())
    const hip = new Bone(), arm = new Bone()
    figure.add(hip, arm)
    body.bind(new Skeleton([hip, arm]))
    const head = new SkinnedMesh(body.geometry)
    head.name = 'head'
    head.bind(body.skeleton)
    const other = new SkinnedMesh(body.geometry)
    other.name = 'other'
    other.bind(new Skeleton([arm, hip]))
    figure.add(head, other)
    const models = new SoftwarePlayerModels({})
    const clones = [clone(player), clone(player)]
    for (const copy of clones) {
        models.track(copy)
        const skeleton = copy.getObjectByName('body').skeleton
        assert(copy.getObjectByName('head').skeleton === skeleton, 'both meshes use the same bone texture')
        assert.notEqual(copy.getObjectByName('other').skeleton, skeleton)
        assert.notEqual(skeleton.bones[0], hip)
    }
    assert.notEqual(clones[0].getObjectByName('body').skeleton, clones[1].getObjectByName('body').skeleton)
})

test('only the remote figure is culled, with room for crouches and weapons at the screen and fog edges', () => {
    const models = new SoftwarePlayerModels({})
    const camera = new PerspectiveCamera(90, 1, 1, 20000)
    camera.position.y = 100
    const fog = new Fog(0x273743, 700, 4100)
    const {player, figure, body, sight} = actor(new BoxGeometry())
    models.track(player)
    function visibleAt(x, z) {
        player.position.set(x, 0, z)
        models.update(camera, fog, 225)
        return drawn(player, body)
    }
    assert.equal(visibleAt(0, 1000), false, 'behind the viewer')
    assert(drawn(player, sight), 'spectator camera stays independent of the figure')
    assert(visibleAt(1120, -1000), 'a weapon can enter the view before the player center')
    assert(visibleAt(0, -4200), 'part of the figure can still be inside the fog boundary')
    assert.equal(visibleAt(0, -4600), false)
    fog.far = 5150
    assert(visibleAt(0, -4600), 'zombie vision reaches farther')
    camera.rotation.y = Math.PI
    assert(visibleAt(0, 1000), 'turning the camera reveals the player in the same frame')
    figure.visible = false
    assert.equal(visibleAt(0, 1000), false, 'spectating keeps the viewed figure hidden')
    figure.visible = true
    player.visible = false
    assert.equal(visibleAt(0, 1000), false, 'dead players stay hidden')
})

test('distant figures share a reduced index while close and scoped figures use the full skinned geometry', () => {
    const full = new BoxGeometry()
    const weights = new Float32BufferAttribute(new Float32Array(full.attributes.position.count * 4), 4)
    const joints = new Uint16BufferAttribute(new Uint16Array(full.attributes.position.count * 4), 4)
    full.setAttribute('skinWeight', weights)
    full.setAttribute('skinIndex', joints)
    const indices = Array.from(full.index.array.slice(0, 12))
    const models = new SoftwarePlayerModels({body: indices})
    const camera = new PerspectiveCamera(70, 16 / 9, 1, 20000)
    camera.position.y = 100
    const a = actor(full), b = actor(full)
    for (const {player} of [a, b]) {
        player.position.z = -1000
        models.track(player)
    }
    models.update(camera, null, 225)
    const reduced = a.body.geometry
    assert.equal(reduced.index.count, indices.length)
    assert.equal(b.body.geometry, reduced)
    assert.equal(reduced.attributes.position, full.attributes.position)
    assert.equal(reduced.attributes.uv, full.attributes.uv)
    assert.equal(reduced.attributes.normal, full.attributes.normal)
    assert.equal(reduced.attributes.skinWeight, weights)
    assert.equal(reduced.attributes.skinIndex, joints)

    // At 380 units the body is about 80 pixels tall. Its extended weapon bounds reach much closer.
    a.player.position.z = -380
    models.update(camera, null, 225)
    assert(a.body.geometry === reduced, 'projected body height controls detail')
    camera.zoom = 4
    camera.updateProjectionMatrix()
    models.update(camera, null, 225)
    assert.equal(a.body.geometry, full)
    camera.zoom = 1
    camera.updateProjectionMatrix()
    a.player.position.z = -200
    models.update(camera, null, 225)
    assert.equal(a.body.geometry, full)
    assert.equal(b.body.geometry, reduced)
    let disposed = 0
    reduced.addEventListener('dispose', () => disposed++)
    models.dispose()
    assert.equal(disposed, 1)
})

test('the reduced player asset references valid vertices and retains every skinned material', async () => {
    const url = name => new URL('../../www/resources/model/' + name, import.meta.url)
    const [model, json] = await Promise.all([readFile(url('player.glb')), readFile(url('player-lod.json'), 'utf8')])
    const gltf = JSON.parse(model.toString('utf8', 20, 20 + model.readUInt32LE(12)))
    const indices = JSON.parse(json)
    assert.deepEqual(Object.keys(indices).sort(), gltf.meshes.map(mesh => mesh.name).sort())
    let full = 0, reduced = 0
    for (const mesh of gltf.meshes) {
        const primitive = mesh.primitives[0], lod = indices[mesh.name]
        const vertices = gltf.accessors[primitive.attributes.POSITION].count
        assert(lod.length > 0 && lod.length % 3 === 0)
        assert(lod.every(i => Number.isInteger(i) && i >= 0 && i < vertices))
        full += gltf.accessors[primitive.indices].count
        reduced += lod.length
    }
    assert(reduced < full / 4, 'the distant mesh must materially reduce vertex work')
})
