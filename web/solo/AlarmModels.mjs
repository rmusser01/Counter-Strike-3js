import * as THREE from 'three'
import {clone as cloneSkeleton} from 'three/addons/utils/SkeletonUtils.js'
import {mergeGeometries} from '../../www/assets/threejs/utils/BufferGeometryUtils.js'
import {createWeaponModel} from '../../www/assets/js/WeaponModels.js'
import {ItemId} from '../../www/assets/js/Enums.js'
import {createZombieClaws} from '../../www/assets/js/ZombieAlarmCharacters.js'

// Merge the small costume details attached to each bone into one draw.
const cloth = new THREE.MeshLambertMaterial({vertexColors:true, flatShading:true})
const black = 0x24272a
function buildPart() {
    const parts = []
    function add(geometry, color, x,y,z) {
        const rgb = new THREE.Color(color)
        const colors = new Float32Array(geometry.attributes.position.count * 3)
        for (let i = 0; i < colors.length; i += 3) rgb.toArray(colors, i)
        geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3))
        parts.push(geometry.translate(x,y,z))
    }
    return {
        box(color, x,y,z, w,h,d, angle = 0) {
            add(new THREE.BoxGeometry(w,h,d).rotateZ(angle), color, x,y,z)
        },
        limb(color, start, end, r1, r2) {
            const center = new THREE.Vector3(...start)
            const axis = new THREE.Vector3(...end).sub(center)
            center.addScaledVector(axis, .5)
            const length = axis.length()
            const turn = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,1,0), axis.normalize())
            add(new THREE.CylinderGeometry(r2,r1,length,8).applyQuaternion(turn),color,...center)
        },
        mesh(name) {
            const mesh = new THREE.Mesh(mergeGeometries(parts), cloth)
            mesh.name = name
            return mesh
        },
    }
}

// Each actor owns a skeleton and mixer. Clones share mesh buffers and textures.
const shadow = new THREE.Mesh(new THREE.CircleGeometry(38,16), new THREE.MeshBasicMaterial({
    color:0x100e15, transparent:true, opacity:.52, depthWrite:false,
}))
shadow.rotation.x = -Math.PI/2
shadow.position.y = 1
function costume() {
    const mask = buildPart(), pack = buildPart(), growth = buildPart(), sidearm = buildPart()
    mask.limb(0x2d3333,[0,.005,0],[0,.095,0],.094,.11)
    mask.box(black,0,.119,.094,.19,.058,.078)
    mask.box(0x5f716d,0,.132,.135,.17,.009,.004)
    mask.limb(0x3f473b,[0,.163,0],[0,.204,0],.127,.119)
    pack.box(0x363c30,0,.026,-.112,.284,.334,.139)
    pack.box(black,0,.006,-.194,.243,.142,.042)
    for (const side of [-1,1]) {
        pack.box(0x353931,side*.128,.048,.112,.047,.236,.044)
        pack.box(0x272b26,side*.089,-.022,.142,.145,.107,.069)
        pack.box(0xb8a779,side*.128,.125,.136,.043,.017,.004)
    }
    sidearm.box(black,0,.108,.055,.056,.22,.061)
    sidearm.box(0x333732,0,.043,0,.046,.055,.116)
    growth.limb(0x6e2722,[.16,.14,0],[.29,.23,0],.15,.117)
    for (let i=0;i<3;i++) growth.limb(0xb58962,[.17+i*.062,.22,0],[.185+i*.086,.44-i*.046,.023],.056,.005)
    return {mask:mask.mesh('mask'),pack:pack.mesh('pack'),growth:growth.mesh('mantle'),sidearm:sidearm.mesh('sidearm')}
}
const kit = costume()

export function alarmFigure({zombie, carrier}, models) {
    const asset = zombie ? models.zombie : models.figure
    const body = cloneSkeleton(asset.scene)
    body.scale.setScalar(zombie ? 112 : 105)
    body.rotation.y = Math.PI
    const root = new THREE.Group()
    root.add(body, shadow.clone())
    const jacket = body.getObjectByName('jacket')
    if (!zombie) {
        body.getObjectByName('Head').add(kit.mask.clone())
        body.getObjectByName('Chest').add(kit.pack.clone())
        body.getObjectByName('Hand_R').add(kit.sidearm.clone())
    } else if (carrier) {
        body.getObjectByName('Chest').add(kit.growth.clone())
        body.traverse(mesh => {
            if (!mesh.isSkinnedMesh) return
            mesh.material = mesh.material.clone()
            mesh.material.color.setHex(0xff7965)
        })
    }
    const mixer = new THREE.AnimationMixer(body)
    const action = name => mixer.clipAction(THREE.AnimationClip.findByName(asset.animations, name))
    const walk = action(zombie ? 'Zombie_Walk' : 'run_sidearm').play()
    const idle = zombie ? null : action('aim').play()
    const attack = zombie ? action('Zombie_Attack').setLoop(THREE.LoopOnce, 1) : null
    root.userData = {carrier:!!carrier, mixer, walk, idle, attack, jacket, vest:jacket?.material}
    return root
}

export function poseFigure(model, actor, fatigue, elapsed) {
    const state = model.userData
    const {mixer, walk, idle, attack, jacket} = state
    const dt = THREE.MathUtils.clamp(elapsed - (state.last ?? elapsed), 0, .1)
    state.last = elapsed
    const travel = Math.hypot(model.position.x-actor.x, model.position.z+actor.z)
    const moving = travel > .5 && travel < 100 && !actor.air
    if (attack && actor.shots > state.shots) attack.reset().play()
    state.shots = actor.shots
    if (idle) {
        jacket.material = fatigue ?? state.vest
        walk.weight = THREE.MathUtils.damp(walk.weight, moving ? 1 : 0, 18, dt)
        idle.weight = 1 - walk.weight
    } else {
        // Keep the base animation active so the last attack frame cannot expose the bind pose.
        walk.weight = 1
        attack.weight = attack.isRunning() ? 1 : 0
        if (attack.isRunning() && attack.time + dt < attack.getClip().duration) walk.weight = 0
    }
    walk.timeScale = moving ? 1 : 0
    mixer.update(dt)
}

export function releaseFigure(model) {
    model.userData.mixer.stopAllAction()
    model.traverse(mesh => {
        if (!mesh.isSkinnedMesh) return
        mesh.skeleton.dispose()
        if (model.userData.carrier) mesh.material.dispose()
    })
}

function gloves(arms, long) {
    const pair = new THREE.Group()
    for (const side of [1,-1]) {
        if (!long && side < 0) continue
        const arm = arms.scene.clone()
        arm.scale.x = side
        arm.position.set(side * 3.8, side < 0 ? -4 : -5, side < 0 ? -15 : 5)
        if (side < 0) arm.rotation.z = 1.1
        pair.add(arm)
    }
    return pair
}

function heldModel(kind, arms) {
    const group = new THREE.Group()
    const pistol = kind === 'pistol', knife = kind === 'knife'
    group.add(gloves(arms, !pistol && !knife))
    if (knife) {
        const blade = buildPart()
        blade.box(black,0,1,0,2,10,3)
        blade.box(0x676562,0,5,0,3,1,7)
        blade.limb(0xb7b8af,[0,5,0],[0,19,-6],2.3,.1)
        group.add(blade.mesh('blade'))
    } else {
        const id = pistol ? ItemId.PistolUsp : kind === 'smg' ? ItemId.CompactSmg : ItemId.PumpShotgun
        const model = createWeaponModel({id,family:pistol ? 'pistol' : kind, tuning:{}}, {})
        const weapon = model.getObjectByName('weapon')
        weapon.material = cloth
        weapon.position.set(0,0,0)
        weapon.scale.setScalar(pistol ? 12 : 14)
        group.add(weapon)
    }
    return group
}

export function alarmHands(camera, fabric, skin, arms) {
    cloth.map = fabric ?? null
    const claws = createZombieClaws(skin)
    const hands = new THREE.Group()
    hands.name = 'alarm-hands'
    hands.visible = false
    const gear = new Map()
    camera.add(hands)
    let current
    return {
        update(me, kick, bob) {
            hands.visible = !!me?.hp
            if (!hands.visible) return
            const kind = me.zombie ? 'claws' : me.gun
            if (current !== kind) {
                if (current) gear.get(current).visible = false
                if (!gear.has(kind)) {
                    const mesh = me.zombie ? claws.group : heldModel(kind, arms)
                    if (!me.zombie) mesh.name = kind
                    gear.set(kind, mesh)
                    hands.add(mesh)
                }
                gear.get(kind).visible = true
                current = kind
            }
            if (me.zombie) {
                claws.setCarrier(me.carrier)
                const strike = Math.sin(Math.PI*kick)
                hands.position.set(10+strike*6,-17+bob+strike*9,-7-strike*16)
                hands.rotation.set(0,.09*strike,.15*strike)
            } else {
                const reload = me.reloadAt ? 1 : 0
                const long = kind === 'shotgun' || kind === 'smg'
                hands.position.set(long ? 19 : 18,(long ? -16 : -19)+bob-reload*6,(long ? -29 : -39)+kick*5)
                hands.rotation.set(.14*kick-.2*reload,.15,-.08+.47*reload)
            }
        },
        dispose() {claws.dispose(); hands.removeFromParent()},
    }
}
