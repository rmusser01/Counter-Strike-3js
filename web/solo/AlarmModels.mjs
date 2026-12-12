import * as THREE from 'three'
import {mergeGeometries} from '../../www/assets/threejs/utils/BufferGeometryUtils.js'
import {createWeaponModel} from '../../www/assets/js/WeaponModels.js'
import {ItemId} from '../../www/assets/js/Enums.js'
import {createZombieClaws} from '../../www/assets/js/ZombieAlarmCharacters.js'

// One vertex-coloured draw per moving body part. Clones share geometry and materials.
const cloth = new THREE.MeshLambertMaterial({vertexColors:true, flatShading:true})
const black = 0x24272a, strap = 0x3c4037, trim = 0xbda26a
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
        oval(color, x,y,z, w,h,d) {
            add(new THREE.SphereGeometry(1,8,6).scale(w,h,d), color, x,y,z)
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

function makeFigure(zombie, carrier) {
    const root = new THREE.Group()
    const coat = carrier ? 0x862f27 : zombie ? 0x585140 : 0x525e59
    const skin = carrier ? 0xbc7869 : zombie ? 0xa7ac89 : 0xbf906d
    const torso = buildPart()
    const lean = zombie ? -13 : 0
    torso.limb(coat,[0,83,0],[0,139,lean],23,30)
    torso.oval(coat,0,137,lean,33,15,21)
    torso.oval(black,0,85,0,26,14,19)
    torso.limb(skin,[0,138,lean],[0,162,lean*1.8],12,11)
    const face = lean*2 - 2
    torso.oval(skin,0,167,face,16,20,17)
    if (zombie) {
        torso.oval(0x683d31,0,154,face-7,12,9,11)
        torso.oval(0x270f0e,0,157,face-14,10,6,5)
        torso.oval(0x6e4336,0,164,face-16,3,4,3)
        for (let i=-3;i<=3;i++) {
            torso.box(0xb9a079,i*2.2,160,face-18,1.9,i%2 ? 3 : 2,2)
            torso.box(0xa38767,i*2.2,154,face-18,1.9,2.5,2)
        }
        for (let i=0;i<3;i++) torso.box(0x532523,4,121-i*7,lean-23,21,3,4,.48)
        if (carrier) {
            torso.oval(0x762d27,23,143,lean,22,22,25)
            for (let i=0;i<3;i++) torso.limb(0xc49b78,[20+i*7,149,lean],[26+i*9,175-i*6,lean+4],6,.7)
        }
    } else {
        torso.oval(black,0,159,face-4,15,13,16)
        torso.oval(0x343c3b,0,179,face,19,15,21)
        torso.limb(black,[0,174,face],[0,178,face],20,20)
        torso.box(0x232322,0,169,face-14,31,10,8)
        torso.box(0x5b6a6b,0,171,face-19,25,3,2)
        torso.box(strap,0,116,23,35,46,17)
        torso.box(black,0,116,32,32,19,5)
        torso.box(trim,0,128,33,24,4,2)
        torso.box(black,9,132,-66,9,11,32)
    }
    for (const side of [-1,1]) {
        const x = side*30
        const wrist = zombie ? [x+side*6,129+side*9,-79] : [side*6+8,124,-51]
        const elbow = zombie ? [x+side*7,117,-47] : [x+side*2,103,-21]
        torso.limb(coat,[x*.85,137,lean],elbow,13,10)
        torso.limb(zombie ? skin : coat,elbow,wrist,10,7)
        torso.oval(zombie ? skin : black,...wrist,8,8,10)
        if (zombie) {
            torso.oval(0x301d1e,side*6,169,face-14,6,4,3.5)
            torso.oval(skin,side*9,164,face-11,5,3,4)
            torso.box(0x775045,side*6,173,face-15,13,4,5,side*.27)
            for (let i=-1;i<=1;i++) {
                torso.limb(skin,[wrist[0]+i*4,wrist[1],-83],[wrist[0]+i*6,wrist[1]-4,-98],2.6,.8)
            }
            const eye = new THREE.Mesh(new THREE.SphereGeometry(1,8,5), new THREE.MeshBasicMaterial({color:carrier ? 0xff4823 : 0xffcf51}))
            eye.scale.set(3.4,1.45,1.6)
            eye.position.set(side*6,169,face-17)
            eye.rotation.z = side*.27
            root.add(eye)
        } else {
            torso.box(strap,side*14,128,-19,7,41,9,side*.12)
            torso.box(black,side*14,109,-22,17,20,10)
            torso.box(trim,side*14,132,-25,7,6,2)
        }
        const leg = buildPart()
        const pants = zombie ? 0x454039 : 0x3c494f
        leg.limb(pants,[0,0,0],[side*3,-43,-4],14,11)
        leg.limb(pants,[side*3,-42,-4],[side*4,-77,0],11,8)
        leg.oval(black,side*3,-43,-10,10,12,7)
        leg.box(black,side*4,-78,-5,19,16,30)
        leg.box(strap,side*10,-23,0,12,16,20)
        const part = leg.mesh('leg'+side)
        part.position.set(side*12,86,0)
        root.add(part)
    }
    root.add(torso.mesh('torso'))
    if (!zombie) {
        const jacket = new THREE.Mesh(new THREE.CylinderGeometry(30,24,52,10), new THREE.MeshLambertMaterial({color:0x576961}))
        jacket.scale.z = .76
        jacket.position.y = 117
        jacket.name = 'jacket'
        root.add(jacket)
    }
    const shadow = new THREE.Mesh(new THREE.CircleGeometry(38,16), new THREE.MeshBasicMaterial({
        color:0x100e15, transparent:true, opacity:.52, depthWrite:false,
    }))
    shadow.rotation.x = -Math.PI/2
    shadow.position.y = 1
    root.add(shadow)
    return root
}

const figures = new Map()
export function alarmFigure({zombie, carrier}) {
    const role = carrier ? 'carrier' : zombie ? 'zombie' : 'survivor'
    if (!figures.has(role)) figures.set(role, makeFigure(zombie, carrier))
    const figure = figures.get(role).clone()
    figure.userData.carrier = !!carrier
    figure.userData.stride = 0
    return figure
}

export function poseFigure(model, actor, fatigue) {
    const travel = Math.hypot(model.position.x-actor.x, model.position.z+actor.z)
    const moving = travel > .5 && travel < 100 && !actor.air
    if (moving) model.userData.stride += travel/25
    const angle = moving ? .48*Math.sin(model.userData.stride) : 0
    model.getObjectByName('leg-1').rotation.x = angle
    model.getObjectByName('leg1').rotation.x = -angle
    if (!actor.zombie) {
        const jacket = model.getObjectByName('jacket')
        model.userData.vest ??= jacket.material
        jacket.material = fatigue ?? model.userData.vest
    }
}

function gloves(long, knife) {
    const part = buildPart()
    for (const side of [1,-1]) {
        const hand = side === 1 ? [0,-2,1] : long ? [-2,-1,-22] : [-4,-3,0]
        if (knife && side < 0) continue
        const wrist = [hand[0]+side*3, hand[1]-3, hand[2]+6]
        const cuff = [wrist[0]+side*2,wrist[1]-2,wrist[2]+5]
        part.limb(0x4a5043,[side*24,-16,30],cuff,9,6)
        part.limb(black,cuff,wrist,6,5)
        part.limb(0x414046,wrist,hand,5,4)
        part.oval(0x292930,...hand,4.4,4.2,5)
        part.oval(0x514b41,hand[0]+side*3,hand[1]+1,hand[2]-1,2,2,4)
        for(let i=0;i<3;i++) part.oval(0x403c38,hand[0],hand[1]+1-i*2,hand[2]-4,3.8,1.2,2.2)
    }
    return part.mesh('gloves')
}

function heldModel(kind) {
    const group = new THREE.Group()
    const pistol = kind === 'pistol', knife = kind === 'knife'
    group.add(gloves(!pistol && !knife, knife))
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

export function alarmHands(camera, fabric, skin) {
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
                    const mesh = me.zombie ? claws.group : heldModel(kind)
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
