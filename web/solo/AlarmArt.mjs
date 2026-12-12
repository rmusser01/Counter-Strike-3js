import * as THREE from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'

// The pack lives outside the import map so binary data is encoded only once.
// Competitive play never decodes it. All GLBs contain their own images.
export async function loadAlarmArt(pack) {
    const loader = new GLTFLoader()
    const surfaces = {}, models = {}
    await Promise.all(Object.entries(pack).map(async ([file, data]) => {
        const [name, type] = file.split('.')
        if (type === 'jpg') {
            const image = new Image()
            image.src = 'data:image/jpeg;base64,' + data
            await image.decode()
            surfaces[name] = image
            return
        }
        const bytes = Uint8Array.from(atob(data), c => c.charCodeAt(0))
        const asset = await loader.parseAsync(bytes.buffer, '')
        models[name] = asset
        asset.scene.traverse(mesh => {
            if (!mesh.isMesh) return
            const {color, map, name: label} = mesh.material
            if (map) {
                map.colorSpace = THREE.SRGBColorSpace
                map.minFilter = THREE.LinearMipmapLinearFilter
                map.generateMipmaps = true
            }
            if (!mesh.geometry.attributes.normal) mesh.geometry.computeVertexNormals()
            mesh.material = new THREE.MeshLambertMaterial({map, color, name:label, vertexColors:!!mesh.geometry.attributes.color})
            if (label === 'TeamColour') {
                mesh.material.color.setHex(0x66755e)
                mesh.name = 'jacket'
            }
        })
    }))
    return {surfaces, models}
}
