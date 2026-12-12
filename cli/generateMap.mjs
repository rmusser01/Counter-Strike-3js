import {readFileSync, writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {fileURLToPath, pathToFileURL} from 'node:url'
import {createBlankLayout, exportLayout} from '../www/assets/js/MapMakerLayout.js'
import {isLayoutMapName} from '../www/assets/js/MapLayoutFormat.js'

// The Blender export records world-space X/Y/Z with Z up. Game layouts use Y up.
function points(data) {
    return data.split('|').map(point => {
        const coordinates = point.split(',')
        if (coordinates.length !== 3 || coordinates.some(s => !s.trim() || !Number.isFinite(Number(s)))) {
            throw new Error('Expected three numeric coordinates per vertex')
        }
        const [x,z,y] = coordinates.map(n => Math.sign(Number(n))*Math.round(Math.abs(Number(n))))
        return [x,y,z]
    })
}

export function importBlenderMap(source, id) {
    if (!isLayoutMapName(id) || id === 'default') throw new Error('Choose a lowercase map ID using letters, digits or hyphens')
    const layout = {...createBlankLayout(), title:id, size:1, polygons:[], boundaryPolygons:[],
        spawnHeights:{attackers:[], defenders:[]}, volumes:{attackers:[], defenders:[], sites:[]}}
    let group, category
    for (const [index, line] of source.trim().split(/\r?\n/).entries()) {
        const type = line[0], value = line.slice(1).trim()
        try {
            if (type === 'G') { group = value; category = undefined; continue }
            if (type === 'C') { category = value; continue }
            if (type === 'O' || !line.trim()) continue
            const [metadata, data] = type === 'B' ? value.split('#') : [null, value]
            if (data === undefined) throw new Error('A zone needs its name, height and bottom vertices')
            const vertices = points(data)
            for (const [x,,z] of vertices) layout.size = Math.max(layout.size, x, z)
            if (type === 'P' && group === 'Map' && [3,4].includes(vertices.length)) {
                if (category === 'Boundary') layout.boundaryPolygons.push(layout.polygons.length)
                layout.polygons.push(vertices)
            } else if (type === 'A' && group === 'Spawn' && vertices.length === 1) {
                const team = category?.toLowerCase()
                if (!Object.hasOwn(layout.spawns, team)) throw new Error('Spawn group must be Attackers or Defenders')
                const [[x,y,z]] = vertices
                layout.spawns[team].push([x,z])
                layout.spawnHeights[team].push(y)
            } else if (type === 'B' && ['Store','Plant'].includes(group) && vertices.length === 4) {
                const [name,heightText] = metadata.split('|')
                const height = Number(heightText)
                const xs = vertices.map(v => v[0]), zs = vertices.map(v => v[2]), y = vertices[0][1]
                const x = Math.min(...xs), z = Math.min(...zs)
                const width = Math.max(...xs)-x, depth = Math.max(...zs)-z
                if (!Number.isSafeInteger(height) || height < 1 || width <= 0 || depth <= 0 ||
                    new Set(xs).size !== 2 || new Set(zs).size !== 2 || new Set(vertices.map(v => v.join(','))).size !== 4 ||
                    vertices.some(v => v[1] !== y)) throw new Error('Zones need a horizontal rectangle and a positive integer height')
                const area = [x,z,width,depth], volume = [x,y,z,width,height,depth]
                if (group === 'Plant') {
                    layout.volumes.sites.push(volume)
                    layout.sites.push({name,area})
                } else {
                    const team = ['attackers','defenders'].find(side => name.toLowerCase().startsWith(side))
                    if (!team) throw new Error('Store names must start with attackers or defenders')
                    layout.volumes[team].push(volume)
                    layout.buyZones[team] ??= area
                }
            } else {
                throw new Error('Unexpected ' + type + ' record for ' + group + '/' + category)
            }
        } catch (error) {
            throw new Error('Line ' + (index+1) + ': ' + error.message)
        }
    }
    if (!layout.polygons.length) throw new Error('Map has no polygons')
    layout.spawnRotations.defenders = 0
    return layout
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
    try {
        const [input,id,directory = fileURLToPath(new URL('../www/resources/map/', import.meta.url))] = process.argv.slice(2)
        if (!input || !id || process.argv.length > 5) throw new Error('Usage: node cli/generateMap.mjs blender-export.txt map-id [output-directory]')
        const layout = importBlenderMap(readFileSync(input, 'utf8'), id)
        const {filename,json} = exportLayout(layout, id)
        writeFileSync(join(directory,filename), json)
        console.log(`Generated ${filename} with ${layout.polygons.length} polygons`)
    } catch (error) {
        console.error(error.message)
        process.exitCode = 1
    }
}
