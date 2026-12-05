import * as THREE from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {clone as cloneSkeleton} from 'three/addons/utils/SkeletonUtils.js'
import {ItemId} from './Enums.js'
import {Utils} from './Utils.js'

const COMPACT_SMG = {
    muzzle: [2.46, 0.45],
    build(box, tube) {
        box(-1.00, 0.27, 0, 1.01, 0.14, 0.23, 0x666f73) // stock
        box(-1.48, 0.13, 0, 0.20, 0.48, 0.30, 0x262c32)
        box(0.24, 0.28, 0, 1.92, 0.55, 0.43, 0x556570) // receiver
        box(0.93, 0.56, 0, 1.33, 0.10, 0.25, 0x899498)
        box(1.20, 0.25, 0, 0.82, 0.39, 0.51, 0x3d7775) // shroud
        box(0, -0.31, 0, 0.32, 0.66, 0.28, 0x2e3a42, -0.24) // grip
        box(0.52, -0.32, 0, 0.29, 0.79, 0.24, 0x242a30, 0.15) // magazine
        box(0.57, -0.69, 0, 0.38, 0.14, 0.27, 0x3d7775)
        box(-0.40, 0.62, 0, 0.17, 0.18, 0.21, 0x303941)
        box(1.32, 0.53, 0, 0.15, 0.20, 0.19, 0x303941)
        tube(1.94, 0.44, 0, 0.11, 0.88, 0x4b5358) // barrel
        tube(2.38, 0.44, 0, 0.15, 0.16, 0x252a2f)
    },
}

const PUMP_SHOTGUN = {
    muzzle: [4.18, 0.50],
    build(box, tube) {
        box(-1.15, 0.06, 0, 1.44, 0.37, 0.34, 0x895e43, 0.14) // stock
        box(-1.85, -0.03, 0, 0.14, 0.55, 0.37, 0x323033)
        box(0.18, 0.26, 0, 1.28, 0.51, 0.42, 0x556166) // receiver
        box(0.20, 0.29, 0.21, 0.75, 0.14, 0.025, 0x272d33)
        box(-0.20, -0.31, 0, 0.35, 0.52, 0.27, 0x895e43, -0.42)
        box(1.60, 0.13, 0, 1.30, 0.42, 0.47, 0xa5734b) // foregrip
        for (const x of [1.16, 1.42, 1.68, 1.94]) {
            box(x, 0.13, 0, 0.08, 0.46, 0.51, 0x784b36)
        }
        tube(2.34, 0.49, 0, 0.131, 3.62, 0x3a454d) // barrel
        tube(2.65, 0.19, 0, 0.110, 2.10, 0x606c72)
        tube(4.08, 0.49, 0, 0.150, 0.18, 0x2e353c)
        box(3.90, 0.64, 0, 0.09, 0.13, 0.09, 0xc07d46)
    },
}

const EXISTING_SHAPES = {
    [ItemId.CompactSmg]: COMPACT_SMG,
    [ItemId.PumpShotgun]: PUMP_SHOTGUN,
}

const LONG_GUNS = {
    smg: {muzzle: 2.30, width: 0.48, stock: 1.30, guard: 0.85},
    shotgun: {muzzle: 3.88, width: 0.43, stock: 1.85, guard: 1.08},
    machinegun: {muzzle: 3.75, width: 0.64, stock: 1.72, guard: 1.24},
    rifle: {muzzle: 3.25, width: 0.46, stock: 1.55, guard: 1.20},
    sniper: {muzzle: 4.45, width: 0.49, stock: 1.82, guard: 1.46},
}

const GRIP = 0x273139
const STEEL = 0x4e5b64
const TRIM = 0x82949e
const SCALE = 15
const material = new THREE.MeshStandardMaterial({vertexColors: true, roughness: 0.72, metalness: 0.12})

function sidearmShape({family, model, tint}) {
    const stun = family === 'stun'
    const revolver = model === 'revolver'
    const slideEnd = stun ? 0.93 : ({short: 1.06, long: 1.73, revolver: 1.68}[model] ?? 1.37)
    const muzzle = slideEnd + (model === 'suppressed' ? 0.87 : 0.10)
    const finish = tint ?? (stun ? 0xd4ad4d : STEEL)

    return {
        muzzle: [muzzle, 0.49],
        build(box, tube) {
            const sidearms = model === 'dual' ? [0, -0.67] : [0]
            for (const z of sidearms) {
                box(-0.05, -0.15, z, 0.34, 0.64, 0.29, GRIP, -0.23)
                box(-0.10, -0.46, z, 0.37, 0.09, 0.32, finish)
                box(0.26, -0.05, z, 0.39, 0.07, 0.20, STEEL)
                box(0.44, 0.05, z, 0.07, 0.24, 0.20, STEEL, -0.22)
                box((slideEnd - 0.24) / 2, 0.23, z, slideEnd + 0.24, 0.25, 0.37, GRIP)

                if (revolver) {
                    box(0.14, 0.49, z, 0.79, 0.32, 0.29, finish)
                    tube(0.42, 0.43, z, 0.25, 0.44, finish, true)
                    tube(0.42, 0.43, z + 0.21, 0.15, 0.08, STEEL, true)
                    box(1.07, 0.49, z, 1.11, 0.29, 0.27, finish)
                } else {
                    box((slideEnd - 0.28) / 2, 0.49, z, slideEnd + 0.28, stun ? 0.38 : 0.30, stun ? 0.46 : 0.39, finish)
                    box(0.34, 0.63, z, 0.64, 0.08, 0.31, stun ? GRIP : TRIM)
                    for (const x of [0, 0.13, 0.26]) {
                        box(x, 0.45, z + 0.20, 0.043, 0.18, 0.035, GRIP, -0.21)
                    }
                }

                if (stun) {
                    for (const offset of [-0.13, 0.13]) {
                        box(slideEnd, 0.49, z + offset, 0.20, 0.16, 0.16, GRIP)
                    }
                    box(-0.10, 0.68, z, 0.14, 0.045, 0.16, 0x83d39b)
                } else {
                    const tipLength = muzzle - slideEnd + 0.09
                    tube(muzzle - tipLength / 2, 0.49, z, model === 'suppressed' ? 0.17 : 0.10, tipLength, GRIP)
                    box(-0.16, 0.68, z, 0.15, 0.11, 0.23, GRIP)
                    box(slideEnd - 0.18, 0.67, z, 0.11, 0.10, 0.12, STEEL)
                }
            }
        },
    }
}

function longGunShape({family, model, tint, tuning}) {
    const profile = LONG_GUNS[family]
    const smg = family === 'smg'
    const shotgun = family === 'shotgun'
    const machinegun = family === 'machinegun'
    const sniper = family === 'sniper'
    const bullpup = model === 'bullpup'
    const compact = model === 'short'
    const suppressed = model === 'suppressed'
    const finish = tint ?? STEEL
    const muzzle = profile.muzzle + ({short: shotgun ? -1.06 : -0.35, long: 0.30, suppressed: 0.62, bullpup: -0.24}[model] ?? 0)
    const stock = compact && shotgun ? 0.73 : profile.stock
    const guard = profile.guard
    const width = profile.width

    return {
        muzzle: [muzzle, 0.49],
        build(box, tube) {
            box(-stock / 2, 0.27, 0, stock, 0.21, width * 0.80, finish, 0.06)
            box(-stock + 0.09, 0.13, 0, 0.18, 0.50, width, GRIP)
            if (bullpup || sniper || shotgun || machinegun) {
                box(-stock / 2, 0.06, 0, stock * 0.88, 0.32, width * 0.82, finish, 0.12)
            }
            box(0.35, 0.27, 0, 1.70, machinegun ? 0.64 : 0.51, width, finish)
            box(0.23, 0.56, 0, 1.56, 0.11, width * 0.85, STEEL)
            box(0.38, 0.33, width / 2, 0.83, 0.13, 0.03, TRIM)
            box(-0.08, -0.27, 0, 0.33, 0.64, 0.29, GRIP, -0.28)
            box(0.22, -0.22, 0, 0.40, 0.07, 0.20, STEEL)
            box(0.42, -0.12, 0, 0.08, 0.27, 0.20, STEEL)
            box(0.98 + guard / 2, 0.28, 0, guard, shotgun ? 0.34 : 0.41, width + 0.05, GRIP)
            for (const x of [1.17, 1.37, 1.57]) {
                box(x, 0.26, 0, 0.08, 0.21, width + 0.08, finish)
            }

            if (model === 'drum') {
                box(0.62, -0.08, 0, 0.36, 0.20, 0.26, GRIP)
                tube(0.62, -0.39, 0, 0.35, width + 0.16, GRIP, true)
                tube(0.62, -0.39, width / 2 + 0.07, 0.22, 0.06, finish, true)
            } else if (machinegun || model === 'box') {
                box(0.63, -0.30, 0, machinegun ? 0.88 : 0.41, 0.67, machinegun ? 0.76 : 0.35, GRIP, 0.12)
                box(0.63, -0.40, (machinegun ? 0.76 : 0.35) / 2, 0.32, 0.18, 0.05, finish, 0.12)
            } else if (smg && bullpup) {
                box(0.31, 0.65, 0, 1.78, 0.12, width, finish)
                box(0.68, -0.14, 0, 0.65, 0.39, 0.27, STEEL, -0.35)
            } else if (!shotgun) {
                box(bullpup ? -0.65 : 0.69, sniper ? -0.19 : -0.29, 0, sniper ? 0.40 : 0.34, sniper ? 0.45 : 0.67, 0.33, GRIP, 0.19)
            }

            if (shotgun) {
                const tubeLength = muzzle - 0.96
                tube(0.77 + tubeLength / 2, 0.18, 0, 0.09, tubeLength, STEEL)
            }
            const barrel = muzzle - 0.75
            tube(0.75 + barrel / 2, 0.49, 0, shotgun ? 0.13 : 0.10, barrel, STEEL)
            const tipLength = suppressed ? 0.75 : machinegun ? 0.26 : 0.17
            tube(muzzle - tipLength / 2, 0.49, 0, suppressed ? 0.17 : 0.14, tipLength, GRIP)

            if (sniper || tuning.zoom > 0) {
                const optic = sniper ? 0.72 : 0.44
                const length = sniper ? 1.36 : 0.72
                box(optic, 0.68, 0, length * 0.64, 0.22, 0.26, GRIP)
                tube(optic, 0.84, 0, 0.14, length, STEEL)
                tube(optic + length / 2 - 0.08, 0.84, 0, sniper ? 0.22 : 0.16, 0.16, GRIP)
                tube(optic - length / 2, 0.84, 0, 0.16, 0.13, GRIP)
                tube(optic - length / 2 - 0.07, 0.84, 0, 0.12, 0.025, 0x518991)
            } else {
                box(-0.22, 0.66, 0, 0.16, 0.17, 0.24, GRIP)
                box(0.87 + guard, 0.56, 0, 0.12, 0.16, 0.16, STEEL)
            }
        },
    }
}

function weaponGeometry(build) {
    const parts = []
    const add = (part, x, y, z, tint) => {
        part.translate(x, y, z)
        const color = new THREE.Color(tint)
        const colors = new Float32Array(part.attributes.position.count * 3)
        for (let offset = 0; offset < colors.length; offset += 3) color.toArray(colors, offset)
        part.setAttribute('color', new THREE.BufferAttribute(colors, 3))
        parts.push(part)
    }
    build(
        (x, y, z, width, height, depth, tint, tilt = 0) => add(new THREE.BoxGeometry(width, height, depth).rotateZ(tilt), x, y, z, tint),
        (x, y, z, radius, length, tint, across = false) => {
            const cylinder = new THREE.CylinderGeometry(radius, radius, length, 8)
            if (across) cylinder.rotateX(Math.PI / 2)
            else cylinder.rotateZ(Math.PI / 2)
            add(cylinder, x, y, z, tint)
        },
    )
    const geometry = mergeGeometries(parts)
    for (const part of parts) part.dispose()
    return geometry
}

export function createWeaponModel(weapon, arms) {
    const sidearm = weapon.family === 'pistol' || weapon.family === 'stun'
    const shape = EXISTING_SHAPES[weapon.id] ?? (weapon.tuning && (sidearm ? sidearmShape(weapon) : longGunShape(weapon)))
    if (!shape) return undefined

    const {build, muzzle} = shape
    const geometry = weaponGeometry(build)
    const mesh = (name, sparkName) => {
        const body = new THREE.Mesh(geometry, material)
        body.name = name
        body.scale.setScalar(SCALE)
        const spark = new THREE.Object3D()
        spark.name = sparkName
        spark.position.set(muzzle[0], muzzle[1], 0)
        spark.scale.setScalar(1 / SCALE)
        body.add(spark)
        return body
    }

    const item = mesh('item', 'spark')
    item.position.set(-0.8, 0.18, 1.1)
    item.rotation.x = -Math.PI / 2
    item.castShadow = true
    item.layers.enable(Utils.LAYER_ITEMS)

    const pov = new THREE.Group()
    pov.name = 'pov'
    pov.visible = false
    const viewBody = mesh('weapon', 'pov-spark')
    const viewArms = sidearm ? arms.sidearm : arms.longGun
    if (sidearm) viewBody.position.set(3.13, 0, -36.09)
    else viewBody.position.set(5.92, 0.18, -8.87)
    viewBody.rotation.y = Math.PI * (sidearm ? 0.512 : 0.518)
    if (viewArms) pov.add(cloneSkeleton(viewArms))
    pov.add(viewBody)

    return new THREE.Group().add(item, pov)
}
