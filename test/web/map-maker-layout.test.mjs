import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {test} from 'node:test'
import {createBlankLayout, exportLayout, parseLayout, validateLayout} from '../../www/assets/js/MapMakerLayout.js'

const depot = readFileSync(new URL('../../www/resources/map/depot.layout.json', import.meta.url), 'utf8')
const relay = readFileSync(new URL('../../www/resources/map/relay.layout.json', import.meta.url), 'utf8')

function spawnOptionLayout() {
    const layout = parseLayout(depot)
    layout.boxes = [[400, 0, 400, 100, 100, 100, 'wall'], [600, 66, 600, 100, 100, 100, 'wall']]
    layout.zombieAlarm = {
        objectives: [
            {kind: 'deliver', label: 'Fit the fuse', item: 'Fuse', pickup: [1000, 1000], position: [2500, 2500], spawnOptions: [[1200, 1000], [1400, 1000]]},
            {kind: 'radio', label: 'Call for help', position: [2600, 2600]},
        ],
        supplies: [
            {kind: 'medkit', position: [1200, 1200], spawnOptions: [[1400, 1200], [650, 650]]},
            {kind: 'ammo', position: [1400, 1400], spawnOptions: []},
            {kind: 'smg', position: [1600, 1600]},
        ],
        furniture: [{kind: 'table', position: [2000, 2000], orientation: 'z'}],
    }
    return layout
}

test('spawn options round-trip on supplies and delivery pickups with fixed legacy forms', () => {
    const layout = spawnOptionLayout()
    const result = parseLayout(exportLayout(layout, 'spawn-options').json)
    assert.deepEqual(result, layout)
    assert.deepEqual(result.zombieAlarm.supplies[1].spawnOptions, [])
    assert.equal(Object.hasOwn(result.zombieAlarm.supplies[2], 'spawnOptions'), false)
})

test('spawn options reject malformed lists and unsupported markers', () => {
    for (const invalid of [null, {x: 10, z: 20}, [[12]], [['12', 34]], [[12.4, 34]], [[12, 34, 56]]]) {
        const layout = spawnOptionLayout()
        layout.zombieAlarm.objectives[0].spawnOptions = invalid
        assert.throws(() => parseLayout(JSON.stringify(layout)), /spawn option.*whole-number/i)
        assert.throws(() => exportLayout(layout, 'spawn-options'), /spawn option.*whole-number/i)
    }
    const layout = spawnOptionLayout()
    layout.zombieAlarm.objectives[1].spawnOptions = []
    assert.throws(() => parseLayout(JSON.stringify(layout)), /only.*suppl.*deliver/i)
    assert.throws(() => exportLayout(layout, 'spawn-options'), /only.*suppl.*deliver/i)
})

test('randomized candidates stay in bounds, clear solids and furniture, and use distinct locations', () => {
    const layout = spawnOptionLayout()
    const [delivery, radio] = layout.zombieAlarm.objectives
    const [supply] = layout.zombieAlarm.supplies
    assert.deepEqual(validateLayout(layout, 'spawn-options'), [])

    delivery.spawnOptions[0] = [layout.size, 0]
    assert.deepEqual(validateLayout(layout, 'spawn-options'), [])
    delivery.spawnOptions[0] = [layout.size + 1, 0]
    assert.throws(() => exportLayout(layout, 'spawn-options'), /alternate.*bounds/i)
    delivery.spawnOptions[0] = [400, 450]
    assert.throws(() => exportLayout(layout, 'spawn-options'), /alternate.*solid/i)
    delivery.spawnOptions[0] = [2000, 2000]
    assert.throws(() => exportLayout(layout, 'spawn-options'), /alternate.*solid/i)
    delivery.spawnOptions[0] = delivery.pickup
    assert.throws(() => exportLayout(layout, 'spawn-options'), /same location/i)
    delivery.spawnOptions[0] = delivery.position
    assert.throws(() => exportLayout(layout, 'spawn-options'), /same location/i)
    delivery.spawnOptions[0] = radio.position
    assert.throws(() => exportLayout(layout, 'spawn-options'), /same location/i)
    delivery.spawnOptions[0] = supply.spawnOptions[0]
    assert.throws(() => exportLayout(layout, 'spawn-options'), /same location/i)
    delivery.spawnOptions[0] = [0, 0]
    supply.position = [425, 425]
    assert.throws(() => exportLayout(layout, 'spawn-options'), /primary.*solid/i)
})

test('a furniture door target round-trips and stays optional', () => {
    const layout = spawnOptionLayout()
    const prop = layout.zombieAlarm.furniture[0]
    assert.equal(Object.hasOwn(parseLayout(exportLayout(layout, 'door-target').json).zombieAlarm.furniture[0], 'barricadePosition'), false)
    prop.barricadePosition = [2000, 2400]
    assert.deepEqual(parseLayout(exportLayout(layout, 'door-target').json), layout)
})

test('door targets accept coordinate pairs on furniture only', () => {
    const layout = spawnOptionLayout()
    const prop = layout.zombieAlarm.furniture[0]
    for (const invalid of [null, [], [2000], ['2000', 2400], [2000, 2400.5], [2000, 0, 2400]]) {
        prop.barricadePosition = invalid
        assert.throws(() => parseLayout(JSON.stringify(layout)), /door target.*whole numbers/i)
        assert.throws(() => exportLayout(layout, 'door-target'), /door target.*whole numbers/i)
    }
    delete prop.barricadePosition
    layout.zombieAlarm.supplies[0].barricadePosition = [2000, 2400]
    assert.throws(() => parseLayout(JSON.stringify(layout)), /only furniture.*door target/i)
})

test('door targets need a distinct axis-aligned destination and a clear swept footprint', () => {
    const layout = spawnOptionLayout()
    const prop = layout.zombieAlarm.furniture[0]
    prop.barricadePosition = [2000, 2000]
    assert.throws(() => exportLayout(layout, 'door-target'), /door target.*starting position/i)
    prop.barricadePosition = [2010, 2400]
    assert.throws(() => exportLayout(layout, 'door-target'), /door target.*one axis/i)
    prop.barricadePosition = [layout.size, 2000]
    assert.throws(() => exportLayout(layout, 'door-target'), /door target.*bounds/i)

    prop.barricadePosition = [2000, 2400]
    const beam = [1948, 112, 2180, 100, 40, 40, 'wall']
    layout.boxes.push(beam)
    assert.throws(() => exportLayout(layout, 'door-target'), /door target.*path.*solid/i)
    beam[1] = 113
    assert.deepEqual(validateLayout(layout, 'door-target'), [])
    layout.zombieAlarm.furniture.push({kind: 'cabinet', position: [2000, 2400], orientation: 'x'})
    assert.deepEqual(validateLayout(layout, 'door-target'), [])
})

for (const [id, targets] of [
    ['switchyard', [[925, 1710], [2840, 1840]]],
    ['infirmary', [[870, 1502], [2516, 1055]]],
]) {
    test(id + ' preserves the delivery endpoints and movable furniture', () => {
        const source = readFileSync(new URL('../../www/resources/map/' + id + '.layout.json', import.meta.url), 'utf8')
        const layout = parseLayout(source)
        const alarm = layout.zombieAlarm
        const delivery = alarm.objectives.find(({kind}) => kind === 'deliver')
        assert(delivery.item && alarm.furniture.length >= 2)
        assert.equal(delivery.spawnOptions.length, 2)
        assert(alarm.supplies.every(({spawnOptions}) => spawnOptions?.length === 2))
        assert.deepEqual(alarm.furniture.flatMap(prop => prop.barricadePosition ? [prop.barricadePosition] : []), targets)
        assert.notDeepEqual(delivery.pickup, delivery.position)
        assert.deepEqual(JSON.parse(exportLayout(layout, id).json), JSON.parse(source))
        const prop = alarm.furniture[1]
        const initial = prop.position
        delete prop.barricadePosition
        prop.position = layout.spawns.defenders[0]
        assert.throws(() => exportLayout(layout, id), /spawn/i)
        const [wallX, , wallZ] = layout.boxes.find(([x, y, z]) => x > 240 && !y && z > 240)
        prop.position = [wallX + 20, wallZ + 20]
        assert.throws(() => exportLayout(layout, id), /solid/i)
        prop.position = initial
        delivery.pickup[0] = -1
        assert.throws(() => exportLayout(layout, id), /pickup.*bounds/i)
        alarm.furniture[0].orientation = 'invalid'
        assert.throws(() => parseLayout(JSON.stringify(layout)), /furniture/i)
    })
}

test('Zombie-Alarm layouts keep their ordered route and reject unusable markers', () => {
    const layout = parseLayout(relay)
    assert.deepEqual(JSON.parse(exportLayout(layout, 'relay-copy').json).zombieAlarm, JSON.parse(relay).zombieAlarm)
    layout.zombieAlarm.objectives[0].position = [layout.size + 1, 400]
    assert.throws(() => exportLayout(layout, 'relay-copy'), /objective.*bounds/i)
    layout.zombieAlarm.supplies[0].kind = 'unknown'
    assert.throws(() => parseLayout(JSON.stringify(layout)), /supply/i)
})

test('an imported Freight Depot preserves the layout format on export', () => {
    const layout = parseLayout(depot)
    const {filename, json} = exportLayout(layout, 'freight-depot-edit')

    assert.equal(filename, 'freight-depot-edit.layout.json')
    assert.deepEqual(JSON.parse(json), JSON.parse(depot))
})

test('an empty map identifies the pieces required for Competitive', () => {
    const layout = createBlankLayout()
    const issues = validateLayout(layout, 'new-map')

    assert(issues.some((issue) => /attacker.*spawn/i.test(issue)))
    assert(issues.some((issue) => /defender.*spawn/i.test(issue)))
    assert(issues.some((issue) => /attacker.*buy zone/i.test(issue)))
    assert(issues.some((issue) => /defender.*buy zone/i.test(issue)))
    assert(issues.some((issue) => /bombsite/i.test(issue)))
    assert.throws(() => exportLayout(layout, 'new-map'))
})

test('objects touching an edge fit, while objects extending past it cannot export', () => {
    const layout = parseLayout(depot)
    layout.spawns.attackers[0] = [layout.size, 0]
    layout.boxes[0] = [0, 0, 0, 120, 400, layout.size, 'wall']
    assert.deepEqual(validateLayout(layout, 'depot'), [])

    layout.spawns.attackers[0] = [layout.size + 1, 0]
    layout.boxes[0][5] = layout.size + 1
    layout.buyZones.defenders[0] = -1
    layout.sites[0].area[2] = 0
    const issues = validateLayout(layout, 'depot')

    assert(issues.some((issue) => /attacker spawn 1.*bounds/i.test(issue)))
    assert(issues.some((issue) => /wall 1.*bounds/i.test(issue)))
    assert(issues.some((issue) => /defender buy zone.*bounds/i.test(issue)))
    assert(issues.some((issue) => /bombsite A.*positive/i.test(issue)))
    assert.throws(() => exportLayout(layout, 'depot'))
})

test('import rejects malformed geometry and materials outside the game palette', () => {
    const malformed = JSON.parse(depot)
    malformed.spawns.attackers[0] = ['3000', 660]
    assert.throws(() => parseLayout(JSON.stringify(malformed)), /attacker.*spawn/i)

    const unsupported = JSON.parse(depot)
    unsupported.boxes[0][6] = 'constructor'
    assert.throws(() => parseLayout(JSON.stringify(unsupported)), /box 1.*material/i)
})

test('export refuses IDs the server cannot load as layout files', () => {
    const layout = parseLayout(depot)
    for (const id of ['default', '../depot', 'Test Map', 'depot/map']) {
        assert.throws(() => exportLayout(layout, id), /map id/i)
    }
})

test('import rejects unpaired Unicode surrogate escapes', () => {
    const malformed = JSON.parse(depot)
    malformed.title = '\ud800'
    assert.throws(() => parseLayout(JSON.stringify(malformed)), /invalid unicode/i)
    assert.throws(() => exportLayout(malformed, 'depot'), /invalid unicode/i)
})
