import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {createHash} from 'node:crypto'
import {readFileSync, writeFileSync, mkdtempSync, rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {fileURLToPath} from 'node:url'
import {test} from 'node:test'
import {bakeNavigation,loadInstalledLayout} from '../../cli/generateNavmesh.mjs'
import {importBlenderMap} from '../../cli/generateMap.mjs'
import {MapTerrain,traversedCells} from '../../web/simulation/MapTerrain.mjs'
import {YardNavigation} from '../../web/simulation/YardNavigation.mjs'

const map = id => JSON.parse(readFileSync(new URL('../../www/resources/map/'+id+'.layout.json',import.meta.url)))
const blenderVertices = vertices => vertices.map(([x,y,z]) => [x,z,y].join(',')).join('|')

test('the Blender CLI imports every original football face, spawn elevation and gameplay volume', t => {
    const layout = map('default'), boundary = new Set(layout.boundaryPolygons)
    assert.equal(layout.polygons.length,1139)
    assert.equal(boundary.size,85)
    assert.equal(createHash('sha256').update(JSON.stringify(layout.polygons)).digest('hex'),
        'abc5b5205a603190bb9b57679ac7f2be78c9488070a42dbee9ca2cb706d3c529')
    const lines = ['GMap']
    for (const [i,face] of layout.polygons.entries()) lines.push(boundary.has(i) ? 'CBoundary' : 'CMap', 'P'+blenderVertices(face))
    for (const team of ['attackers','defenders']) {
        lines.push('GSpawn','C'+team)
        for (const [i,[x,z]] of layout.spawns[team].entries()) lines.push('A'+blenderVertices([[x,layout.spawnHeights[team][i],z]]))
    }
    for (const [group,volumes] of Object.entries(layout.volumes)) {
        lines.push(group === 'sites' ? 'GPlant' : 'GStore')
        for (const [i,[x,y,z,w,h,d]] of volumes.entries()) {
            const name = group === 'sites' ? layout.sites[i].name : group
            lines.push('B'+name+'|'+h+'#'+blenderVertices([[x,y,z],[x+w,y,z],[x+w,y,z+d],[x,y,z+d]]))
        }
    }
    const directory = mkdtempSync(join(tmpdir(),'map-roundtrip-'))
    t.after(() => rmSync(directory,{recursive:true,force:true}))
    const input = join(directory,'world.txt')
    writeFileSync(input,lines.join('\r\n'))
    const cli = fileURLToPath(new URL('../../cli/generateMap.mjs',import.meta.url))
    execFileSync(process.execPath,[cli,input,'football-copy',directory])
    const imported = loadInstalledLayout('football-copy',directory)
    for (const key of ['polygons','boundaryPolygons','spawns','spawnHeights','buyZones','volumes','sites','spawnRotations']) {
        assert.deepEqual(imported[key],layout[key],key)
    }
    assert.throws(() => importBlenderMap('GMap\nCTest\nPx,0,0','bad-map'),/Line 3/)
})

test('baked routes and current geometry agree on both football tiers and Depot', t => {
    const directory = mkdtempSync(join(tmpdir(),'map-navigation-'))
    t.after(() => rmSync(directory,{recursive:true,force:true}))
    for (const id of ['default','depot']) {
        const layout = map(id)
        const path = join(directory,id+'.layout.json')
        writeFileSync(path,JSON.stringify(layout))
        const generated = bakeNavigation(id,directory)
        assert.ok(generated.count>100)
        assert.equal(bakeNavigation(id,directory).cached,true)
        const nav = new YardNavigation(loadInstalledLayout(id,directory))
        const points = ['attackers','defenders'].map(team => layout.spawns[team].map(([x,z],i) => {
            const y = layout.spawnHeights?.[team][i] ?? 0
            assert.equal(nav.floorHeight(x,z,y),y)
            assert.ok(nav.clear({x,y,z},{x,y,z}))
            return {x,y,z}
        }))
        const route = nav.path(points[0][0],points[1][0])
        assert.ok(route.length>2)
        assert.ok(route.slice(1).every((node,i) => nav.clear(route[i],node)))
        writeFileSync(path,JSON.stringify({...layout,title:'Edited map'}))
        assert.equal(loadInstalledLayout(id,directory).navigation,undefined)
        assert.equal(bakeNavigation(id,directory).cached,false)
        writeFileSync(generated.path,'{')
        assert.equal(bakeNavigation(id,directory).cached,false)
    }
})

test('the recorded diagonal crosses 720 face-adjacent cells and reaches its endpoint in both directions', () => {
    const a = [-8,-10,-2], b = [214,240,246]
    for (const [from,to] of [[a,b],[b,a],[[0,12,0],[0,-20,0]]]) {
        const cells = [...traversedCells(from,to)]
        const distance = (p,q) => p.reduce((n,value,i) => n+Math.abs(value-q[i]),0)
        assert.equal(cells.length,distance(from,to)+1)
        assert.deepEqual(cells[0],from)
        assert.deepEqual(cells.at(-1),to)
        assert.ok(cells.slice(1).every((cell,i) => distance(cells[i],cell)===1 && distance(cell,to)<distance(cells[i],to)))
    }
    const from = {x:a[0],y:a[1],z:a[2]}, to = {x:b[0],y:b[1],z:b[2]}
    assert.ok(new MapTerrain({polygons:[]}).visible(from,to))
    const wall = [[100,-50,0],[100,800,0],[100,800,500],[100,-50,500]]
    assert.equal(new MapTerrain({polygons:[wall]}).visible(from,to),false)
})
