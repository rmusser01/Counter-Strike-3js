import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {register} from 'node:module'
import {test} from 'node:test'
import {portableArt} from '../../web/build-solo.mjs'

const lib = new URL('../../www/assets/threejs/', import.meta.url)
register('data:text/javascript,' + encodeURIComponent(`
    export function resolve(name, context, next) {
        const root = ${JSON.stringify(lib.href)}
        return next(name === 'three' ? root + 'three.min.js' : name.replace('three/addons/', root), context)
    }
`))
const THREE = await import('three')
const {alarmBox, setAlarmVision} = await import('../../www/assets/js/AlarmEnvironment.js')
const {alarmFigure, poseFigure, alarmHands, releaseFigure} = await import('../../web/solo/AlarmModels.mjs')
const {loadAlarmArt} = await import('../../web/solo/AlarmArt.mjs')
const {ZombieAlarmView} = await import('../../www/assets/js/ZombieAlarmView.js')

// Exercise the shipped GLBs with the real loader. Only bitmap decoding requires a browser.
globalThis.self = globalThis
globalThis.createImageBitmap = async blob => ({width:128,height:128,size:blob.size})
const pack = await portableArt()
const {models} = await loadAlarmArt(Object.fromEntries(Object.entries(pack).filter(([name]) => name.endsWith('.glb'))))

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
    const view = alarmHands(camera, null, null, models.arms)
    const hands = camera.getObjectByName('alarm-hands')
    const show = (state, kick = 0) => {
        view.update(state, kick, 0)
        return hands.visible ? hands.children.filter(child => child.visible).map(child => child.name) : []
    }
    assert.deepEqual(show(null), [])
    for (const gun of ['pistol','smg','shotgun','knife']) {
        assert.deepEqual(show({hp:100,gun}), [gun])
        assert.ok(hands.getObjectByName(gun).getObjectByName('forearm').material.map)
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
    const a = alarmFigure(actor, models), b = alarmFigure(actor, models)
    const vest = b.getObjectByName('jacket').material
    const tired = new THREE.MeshBasicMaterial({color:0xff8844})
    poseFigure(a, actor, tired, 0)
    poseFigure(a, actor, tired, .08)
    assert.equal(a.getObjectByName('jacket').material, tired)
    assert.equal(b.getObjectByName('jacket').material, vest)
    assert.ok(a.userData.walk.time > 0)
    assert.notDeepEqual(a.getObjectByName('UpperLeg_L').quaternion,b.getObjectByName('UpperLeg_L').quaternion)
    poseFigure(a,actor,null,.12)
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

test('infected attacks and carrier materials are local to one skeleton', () => {
    const actor = {zombie:true,shots:0,x:0,z:0}
    const a = alarmFigure({...actor,carrier:true}, models), b = alarmFigure(actor, models)
    poseFigure(a,actor,null,0)
    poseFigure(a,{...actor,shots:1},null,.08)
    assert.ok(a.userData.attack.isRunning())
    assert.ok(!b.userData.attack.isRunning())
    assert.notEqual(a.getObjectByName('Cube').material,b.getObjectByName('Cube').material)
    releaseFigure(a)
    releaseFigure(b)
})

test('imported furniture fits its collision box in both orientations', () => {
    const field = new ZombieAlarmView(new THREE.Scene(), null, models)
    for (const kind of ['cabinet','table']) for (const orientation of ['x','z']) {
        const prop = {id:1,kind,orientation,width:125,height:170,depth:72,position:[40,0,60]}
        field.update({},[],[],[prop])
        const root = field.getRoot().getObjectByName('zombie-alarm-furniture-1')
        const visual = root.getObjectByName('furniture-appearance')
        assert.ok(visual.children[0].material.map)
        const extent = new THREE.Box3().setFromObject(visual).getSize(new THREE.Vector3())
        assert.ok(extent.distanceTo(new THREE.Vector3(125,170,72)) < 1)
    }
    field.dispose()
})
