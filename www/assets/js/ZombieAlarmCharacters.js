import * as THREE from 'three'
import {fatigueColors} from './ZombieAlarmFatigue.js'

export class ZombieAlarmCharacters {
    #box = new THREE.BoxGeometry()
    #plate = new THREE.IcosahedronGeometry(1, 0)
    #skin = new THREE.MeshStandardMaterial({color: 0x87917c, roughness: 0.86})
    #carrierSkin = new THREE.MeshStandardMaterial({color: 0xab786e, roughness: 0.92})
    #coveralls = new THREE.MeshStandardMaterial({color: 0x353e36, roughness: 0.94})
    #carrierCloth = new THREE.MeshStandardMaterial({color: 0x552e2a, roughness: 0.91})
    #carrierGrowth = new THREE.MeshStandardMaterial({color: 0x794440, roughness: 0.75})
    #eye = new THREE.MeshBasicMaterial({color: 0xff6b32, toneMapped: false})
    #vest = new THREE.MeshStandardMaterial({color: 0x456462, roughness: 0.84})
    #tired = new THREE.MeshBasicMaterial({color: fatigueColors.tired})
    #exhausted = new THREE.MeshBasicMaterial({color: fatigueColors.exhausted})
    #reflector = new THREE.MeshBasicMaterial({color: 0x9bd8c0, toneMapped: false})
    #originalMaterials = new WeakMap()

    outfit(player, role, fatigue = null) {
        if (player.userData.zombieAlarmRole === role && player.userData.fatigue === fatigue) return
        const {userData} = player
        const survivor = role === 'Survivor'
        const carrier = role === 'Carrier'
        const head = player.getObjectByName('Wolf3D_Head')
        const body = player.getObjectByName('Wolf3D_Body')
        const top = player.getObjectByName('Wolf3D_Outfit_Top')
        const leftEye = player.getObjectByName('EyeLeft')
        const rightEye = player.getObjectByName('EyeRight')
        if (!this.#originalMaterials.has(player)) {
            this.#originalMaterials.set(player, [head.material, body.material, leftEye.material, rightEye.material])
            this.#createWear(player)
        }
        userData.zombieAlarmRole = role
        userData.fatigue = fatigue

        const [headMaterial, bodyMaterial, leftEyeMaterial, rightEyeMaterial] = this.#originalMaterials.get(player)
        const skin = carrier ? this.#carrierSkin : this.#skin
        head.material = survivor ? headMaterial : skin
        body.material = survivor ? bodyMaterial : skin
        const vest = fatigue === 'exhausted' ? this.#exhausted : fatigue === 'tired' ? this.#tired : this.#vest
        top.material = survivor ? vest : carrier ? this.#carrierCloth : this.#coveralls
        leftEye.material = survivor ? leftEyeMaterial : this.#eye
        rightEye.material = survivor ? rightEyeMaterial : this.#eye
        player.getObjectByName('Wolf3D_Headwear').visible = survivor
        player.getObjectByName('Wolf3D_Glasses').visible = survivor
        player.getObjectByName('alarm-vest').visible = survivor
        player.getObjectByName('alarm-mantle').visible = carrier
    }

    #createWear(player) {
        const vest = new THREE.Group()
        vest.name = 'alarm-vest'
        const mantle = new THREE.Group()
        mantle.name = 'alarm-mantle'
        const torso = player.getObjectByName('Spine2')
        torso.add(vest, mantle)
        for (const side of [-1, 1]) {
            this.#piece(vest, this.#box, this.#reflector, [0.055, 0.14, 0.022], [side * 0.117, 0.073, 0.123]).rotation.z = -side * 0.2
            this.#piece(vest, this.#box, this.#reflector, [0.048, 0.13, 0.023], [side * 0.1, 0.077, -0.117]).rotation.z = side * 0.2
        }
        const shoulder = this.#piece(mantle, this.#plate, this.#carrierGrowth, [0.17, 0.137, 0.16], [0.19, 0.134, -0.023])
        shoulder.rotation.z = -0.44
        this.#piece(mantle, this.#plate, this.#carrierCloth, [0.122, 0.097, 0.162], [-0.18, 0.09, -0.034])
        for (const [x, y, z] of [[0.14, 0.237, -0.046], [0.098, 0.2, -0.137], [0.01, 0.174, -0.162]]) {
            this.#piece(mantle, this.#plate, this.#carrierSkin, [0.041, 0.075, 0.043], [x, y, z]).rotation.z = -0.48
        }
    }

    #piece(group, geometry, material, scale, position) {
        const mesh = new THREE.Mesh(geometry, material)
        mesh.scale.set(...scale)
        mesh.position.set(...position)
        group.add(mesh)
        return mesh
    }

    dispose() {
        for (const resource of [
            this.#box, this.#plate, this.#skin, this.#carrierSkin, this.#coveralls, this.#carrierCloth,
            this.#carrierGrowth, this.#eye, this.#vest, this.#tired, this.#exhausted, this.#reflector,
        ]) resource.dispose()
    }
}

export function createZombieClaws(map = null) {
    const group = new THREE.Group()
    group.name = 'zombie-alarm-claws'
    const flesh = new THREE.MeshStandardMaterial({map, color: 0xa9b899, roughness: 0.89})
    const sleeve = new THREE.MeshStandardMaterial({color: 0x3f493c, roughness: 0.94})
    const nail = new THREE.MeshStandardMaterial({color: 0xe6d4ad, roughness: 0.65})
    const cylinder = new THREE.CylinderGeometry(0.6, 1, 1, 6)
    const knuckles = new THREE.IcosahedronGeometry(1, 1)
    const cone = new THREE.ConeGeometry(1, 1, 5)
    const up = new THREE.Vector3(0, 1, 0)
    const segment = (geometry, material, start, end, width) => {
        const origin = new THREE.Vector3(...start)
        const offset = new THREE.Vector3(...end).sub(origin)
        const mesh = new THREE.Mesh(geometry, material)
        mesh.position.copy(origin).addScaledVector(offset, 0.5)
        mesh.scale.set(width, offset.length(), width)
        mesh.quaternion.setFromUnitVectors(up, offset.normalize())
        group.add(mesh)
    }

    for (const side of [-1, 1]) {
        const wrist = [side * 35 - 10, -10, side < 0 ? -43 : -51]
        const palm = [wrist[0] - side * 5, wrist[1] + 3, wrist[2] - 9]
        const sleeveEnd = [wrist[0] + side * 10, wrist[1] - 7, wrist[2] + 22]
        segment(cylinder, sleeve, [side * 48 - 10, -32, 35], sleeveEnd, 9.2)
        segment(cylinder, flesh, sleeveEnd, palm, 6)
        segment(cylinder, sleeve, sleeveEnd, [wrist[0]+side*6,-14,wrist[2]+9], 7.6)
        segment(cylinder, sleeve, [wrist[0]+side*4,-13,wrist[2]+7], [wrist[0]+side*3,-12,wrist[2]+3], 5.9)
        const hand = new THREE.Mesh(knuckles, flesh)
        hand.position.set(...palm)
        hand.scale.set(7.3, 3.2, 7.6)
        hand.rotation.z = side * 0.23
        group.add(hand)

        for (let finger = 0; finger < 4; finger++) {
            const x = palm[0] + side * (finger - 1.5) * 3.55
            const length = [12, 15, 13, 9][finger]
            const joint = [x + side * (finger-2)*1.6, palm[1] + length*.68, palm[2] - length*.64]
            const tip = [joint[0] - side * 4, joint[1] + 2, joint[2] - 5]
            segment(cylinder, flesh, [x, palm[1], palm[2] - 3], joint, 2.05)
            segment(cylinder, flesh, joint, tip, 1.55)
            segment(cone, nail, tip, [tip[0]-side*5, tip[1] - 5, tip[2] - 3], 1.6)
        }
        segment(cylinder, flesh, palm, [palm[0] - side * 10, palm[1] + 1, palm[2] - 3], 2.6)
    }
    return {
        group,
        setCarrier(carrier) {
            flesh.color.setHex(carrier ? 0xcb9482 : 0xa9b899)
            sleeve.color.setHex(carrier ? 0x552e2a : 0x3f493c)
        },
        dispose() {
            group.removeFromParent()
            map?.dispose()
            for (const resource of [cylinder, knuckles, cone, flesh, sleeve, nail]) resource.dispose()
        },
    }
}
