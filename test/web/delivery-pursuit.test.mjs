import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {SwitchyardMatch, deliveryRoster} from '../../web/simulation/SwitchyardMatch.mjs'

const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z)
const put = (actor, x, z) => Object.assign(actor, {x, z})

function delivery(map) {
    const layout = JSON.parse(readFileSync(new URL('../../www/resources/map/' + map + '.layout.json', import.meta.url)))
    const roster = [
        {name:'Giver', bot:false, zombie:false}, {name:'Runner', bot:false, zombie:false},
        {name:'Escort', bot:true, zombie:false}, {name:'Hunter', bot:true, zombie:true},
        {name:'Guard', bot:true, zombie:true}, {name:'Teammate', bot:true, zombie:false},
    ]
    const game = new SwitchyardMatch(layout, () => 0, 'survivor', roster)
    const [giver, runner, escort, hunter, guard, teammate] = game.players
    for (let stage = 0; game.holder === null && stage < 2; stage++) {
        const goal = game.objective()
        put(giver, goal.x, goal.z)
        game.action(giver, 'use')
        for (let i = 0; i < 5; i++) game.step()
    }
    const {x, z} = game.objective()
    const piece = game.nav.furniture[1]
    put(runner, x - 305, z + 135)
    put(giver, runner.x + 10, runner.z - 58)
    put(escort, piece.x - piece.width / 2 - 64, piece.z)
    put(hunter, piece.x - 675, piece.z + 5)
    put(guard, x - 180, z)
    // Leave the station opponents alive to observe the exchange of duties.
    teammate.ammo = teammate.reserve = escort.ammo = escort.reserve = 0
    assert.ok(game.handoff(giver, runner))
    return {game, giver, runner, escort, hunter, guard, teammate, piece}
}

function afterSwap(map) {
    const fixture = delivery(map)
    const {game, runner} = fixture
    const station = game.objective()
    let contact = false
    for (let tick = 0; tick < 450; tick++) {
        const input = contact && runner.x < station.x + 25 ? {yaw:Math.PI / 2, forward:1} : {}
        game.step(new Map([[runner.id, input]]))
        contact ||= !!game.pursuit.order?.contact
        if (game.pursuit.order?.swapped) return fixture
    }
    assert.fail('the escort barricade and carrier pass must trigger a live role swap')
}

function relaySetup(map) {
    const fixture = afterSwap(map)
    const {runner, escort, hunter, guard} = fixture
    const [runnerPosition, escortPosition, guardPosition, chaserPosition] = map === 'switchyard'
        ? [[3030,1550], [3210,1635], [2905,1910], [3010,1660]]
        : [[2630,1250], [2770,1320], [2600,1425], [2670,1150]]
    put(runner, ...runnerPosition)
    put(escort, ...escortPosition)
    put(hunter, ...guardPosition)
    put(guard, ...chaserPosition)
    runner.bot = true
    runner.ammo = runner.reserve = 0
    return fixture
}

for (const map of ['switchyard', 'infirmary']) {
    test(map + ' escort pulls the new chaser off a human carrier', () => {
        const {game, runner, escort, hunter, guard} = afterSwap(map)
        const [runnerPosition, escortPosition, chaserPosition] = map === 'switchyard'
            ? [[3410,1665], [3040,1950], [3180,1945]]
            : [[2720,1110], [2935,1380], [2780,1380]]
        put(runner, ...runnerPosition)
        put(escort, ...escortPosition)
        put(guard, ...chaserPosition)
        const separation = distance(guard, runner)
        const start = {x:escort.x, z:escort.z}
        for (let tick = 0; tick < 20; tick++) game.step()
        assert.ok(distance(escort, start) > 90, 'the escort actively retreats')
        assert.ok(distance(guard, runner) > separation + 55, 'the former guard runs away from the carrier')
        assert.ok(distance(guard, escort) < distance(guard, runner))
        assert.equal(game.holder, runner.id, 'a human keeps control of the item')
        assert.deepEqual(game.routes.get(hunter.id).goal, game.pursuit.order.station)
        escort.hp = 0
        game.bot(guard)
        assert.deepEqual(game.routes.get(guard.id).goal, {x:runner.x, z:runner.z}, 'the chase resumes when the escort goes down')
    })

    test(map + ' bot carrier passes to a better-positioned escort after a swap', () => {
        const {game, escort, runner, hunter, guard} = relaySetup(map)
        game.bot(runner)
        assert.equal(game.holder, escort.id)
        assert.equal(game.pursuit.order.guard, hunter)
        assert.equal(game.pursuit.order.chaser, guard)
        game.bot(guard)
        assert.deepEqual(game.routes.get(guard.id).goal, {x:escort.x,z:escort.z})
        for (let tick = 0; tick < 120 && game.holder !== null; tick++) game.step()
        assert.equal(game.holder, null)
        assert.notEqual(game.objective().kind, 'deliver')
    })

    test(map + ' escort closes in to get the new chaser’s attention', () => {
        const {game, runner, escort, guard} = afterSwap(map)
        const [runnerPosition, escortPosition, chaserPosition] = map === 'switchyard'
            ? [[3410,1665], [3240,2390], [3180,1945]]
            : [[2720,1110], [2620,1190], [2780,1380]]
        put(runner, ...runnerPosition)
        put(escort, ...escortPosition)
        put(guard, ...chaserPosition)
        assert.ok(distance(guard, escort) + 65 >= distance(guard, runner))
        let diverted = false
        for (let tick = 0; tick < 95 && !diverted; tick++) {
            game.step()
            const target = game.routes.get(guard.id)?.goal
            diverted = !!target && distance(target, escort) <= 75 && distance(target, runner) > 150
        }
        assert.ok(diverted, 'the escort moved into position and the chaser followed')
        assert.equal(game.holder, runner.id)
    })

    test(map + ' keeps the item when the returning guard cuts off the closer escort', () => {
        const {game, runner, escort, hunter, guard} = relaySetup(map)
        put(hunter, escort.x + 75, escort.z)
        assert.ok(game.nearby(runner, escort, 235))
        assert.ok(distance(escort, game.objective()) < distance(runner, game.objective()))
        game.bot(runner)
        assert.equal(game.holder, runner.id)
        assert.equal(game.pursuit.order.chaser, guard)
    })

    test(map + ' escort delays the hunter and the guard chases the recipient after a pass', () => {
        const {game, runner, hunter, guard, piece} = delivery(map)
        const x = piece.x, station = game.objective()
        let contact, swapped, sawPush = false
        for (let tick = 0; tick < 450; tick++) {
            const input = contact && runner.x < station.x + 25 ? {yaw: Math.PI / 2, forward:1} : {}
            game.step(new Map([[runner.id, input]]))
            const order = game.pursuit.order
            sawPush ||= piece.x > x
            if (order?.contact && !contact) contact = {x:hunter.x, z:hunter.z, tick}
            if (order?.swapped) {
                assert.equal(order.guard, hunter)
                assert.equal(order.chaser, guard)
                assert.equal(order.holder, runner)
                assert.ok(tick - contact.tick >= 13, 'multiple blocked steps preceded the swap')
                assert.ok(distance(hunter, contact) < 10, 'chaser made no appreciable physical progress')
                swapped = tick
                break
            }
        }
        assert.ok(sawPush, 'the escort physically advanced its furniture')
        assert.ok(contact, 'the hunter hit the newly placed furniture')
        assert.ok(swapped, 'the original guard left its post')
        const start = {x:hunter.x, z:hunter.z}
        const runnerHealth = runner.hp
        for (let tick = 0; tick < 100 && runner.hp === runnerHealth; tick++) game.step()
        assert.ok(runner.hp < runnerHealth, 'former guard reached the actual cargo recipient and struck them')
        const [doorX, doorZ] = game.layout.zombieAlarm.furniture[1].cutoffDoor[0]
        const exit = {x:doorX, z:doorZ + 420}
        game.action(runner, 'panic')
        for (let tick = 0; tick < 300 && distance(hunter, station) > 90 && game.holder === runner.id; tick++) {
            const waypoint = game.nav.waypoint(runner, exit)
            game.step(new Map([[runner.id, {yaw:Math.atan2(waypoint.x - runner.x, waypoint.z - runner.z), forward:1, sprint:true}]]))
        }
        assert.ok(distance(hunter, start) > 100, 'former hunter left the blockage along the other doorway route')
        assert.ok(distance(hunter, station) <= 90, 'former hunter arrived at the delivery station')
        assert.deepEqual(game.routes.get(hunter.id).goal, {x:station.x, z:station.z})
        assert.equal(game.pursuit.order?.guard, hunter, 'roles remain stable')
        game.action(runner, 'dropCargo')
        assert.equal(game.pursuit.order, null)
    })

    test(map + ' keeps the guard at its post when the hunter alone is blocked', () => {
        const {game, runner, guard, hunter} = delivery(map)
        let contact, waited = false
        for (let tick = 0; tick < 230 && runner.hp; tick++) {
            game.step()
            const order = game.pursuit.order
            if (order?.contact) {
                contact ??= tick
                waited ||= tick - contact > 14
            }
            assert.equal(order?.swapped, false)
            assert.equal(order.guard, guard)
            assert.equal(order.chaser, hunter)
        }
        assert.ok(waited, 'repeated contact alone could have armed the exchange')
    })

    test(map + ' escort stops a second shove when the runner cuts back into the doorway', () => {
        const {game, runner, piece} = delivery(map)
        const initial = piece.x
        if (map === 'infirmary') put(runner, 2598, piece.z)
        game.step()
        assert.equal(piece.x, initial + 24, 'the first shove leaves room for the current approach')
        for (let tick = 0; tick < 5; tick++) {
            game.step(new Map([[runner.id, {yaw:-Math.PI / 2, forward:1}]]))
        }
        assert.equal(piece.x, initial + 24, 'the changed carrier route vetoes the next shove before the next planning tick')
    })

    test(map + ' passing a guard with an unobstructed chase leaves the roles in place', () => {
        const {game, runner, guard, escort, teammate, piece} = delivery(map)
        escort.bot = teammate.bot = false
        const x = piece.x
        let passed = false
        for (let tick = 0; tick < 60; tick++) {
            game.step(new Map([[runner.id, tick < 25 ? {yaw:Math.PI / 2, forward:1} : {}]]))
            const order = game.pursuit.order
            passed ||= order.passed
            assert.equal(order.guard, guard)
            assert.equal(order.contact, null)
            assert.equal(order.swapped, false)
        }
        assert.ok(passed)
        assert.equal(piece.x, x)
    })

    test(map + ' blocks a carrier walking straight through the station guard and permits a pass around it', () => {
        const {game, runner, guard, escort, teammate} = delivery(map)
        escort.bot = teammate.bot = false
        put(runner, guard.x - 140, guard.z)
        for (let tick = 0; tick < 25; tick++) {
            game.step(new Map([[runner.id, {yaw:Math.PI / 2, forward:1}]]))
        }
        assert.ok(runner.x <= guard.x - 52)
        assert.equal(game.pursuit.order.passed, false)
        for (let tick = 0; tick < 13; tick++) {
            game.step(new Map([[runner.id, {yaw:0, forward:1}]]))
        }
        for (let tick = 0; tick < 15; tick++) {
            game.step(new Map([[runner.id, {yaw:Math.PI / 2, forward:1}]]))
        }
        assert.ok(runner.x > guard.x && runner.z > guard.z + 52)
        assert.equal(game.pursuit.order.passed, true)
    })

    test(map + ' clears the contact, old chase and guard assignment after a new handoff or death', () => {
        const {game, runner, giver, hunter, guard} = delivery(map)
        for (let tick = 0; tick < 200 && !game.pursuit.order?.contact; tick++) game.step()
        assert.ok(game.pursuit.order?.contact)
        assert.ok(game.handoff(runner, giver))
        assert.equal(game.pursuit.order, null)
        assert.equal(game.routes.has(hunter.id), false)
        game.step()
        assert.equal(game.pursuit.order.holder, giver)
        assert.equal(game.pursuit.order.piece, null)
        assert.equal(game.pursuit.order.contact, null)
        assert.equal(game.pursuit.order.passed, false)
        assert.deepEqual(game.routes.get(hunter.id).goal, {x:giver.x, z:giver.z})
        giver.hp = 1
        game.strike(guard, giver)
        assert.equal(game.holder, null)
        assert.equal(game.pursuit.order, null)
        assert.equal(game.routes.has(hunter.id), false)
    })

    test(map + ' can produce an escort shove from normal player and furniture spawns', () => {
        const layout = JSON.parse(readFileSync(new URL('../../www/resources/map/' + map + '.layout.json', import.meta.url)))
        let placed
        // Which opening is threatened depends on the chosen pickup and the
        // surviving team. Look for a live opportunity across the authored starts.
        for (const zombie of [false, true]) {
            const participants = deliveryRoster([{name:'You', zombie, bot:false}], 8)
            for (const seed of [0, 0.4, 0.8]) {
                const game = new SwitchyardMatch(layout, () => seed, zombie ? 'carrier' : 'survivor', participants)
                for (let tick = 0; tick < 2700 && !game.result && !placed; tick++) {
                    game.step()
                    if (game.pursuit.order?.piece) placed = game.pursuit.order
                }
                if (placed) break
            }
            if (placed) break
        }
        assert.ok(placed, 'a bot reached and shoved without scripted player or furniture positions')
        assert.ok(placed.escort.hp && placed.guard.hp && placed.chaser.hp)
        const origin = layout.zombieAlarm.furniture[placed.piece.id].position
        assert.notDeepEqual([placed.piece.x, placed.piece.z], origin)
    })
}
