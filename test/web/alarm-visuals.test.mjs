import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {register} from 'node:module'
import {test} from 'node:test'

const lib = new URL('../../www/assets/threejs/', import.meta.url)
register('data:text/javascript,' + encodeURIComponent(`
    export function resolve(name, context, next) {
        const root = ${JSON.stringify(lib.href)}
        return next(name === 'three' ? root + 'three.min.js' : name.replace('three/addons/', root), context)
    }
`))
const THREE = await import('three')
const {alarmBox, setAlarmVision} = await import('../../www/assets/js/AlarmEnvironment.js')
const {alarmFigure, poseFigure, alarmHands} = await import('../../web/solo/AlarmModels.mjs')

test('textured cover keeps every authored face in its original position', async () => {
    for (const map of ['switchyard', 'infirmary', 'relay', 'depot']) {
        const url = new URL('../../www/resources/map/' + map + '.layout.json', import.meta.url)
        const {boxes} = JSON.parse(await readFile(url, 'utf8'))
        for (const box of boxes) {
            const [x,y,z,w,h,d] = box
            const geometry = alarmBox(box)
            geometry.computeBoundingBox()
            assert.deepEqual(geometry.boundingBox.min.toArray(), [x,y,-z-d])
            assert.deepEqual(geometry.boundingBox.max.toArray().map(n => n || 0), [x+w,y+h,-z || 0])
            assert.ok(geometry.attributes.uv.array.every(Number.isFinite))
        }
    }
})

test('equipment, death, conversion and a fresh round never show two sets of hands', () => {
    const camera = new THREE.PerspectiveCamera()
    const view = alarmHands(camera)
    const hands = camera.getObjectByName('alarm-hands')
    const show = (state, kick = 0) => {
        view.update(state, kick, 0)
        return hands.visible ? hands.children.filter(child => child.visible).map(child => child.name) : []
    }
    assert.deepEqual(show(null), [])
    for (const gun of ['pistol','smg','shotgun','knife']) {
        assert.deepEqual(show({hp:100,gun}), [gun])
    }
    assert.deepEqual(show({hp:0,gun:null}), [])
    const carrier = {hp:180,zombie:true,carrier:true}
    assert.deepEqual(show(carrier), ['zombie-alarm-claws'])
    const idle = hands.position.clone()
    assert.deepEqual(show(carrier,.5), ['zombie-alarm-claws'])
    assert.ok(hands.position.z < idle.z)
    assert.deepEqual(show({hp:100,gun:'pistol'}), ['pistol'])
    view.dispose()
    assert.equal(camera.children.length, 0)
})

test('fatigue changes only the targeted vest and horde vision can be reversed', () => {
    const actor = {x:10,z:8,zombie:false}
    const a = alarmFigure(actor), b = alarmFigure(actor)
    const vest = b.getObjectByName('jacket').material
    const tired = new THREE.MeshBasicMaterial({color:0xff8844})
    poseFigure(a, actor, tired)
    assert.equal(a.getObjectByName('jacket').material, tired)
    assert.equal(b.getObjectByName('jacket').material, vest)
    assert.notEqual(a.getObjectByName('leg1').rotation.x, 0)
    poseFigure(a,actor,null)
    assert.equal(a.getObjectByName('jacket').material, vest)
    const scene = new THREE.Scene()
    scene.fog = new THREE.Fog(0)
    setAlarmVision(scene,false)
    const {far,color} = scene.fog.clone()
    setAlarmVision(scene,true)
    assert.ok(scene.fog.far > far)
    assert.ok(!scene.fog.color.equals(color))
    setAlarmVision(scene,false)
    assert.equal(scene.fog.far, far)
    assert.ok(scene.fog.color.equals(color))
})
