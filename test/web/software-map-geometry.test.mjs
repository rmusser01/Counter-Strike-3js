import assert from 'node:assert/strict'
import {register} from 'node:module'
import {test} from 'node:test'

const three = new URL('../../www/assets/threejs/three.min.js', import.meta.url)
register('data:text/javascript,' + encodeURIComponent(`export function resolve(name, context, next) {
    return next(name === 'three' ? ${JSON.stringify(three.href)} : name, context)
}`))
const {BufferGeometry, Float32BufferAttribute, Fog, Mesh, MeshBasicMaterial, PerspectiveCamera, Scene} = await import('three')
const {SoftwareMapGeometry} = await import('../../www/assets/js/SoftwareMapGeometry.js')

test('compacting stadium draws keeps crossing triangles and original face order, including transparent surfaces', () => {
    const mesh = new Mesh(new BufferGeometry(), new MeshBasicMaterial({transparent: true}))
    const vertices = [
        0, 0, 2000, 10, 0, 2000, 0, 10, 2000,
        0, 0, -1000, 10, 0, -1000, 0, 10, -1000,
        0, 0, -4700, 10, 0, -4700, 0, 10, -4700,
        0, 20, -1000, 4000, 20, -1000, 3700, 45, -1000,
    ]
    mesh.geometry.setAttribute('position', new Float32BufferAttribute(vertices, 3))
    const faces = Array.from({length: 1200}, (_, i) => i % 4)
    const indices = faces.flatMap(f => [f * 3, f * 3 + 1, f * 3 + 2])
    mesh.geometry.setIndex(indices)
    mesh.layers.enable(1)
    const scene = new Scene()
    scene.add(mesh)
    const camera = new PerspectiveCamera(90, 1, 1, 20000), fog = new Fog(0x273743, 700, 4100)
    const map = new SoftwareMapGeometry([mesh])
    function selection() {
        map.update(camera, fog)
        let result
        scene.traverseVisible(o => {
            if (o.isMesh && o.layers.test(camera.layers)) {
                assert.equal(result, undefined, 'keep one draw per original material')
                const g = o.geometry
                result = Array.from(g.index.array.slice(0, g.drawRange.count))
            }
        })
        return result ?? []
    }
    const expected = (...visible) => indices.filter(i => visible.includes(Math.floor(i / 3)))
    assert.deepEqual(selection(), expected(1, 3))
    const draw = mesh.children[0]
    const version = draw.geometry.index.version
    assert.deepEqual(selection(), expected(1, 3))
    assert.equal(draw.geometry.index.version, version, 'a stationary view reuses the GPU index')
    fog.far = 5150
    assert.deepEqual(selection(), expected(1, 2, 3))
    camera.rotation.y = Math.PI
    assert.deepEqual(selection(), expected(0))
    assert.deepEqual(Array.from(mesh.geometry.index.array), indices, 'world rays keep the entire original mesh')
    assert(mesh.layers.isEnabled(1))
    map.dispose()
    assert(mesh.layers.isEnabled(0))
    assert.equal(mesh.children.length, 0)
})
