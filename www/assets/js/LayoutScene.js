import * as THREE from 'three'
import {Utils} from './Utils.js'
import {BOX_COLORS} from './MapLayoutFormat.js'
import {createAlarmLayout, stadiumSurface} from './AlarmEnvironment.js'

function mapCanvas(size, resolution, background) {
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = resolution
    const context = canvas.getContext('2d')
    context.scale(resolution / size, resolution / size)
    context.fillStyle = background
    context.fillRect(0, 0, size, size)
    return {canvas, context}
}

function paintSites(context, layout, radar) {
    context.textAlign = 'center'
    context.textBaseline = 'middle'
    context.font = `bold ${radar ? 260 : 460}px system-ui`
    for (const {name, area: [x, z, width, depth]} of layout.sites) {
        const top = layout.size - z - depth
        context.fillStyle = radar ? '#63492c' : '#3e3f34'
        context.fillRect(x, top, width, depth)
        context.lineWidth = radar ? 22 : 15
        context.strokeStyle = '#d6a94f'
        context.strokeRect(x, top, width, depth)
        context.fillStyle = '#f4cb75'
        context.fillText(name, x + width / 2, top + depth / 2)
    }
}

export function createLayoutRadar(layout, alarm = false) {
    const {canvas, context} = mapCanvas(layout.size, 512, alarm ? '#1e301b' : '#232e33')
    if (layout.polygons) {
        const boundary = new Set(layout.boundaryPolygons)
        for (const [index, face] of layout.polygons.entries()) {
            if (boundary.has(index)) continue
            context.beginPath()
            face.forEach(([x,,z], i) => {
                if (!i) context.moveTo(x, layout.size - z)
                else context.lineTo(x, layout.size - z)
            })
            context.closePath()
            context.fillStyle = alarm ? '#5d8050' : '#596268'
            context.fill()
            context.strokeStyle = '#31383b'
            context.lineWidth = 13
            context.stroke()
        }
    }
    paintSites(context, layout, true)
    for (const [x, , z, width, , depth, style] of layout.boxes) {
        context.fillStyle = alarm ? '#6b995e' : '#' + BOX_COLORS[style].toString(16).padStart(6, '0')
        context.fillRect(x, layout.size - z - depth, width, depth)
    }
    return canvas
}

function createFloorTexture(layout) {
    const {canvas, context} = mapCanvas(layout.size, 1024, '#485052')
    // Aggregate and seams provide scale without adding geometry.
    for (let i = 1; i <= 4500; i++) {
        context.fillStyle = i % 2 ? '#61696a' : '#363e40'
        context.fillRect(i * 1927 % layout.size, i * 3137 % layout.size, (i % 17) + 2, (i % 13) + 1)
    }
    context.strokeStyle = '#3e4647'
    context.lineWidth = 10
    for (let offset = 600; offset < layout.size; offset += 600) {
        context.beginPath()
        context.moveTo(offset, 0)
        context.lineTo(offset, layout.size)
        context.moveTo(0, offset)
        context.lineTo(layout.size, offset)
        context.stroke()
    }

    context.lineWidth = 15
    context.strokeStyle = '#a1a597'
    for (const [x, z, width, depth] of [layout.buyZones.attackers, layout.buyZones.defenders]) {
        context.strokeRect(x, layout.size - z - depth, width, depth)
    }
    paintSites(context, layout, false)
    const texture = new THREE.CanvasTexture(canvas)
    texture.colorSpace = THREE.SRGBColorSpace
    return texture
}

function createContainerTexture() {
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = 64
    const context = canvas.getContext('2d')
    context.fillStyle = '#dfdfdf'
    context.fillRect(0, 0, 64, 64)
    for (let x = 0; x < 64; x += 8) {
        context.fillStyle = '#ababab'
        context.fillRect(x, 0, 2, 64)
        context.fillStyle = '#eeeeee'
        context.fillRect(x + 2, 0, 1, 64)
    }
    context.strokeStyle = '#888888'
    context.lineWidth = 2
    context.strokeRect(1, 1, 62, 62)
    const texture = new THREE.CanvasTexture(canvas)
    texture.colorSpace = THREE.SRGBColorSpace
    return texture
}

export function polygonGeometry(polygons) {
    const positions = []
    for (const [a,b,c,d] of polygons) {
        for (const [x,y,z] of (d ? [a,b,c,a,c,d] : [a,b,c])) positions.push(x,y,-z)
    }
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
    geometry.computeVertexNormals()
    return geometry
}

export function createLayoutScene(layout, alarm = false, surfaces) {
    if (alarm && !layout.polygons?.length) return createAlarmLayout(layout, surfaces)
    const scene = new THREE.Group()
    scene.name = layout.title
    const size = layout.size
    const half = size / 2
    if (layout.polygons?.length) {
        // Boundary faces include the invisible sky and clip brushes in the Blender source.
        const boundary = new Set(layout.boundaryPolygons)
        const geometry = polygonGeometry(layout.polygons.filter((_,i) => !boundary.has(i)))
        const material = alarm ? stadiumSurface(geometry, surfaces) : new THREE.MeshStandardMaterial({color:0xb4a58a, roughness:0.99, side:THREE.DoubleSide})
        const mesh = new THREE.Mesh(geometry, material)
        mesh.receiveShadow = mesh.castShadow = true
        mesh.layers.enable(Utils.LAYER_WORLD)
        scene.add(mesh)
    } else {
        const floor = new THREE.Mesh(
            new THREE.PlaneGeometry(size, size),
            new THREE.MeshStandardMaterial({map: createFloorTexture(layout), roughness: 0.99}),
        )
        floor.rotation.x = -Math.PI / 2
        floor.position.set(half, 0, -half)
        floor.receiveShadow = true
        floor.layers.enable(Utils.LAYER_WORLD)
        scene.add(floor)
    }

    const geometry = new THREE.BoxGeometry()
    const containerTexture = createContainerTexture()
    const matrix = new THREE.Matrix4()
    for (const [style, color] of Object.entries(BOX_COLORS)) {
        const boxes = layout.boxes.filter((box) => box[6] === style)
        if (boxes.length === 0) continue
        const map = style === 'teal' || style === 'rust' || style === 'navy' ? containerTexture : null
        const mesh = new THREE.InstancedMesh(geometry, new THREE.MeshStandardMaterial({color, map, roughness: 0.88}), boxes.length)
        boxes.forEach(([x, y, z, width, height, depth], index) => {
            matrix.makeScale(width, height, depth).setPosition(x + width / 2, y + height / 2, -z - depth / 2)
            mesh.setMatrixAt(index, matrix)
        })
        mesh.castShadow = mesh.receiveShadow = true
        mesh.layers.enable(Utils.LAYER_WORLD)
        scene.add(mesh)
    }

    const sun = new THREE.DirectionalLight(0xffebcb, 2.1)
    sun.position.set(size * 0.78, size * 0.9, -size * 0.16)
    sun.target.position.set(half, 0, -half)
    sun.castShadow = true
    sun.shadow.mapSize.set(2048, 2048)
    const extent = size * 0.72
    Object.assign(sun.shadow.camera, {left: -extent, right: extent, top: extent, bottom: -extent, near: 1, far: size * 2})
    sun.shadow.normalBias = 3
    sun.shadow.autoUpdate = false
    sun.shadow.needsUpdate = true
    scene.add(sun, sun.target, new THREE.HemisphereLight(0xe2eff6, 0x95907c, 1.65))
    return scene
}
