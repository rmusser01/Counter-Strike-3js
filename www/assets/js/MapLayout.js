export {createLayoutRadar, createLayoutScene} from './LayoutScene.js'

import {isLayoutMapName} from './MapLayoutFormat.js'
import {MeshBVH, acceleratedRaycast} from '../threejs/libs/three-mesh-bvh-0.8.3/index.module.js'

export function indexStaticMapMesh(mesh) {
    // Keep the rendered index buffer and original face IDs intact for bullet impacts.
    mesh.geometry.boundsTree ??= new MeshBVH(mesh.geometry, {indirect: true})
    mesh.raycast = acceleratedRaycast
}

export async function loadMapDefinition(name) {
    if (name === 'default') {
        return {name, layout: null, radar: {radarImgBoundary: 15000, boundary: {min: [1155, 1030], max: [13190, 13490]}}}
    }
    if (!isLayoutMapName(name)) {
        throw new Error('Unknown map')
    }
    const response = await fetch(`./resources/map/${name}.layout.json`, {cache: 'no-cache'})
    if (!response.ok) {
        throw new Error(`Unknown map '${name}'`)
    }
    const layout = await response.json()
    if (!Number.isInteger(layout?.size) || layout.size <= 0 || !Array.isArray(layout.boxes) || !Array.isArray(layout.sites)) {
        throw new Error(`Invalid map layout for '${name}'`)
    }
    return {name, layout, radar: {radarImgBoundary: layout.size, boundary: {min: [0, 0], max: [layout.size, layout.size]}}}
}
