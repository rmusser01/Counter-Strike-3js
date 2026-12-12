import * as THREE from 'three'
import {mergeGeometries} from '../threejs/utils/BufferGeometryUtils.js'
import {Utils} from './Utils.js'

// Keep surface wear and the skyline independent of the match RNG.
function noise(seed) {
    return () => ((seed = Math.imul(seed, 1664525) + 1013904223 >>> 0) / 4294967296)
}

function canvas(w, h = w) {
    const surface = document.createElement('canvas')
    surface.width = w
    surface.height = h
    return surface.getContext('2d')
}

function texture(ctx) {
    const map = new THREE.CanvasTexture(ctx.canvas)
    map.colorSpace = THREE.SRGBColorSpace
    map.wrapS = map.wrapT = THREE.RepeatWrapping
    return map
}

export function wearMap(blood = false) {
    const ctx = canvas(128)
    const rng = noise(147)
    rect(ctx, '#d3d2ce', 0, 0, 128, 128)
    for (let i = 0; i < 360; i++) {
        const x = rng()*128, y = rng()*128
        rect(ctx, i%2 ? '#52443553' : '#ffffff58', x, y, .7+rng(), 1+rng()**4*17)
        if (blood && i%5 === 0) {
            glow(ctx, x, y, 3+rng()*10, '#581512cb')
            rect(ctx, '#45161399', x, y, rng()*2, rng()*14)
        }
    }
    grain(ctx, rng, .7)
    return texture(ctx)
}

// Offline stadium faces have no UVs. Project onto the dominant plane per triangle.
export function stadiumSurface(geometry, surfaces) {
    const {position, normal} = geometry.attributes
    const uv = new THREE.BufferAttribute(new Float32Array(position.count*2), 2)
    for (let i = 0; i < position.count; i++) {
        const x = position.getX(i), y = position.getY(i), z = position.getZ(i)
        const horizontal = Math.abs(normal.getY(i)) > .7
        const alongZ = !horizontal && Math.abs(normal.getX(i)) > Math.abs(normal.getZ(i))
        uv.setXY(i, (alongZ ? z : x)/560, (horizontal ? z : y)/420)
    }
    geometry.setAttribute('uv', uv)
    return new THREE.MeshLambertMaterial({map:wallTile('concrete', false, surfaces), side:THREE.DoubleSide})
}

function rect(ctx, color, ...bounds) {
    ctx.fillStyle = color
    ctx.fillRect(...bounds)
}

function glow(ctx, x, y, radius, color) {
    const light = ctx.createRadialGradient(x, y, 0, x, y, radius)
    light.addColorStop(0, color)
    light.addColorStop(1, color.slice(0, 7) + '00')
    rect(ctx, light, x - radius, y - radius, radius * 2, radius * 2)
}

// Layer low-resolution noise at several scales. All of this is baked once at map load.
function grain(ctx, rng, opacity, stretch = 1) {
    const tile = canvas(128)
    const pixels = tile.createImageData(128, 128)
    for (let p = 0; p < pixels.data.length; p += 4) {
        pixels.data[p] = pixels.data[p+1] = pixels.data[p+2] = rng() * 256
        pixels.data[p+3] = 255
    }
    tile.putImageData(pixels, 0, 0)
    ctx.save()
    ctx.globalCompositeOperation = 'overlay'
    ctx.globalAlpha = opacity
    for (const scale of [12, 4, 1]) {
        ctx.scale(scale * stretch, scale)
        rect(ctx, ctx.createPattern(tile.canvas, 'repeat'), 0, 0, ctx.canvas.width, ctx.canvas.height)
        ctx.scale(1 / (scale * stretch), 1 / scale)
    }
    ctx.restore()
}

function nightSky() {
    const ctx = canvas(2048, 1024)
    const rng = noise(765)
    const sky = ctx.createLinearGradient(0, 0, 0, 514)
    for (const [at, color] of [[0,'#101622'], [.49,'#202635'], [.76,'#495362'], [.9,'#af7964'], [1,'#efa86a']]) sky.addColorStop(at, color)
    rect(ctx, sky, 0, 0, 2048, 1024)
    grain(ctx, rng, .21, 3.5)
    for (let i = 0; i < 1000; i++) rect(ctx, '#fff8db77', rng()*2048, rng()*355, 1, 1)
    for (const x of [402, 1390]) {
        glow(ctx, x, 366, 138, '#ffb06988')
        glow(ctx, x, 366, 50, '#ffcc87bb')
    }
    ctx.beginPath()
    ctx.arc(402, 366, 17, 0, Math.PI * 2)
    ctx.fillStyle = '#ffe4a9'
    ctx.fill()
    for (const [color, height] of [['#664d4a',106], ['#403b41',85], ['#272931',55]]) {
        for (let x = -24; x < 2048;) {
            const w = Math.floor(12 + rng()*43), y = Math.floor(499 - rng()*height)
            rect(ctx, color, x, y, w, 130)
            rect(ctx, color, x+5, y-5, w/2, 6)
            for (let j = y+6; j < 508; j += 7) {
                for (let i = x+2; i < x+w-3; i += 5) rect(ctx, rng() > .92 ? '#ffb864ac' : '#0b17222b', i, j, 3, 4)
            }
            if (rng() < .38) {
                rect(ctx, color, x+9, y-31, 2, 31)
                rect(ctx, '#ff664a', x+9, y-33, 2, 2)
                glow(ctx, x+10, y-33, 6, '#fc3b1666')
            }
            x += w
        }
    }
    rect(ctx, '#2c2b30', 0, 508, 2048, 516)
    const map = texture(ctx)
    map.mapping = THREE.EquirectangularReflectionMapping
    return map
}

export function lightAlarmScene(scene) {
    scene.background = nightSky()
    scene.fog = new THREE.Fog(0x504448, 650, 4100)
    scene.environmentIntensity = .18
    scene.traverse(object => {
        if (object.isDirectionalLight) {
            object.color.setHex(object.parent?.name === 'Mercy Infirmary' ? 0xe0faff : 0xffcd91)
            object.intensity = 2.2
        } else if (object.isHemisphereLight || object.isAmbientLight) {
            object.color.setHex(0xb5cff9)
            object.intensity = 1.72
        }
    })
}

export function setAlarmVision(scene, infected) {
    scene.fog.color.setHex(infected ? 0x43594d : 0x504448)
    scene.fog.far = infected ? 5150 : 4100
    scene.backgroundIntensity = infected ? .76 : 1
}

function wallTile(style, clinic, surfaces) {
    const ctx = canvas(256, 192)
    const rng = noise(31)
    const concrete = style === 'wall' || style === 'concrete'
    const crate = style === 'crate'
    const body = {wall:'#a69983', concrete:'#b0a491', rust:'#a65036', teal:'#647977', navy:'#485564', crate:'#a2764a'}
    rect(ctx, body[style], 0, 0, 256, 192)
    if (surfaces) {
        // Modulate the photographs with the map paint before baking trim and dirt.
        const brick = style === 'wall' || (!clinic && style === 'teal')
        const panel = clinic ? surfaces.tile : surfaces.metal
        const source = crate ? surfaces.timber : brick ? surfaces.brick : concrete ? surfaces.cement : panel
        ctx.save()
        if (source === surfaces.metal) {
            ctx.translate(256,0)
            ctx.rotate(Math.PI/2)
            ctx.scale(.75,4/3)
        }
        const rows = brick || source === surfaces.metal ? 2 : 1
        ctx.globalAlpha = .82
        for (let y=0; y<rows; y++) for (let x=0; x<rows; x++) {
            ctx.drawImage(source, x*256/rows, y*192/rows, 256/rows, 192/rows)
        }
        ctx.restore()
        ctx.globalCompositeOperation = 'multiply'
        rect(ctx, body[style] + (brick || concrete ? '55' : 'be'), 0,0,256,192)
        ctx.globalCompositeOperation = 'source-over'
        if (clinic && !crate) {
            rect(ctx, '#d8e1ca80', 0,0,256,105)
            rect(ctx, '#173d3bcc', 0,105,256,6)
            rect(ctx, '#245b5577', 0,111,256,81)
        } else if (brick || concrete) {
            rect(ctx, '#46372880', 0,126,256,66)
            rect(ctx, '#2d262696', 0,122,256,4)
        } else if (crate) {
            ctx.save()
            ctx.rotate(.64)
            ctx.drawImage(surfaces.timber, 0,-10,320,20)
            ctx.restore()
        } else {
            ctx.globalCompositeOperation = 'multiply'
            ctx.drawImage(surfaces.paint, 0,0,256,192)
            ctx.globalCompositeOperation = 'source-over'
        }
    } else if (clinic || concrete) {
        const h = clinic ? 24 : 16
        for (let y = 0; y < 192; y += h) {
            for (let x = clinic || y % 32 ? 0 : -32; x < 256; x += clinic ? 32 : 64) {
                const w = clinic ? 32 : 64
                rect(ctx, rng() < .5 ? '#00000010' : '#ffffff0f', x, y, w, h)
                rect(ctx, '#30292766', x, y, w, 1)
                rect(ctx, '#ffffff45', x, y+1, w, 1)
                rect(ctx, '#362f3066', x, y, 1, h)
            }
        }
        if (clinic && style === 'teal') rect(ctx, '#e5e2c6e0', 0, 0, 256, 105)
        rect(ctx, clinic ? '#17423ed6' : '#3e363693', 0, 110, 256, 5)
        rect(ctx, '#161a1e51', 0, 116, 256, 76)
    } else {
        for (let x = 0; x < 256; x += crate ? 32 : 16) {
            rect(ctx, '#13121b70', x, 0, crate ? 2 : 5, 192)
            rect(ctx, '#ffe5bf4a', x+5, 0, 2, 192)
            if (!crate) rect(ctx, '#12131640', x+13, 0, 3, 192)
        }
        if (crate) {
            ctx.save()
            ctx.rotate(.64)
            rect(ctx, '#57391f', 0, -10, 320, 23)
            rect(ctx, '#c69157', 0, -10, 320, 18)
            ctx.restore()
        }
    }
    for (let i = 0; i < 160; i++) {
        const x = rng()*256, y = rng() ** 4 * 180
        rect(ctx, '#3317112b', x, y, 1+rng()*3, rng()**3*62)
    }
    for (const x of [0, 246]) {
        rect(ctx, '#211e22aa', x, 0, 10, 192)
        rect(ctx, '#91836e99', x+2, 0, 6, 192)
        for (let y = 6; y < 192; y += 36) {
            rect(ctx, '#241f1f', x+3, y, 3, 3)
            rect(ctx, '#eae1cb', x+3, y, 2, 1)
        }
    }
    rect(ctx, '#201e20ce', 0, 0, 256, 7)
    rect(ctx, '#ffdca77a', 0, 2, 256, 1)
    rect(ctx, '#211e22b0', 0, 180, 256, 12)
    if (!crate && !concrete && !clinic) {
        for (let x = 14; x < 242; x += 24) {
            rect(ctx, '#151516', x, 14, 20, 23)
            rect(ctx, rng() > .74 ? '#f9b064' : '#35434d', x+1, 15, 18, 19)
            rect(ctx, '#27232a', x, 24, 20, 2)
        }
    }
    const grime = ctx.createLinearGradient(0, 0, 0, 192)
    grime.addColorStop(0, '#16192385')
    grime.addColorStop(.25, '#16192300')
    grime.addColorStop(.65, '#16192300')
    grime.addColorStop(1, '#11101cd9')
    rect(ctx, grime, 0, 0, 256, 192)
    if (surfaces && !crate) {
        glow(ctx,128,26,104,clinic ? '#b2ffff40' : '#ffc37d50')
        rect(ctx, '#1113168c', 0,172,256,9)
    }
    grain(ctx, rng, surfaces ? .08 : .23)
    return texture(ctx)
}

// Preserve the authored extents and tile long faces at a consistent world scale.
export function alarmBox([x, y, z, width, height, depth, style]) {
    const box = new THREE.BoxGeometry(width, height, depth)
    const {uv, normal} = box.attributes
    for (let i = 0; i < uv.count; i++) {
        const length = normal.getX(i) ? depth : width
        const repeats = style === 'crate' ? 1 : Math.max(1, Math.round(length / 490))
        uv.setX(i, uv.getX(i)*repeats)
    }
    return box.translate(x + width/2, y + height/2, -z - depth/2)
}

const signs = {
    'Switchyard': [
        [430, 195, 819, 280, 'WORKSHOP', '01'], [1295, 194, 819, 265, 'SIGNAL  ›', '02'],
        [3235, 200, 1229, 425, 'SIGNAL BOX', '02'], [2975, 226, 2321, 290, 'SIGNAL BOX', '02', true],
        [850, 588, 3479, 250, 'PLATFORM', '03'], [1650, 320, 3919, 480, 'SWITCHYARD', 'Y'],
    ],
    'Mercy Infirmary': [
        [443, 209, 1469, 402, 'DISPENSARY', '+'], [1245, 205, 1469, 350, 'BAY  ›', 'B'],
        [500, 188, 2859, 367, 'LABORATORY', '+'], [2760, 218, 1571, 375, 'EMERGENCY', '+', true],
        [2950, 240, 81, 465, 'AMBULANCE BAY', 'B', true], [1600, 260, 3519, 610, 'MERCY INFIRMARY', '+'],
    ],
    'Relay Station': [[596,190,2019,455,'GENERATOR','01'], [2800,175,809,355,'RADIO','02'], [900,464,3709,525,'EXIT','03']],
    'Freight Depot': [[3000,240,1249,615,'FREIGHT DEPOT','D'], [3440,230,4621,570,'LOADING BAY','B',true]],
}

function signBoard(root, [x, y, z, width, name, code, reverse]) {
    const ctx = canvas(512, 112)
    rect(ctx, '#12161a', 0, 0, 512, 112)
    rect(ctx, '#d6c3a2', 5, 5, 502, 102)
    rect(ctx, '#24292b', 7, 7, 498, 98)
    rect(ctx, code === '+' ? '#a12c24' : '#ce892e', 9, 9, 94, 94)
    ctx.fillStyle = '#fff1cd'
    ctx.textAlign = 'center'
    ctx.font = 'bold 68px Arial'
    ctx.fillText(code, 56, 79, 83)
    ctx.font = 'bold 56px Arial'
    ctx.fillText(name, 304, 76, 372)
    grain(ctx, noise(8), .23)
    const board = new THREE.Mesh(new THREE.PlaneGeometry(width, width * 112/512),
        new THREE.MeshBasicMaterial({map:texture(ctx), toneMapped:false}))
    board.name = name
    board.position.set(x, y, -z)
    if (reverse) board.rotation.y = Math.PI
    root.add(board)
}

function streetLights(root, layout, clinic) {
    const color = clinic ? '#bbebff' : '#ff933b'
    const ctx = canvas(128)
    glow(ctx, 64, 64, 64, color+'85')
    glow(ctx, 64, 64, 26, color+'9a')
    const halo = new THREE.SpriteMaterial({map:texture(ctx), blending:THREE.AdditiveBlending, depthWrite:false, transparent:true})
    const steel = new THREE.MeshBasicMaterial({color:0x202127})
    const bulb = new THREE.MeshBasicMaterial({color:clinic ? 0xe7ffff : 0xffedaa, toneMapped:false})
    const supports = [], glass = []
    for (const [x,y,z,w,h,,style] of layout.boxes) {
        if (y || h < 250 || w < 340 || style === 'wall') continue
        const zFace = -z + 6
        const mid = x+w/2
        const top = h-16
        supports.push(new THREE.BoxGeometry(89,16,15).translate(mid,top,zFace))
        glass.push(new THREE.BoxGeometry(73,9,7).translate(mid,top-3,zFace+6))
        const light = new THREE.Sprite(halo)
        light.position.set(mid, top-4, zFace+12)
        light.scale.set(228,155,1)
        root.add(light)
    }
    if (supports.length) root.add(new THREE.Mesh(mergeGeometries(supports),steel),new THREE.Mesh(mergeGeometries(glass),bulb))
    if (clinic || !Object.hasOwn(signs, layout.title)) return
    const cables = []
    const span = layout.size
    for (const [z, height] of [[.38,540],[.74,515]]) {
        for (const slack of [65,98,115]) {
            const path = new THREE.QuadraticBezierCurve3(
                new THREE.Vector3(0,height,-span*z),
                new THREE.Vector3(span*.52,height-2*slack,-span*(z+.05)),
                new THREE.Vector3(span,height,-span*(z+.12)))
            cables.push(new THREE.TubeGeometry(path,24,2.5,4))
        }
    }
    root.add(new THREE.Mesh(mergeGeometries(cables), steel))
}

function pavement(layout, clinic, boards, surfaces) {
    const size = layout.size, ctx = canvas(1536)
    const rng = noise(99)
    ctx.save()
    ctx.scale(ctx.canvas.width / size, ctx.canvas.height / size)
    rect(ctx, clinic ? '#737d80' : '#574f4a', 0, 0, size, size)
    if (surfaces) {
        const tile = clinic ? surfaces.stone : surfaces.street
        const span = clinic ? 264 : 356
        ctx.globalAlpha = clinic ? .62 : .48
        for (let y=0; y<size; y+=span) for (let x=0; x<size; x+=span) ctx.drawImage(tile,x,y,span,span)
        ctx.globalAlpha = 1
    }
    const pitch = clinic ? 132 : 356
    for (let y = 0; y < size; y += pitch) for (let x = 0; x < size; x += pitch) {
        rect(ctx, rng() < .5 ? '#ffffff0c' : '#1111160f', x, y, pitch, pitch)
        rect(ctx, '#23252b88', x, y, pitch, 3)
        rect(ctx, '#23252b66', x, y, 3, pitch)
        rect(ctx, '#ffe8c726', x, y+3, pitch, 2)
    }
    for (const {area:[x,z,w,d]} of layout.sites) {
        ctx.lineWidth = 12
        ctx.setLineDash([45, 26])
        ctx.strokeStyle = clinic ? '#c2e8e7' : '#dfae52'
        ctx.strokeRect(x, size-z-d, w, d)
    }
    if (layout.title === 'Switchyard') {
        for (let y = 0; y < size; y += 85) {
            rect(ctx, '#3f3027', 1510, y, 653, 30)
            rect(ctx, '#1f1919', 1510, y+28, 653, 6)
        }
        for (const x of [1590, 2100]) {
            rect(ctx, '#211d1c', x, 0, 24, size)
            rect(ctx, '#b49676', x+3, 0, 13, size)
        }
    }
    for (const [x,y,z,w,h,d] of layout.boxes) {
        if (y > 0) continue
        const top = size-z-d
        // Bake directional shadows and short contact shadows into the ground.
        ctx.fillStyle = '#14182a6b'
        ctx.beginPath()
        ctx.moveTo(x, top+d)
        ctx.lineTo(x-h*.42, top+d-h*.6)
        ctx.lineTo(x-h*.42, top-h*.6)
        ctx.lineTo(x+w-h*.42, top-h*.6)
        ctx.lineTo(x+w, top)
        ctx.lineTo(x+w, top+d)
        ctx.fill()
        for (const r of [12, 26, 48, 85]) rect(ctx, '#100f1b28', x-r, top-r, w+2*r, d+2*r)
    }
    for (const [x,,z,w,,,reverse] of boards) {
        glow(ctx, x, size-z+(reverse ? -1 : 1)*100, w, clinic ? '#a2ebff88' : '#ff9a437f')
    }
    ctx.restore()
    grain(ctx, rng, surfaces ? .09 : .22)
    return texture(ctx)
}

export function createAlarmLayout(layout, surfaces) {
    const root = new THREE.Group()
    root.name = layout.title
    const clinic = layout.title === 'Mercy Infirmary'
    const boards = Object.hasOwn(signs, layout.title) ? signs[layout.title] : []
    const half = layout.size/2
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(layout.size, layout.size),
        new THREE.MeshBasicMaterial({map:pavement(layout, clinic, boards, surfaces), toneMapped:false}))
    floor.rotation.x = -Math.PI/2
    floor.position.set(half, 0, -half)
    floor.layers.enable(Utils.LAYER_WORLD)
    root.add(floor)
    for (const style of new Set(layout.boxes.map(b => b[6]))) {
        const parts = layout.boxes.filter(b => b[6] === style).map(alarmBox)
        const mesh = new THREE.Mesh(mergeGeometries(parts), new THREE.MeshLambertMaterial({map:wallTile(style, clinic, surfaces)}))
        mesh.layers.enable(Utils.LAYER_WORLD)
        root.add(mesh)
    }
    for (const board of boards) signBoard(root, board)
    streetLights(root, layout, clinic)
    const sun = new THREE.DirectionalLight()
    sun.position.set(half + 500, 950, -half + 640)
    sun.target.position.set(half, 0, -half)
    root.add(sun, sun.target, new THREE.HemisphereLight(0xb5cff9, 0x81808d))
    return root
}
