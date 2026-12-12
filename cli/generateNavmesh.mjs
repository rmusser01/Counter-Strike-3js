import {createHash, randomUUID} from 'node:crypto'
import {readFileSync, readdirSync, renameSync, rmSync, writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {fileURLToPath, pathToFileURL} from 'node:url'
import {YardNavigation} from '../web/simulation/YardNavigation.mjs'
import {isLayoutMapName} from '../www/assets/js/MapLayoutFormat.js'
import {parseLayout, validateLayout} from '../www/assets/js/MapMakerLayout.js'

const defaultDirectory = fileURLToPath(new URL('../www/resources/map/', import.meta.url))
const generator = createHash('sha256')
for (const file of ['./generateNavmesh.mjs', '../web/simulation/YardNavigation.mjs', '../web/simulation/MapTerrain.mjs']) {
    generator.update(readFileSync(new URL(file, import.meta.url)))
}

function readMap(name, directory) {
    if (!isLayoutMapName(name)) throw new Error('Invalid map ID')
    const dir = directory instanceof URL ? fileURLToPath(directory) : directory
    const source = readFileSync(join(dir, name + '.layout.json'), 'utf8')
    const layout = parseLayout(source)
    const issues = validateLayout(layout, name === 'default' ? 'football' : name)
    if (issues.length) throw new Error(name + ' · ' + issues.join(' '))
    delete layout.navigation
    return {layout, cache: join(dir, name + '.navmesh.json'), hash: generator.copy().update(source).digest('hex')}
}

function readCache(map) {
    try {
        const {hash, nodes} = JSON.parse(readFileSync(map.cache, 'utf8'))
        if (hash === map.hash && Array.isArray(nodes) && nodes.length && nodes.every(row =>
            Array.isArray(row) && row.length === 4 && row.slice(0,3).every(Number.isFinite) &&
            Array.isArray(row[3]) && row[3].every(id => Number.isInteger(id) && id >= 0 && id < nodes.length))) return nodes
    } catch (error) {
        if (error.code !== 'ENOENT' && !(error instanceof SyntaxError)) throw error
    }
}

export function loadInstalledLayout(name, directory = defaultDirectory) {
    const map = readMap(name, directory)
    const nodes = readCache(map)
    if (nodes) map.layout.navigation = nodes
    return map.layout
}

export function bakeNavigation(name, directory = defaultDirectory, force = false) {
    const map = readMap(name, directory)
    const existing = !force && readCache(map)
    if (existing) return {cached: true, count: existing.length, path: map.cache}
    const graph = new YardNavigation(map.layout)
    const nodes = graph.cells.map(({x,y,z,links}) => [x,y,z,links.map(n => n.id)])
    if (!nodes.length) throw new Error('No navigable ground on map ' + name)
    const temp = map.cache + '.' + randomUUID() + '.tmp'
    try {
        writeFileSync(temp, JSON.stringify({hash:map.hash, nodes}) + '\n', {flag: 'wx'})
        renameSync(temp, map.cache)
    } finally {
        rmSync(temp, {force:true})
    }
    return {cached:false, count:nodes.length, path:map.cache}
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
    try {
        const args = process.argv.slice(2)
        const id = args.find(arg => arg.startsWith('--map='))?.slice(6)
        if (args.some(arg => arg !== '--force' && arg !== '--map=' + id)) {
            throw new Error('Usage: node cli/generateNavmesh.mjs [--map=id] [--force]')
        }
        const names = id === undefined ? readdirSync(defaultDirectory).filter(f => f.endsWith('.layout.json')).map(f => f.slice(0,-12)) : [id]
        for (const name of names) {
            const result = bakeNavigation(name, defaultDirectory, args.includes('--force'))
            console.log(`${result.cached ? 'Reused' : 'Generated'} ${result.path} (${result.count} nodes)`)
        }
    } catch (error) {
        console.error(error.message)
        process.exitCode = 1
    }
}
