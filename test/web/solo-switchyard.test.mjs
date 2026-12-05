import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {runInNewContext} from 'node:vm'
import {portableSwitchyard, portableWorker} from '../../web/build-solo.mjs'
import {deliveryRoster, SwitchyardMatch} from '../../web/simulation/SwitchyardMatch.mjs'
import {fatigueLevel} from '../../www/assets/js/ZombieAlarmFatigue.js'

const www = new URL('../../www/', import.meta.url)
const layout = JSON.parse(await readFile(new URL('resources/map/switchyard.layout.json', www), 'utf8'))
const match = () => new SwitchyardMatch(layout, () => 0)
const soloRoster = () => deliveryRoster([{name:'You', zombie:false, bot:false}])

test('claw hits feed the Carrier; marked hits, Berserk speed and healing use the match clock', () => {
    const game = new SwitchyardMatch(layout, () => 0, 'carrier')
    const [me, scout] = game.players
    Object.assign(scout, {x:me.x, z:me.z + 95})
    const act = () => game.action(me, 'horde', {yaw:0})
    act()
    assert.equal(me.feed, 25)
    assert.deepEqual(game.snapshot().spotted, [{id:scout.id, seconds:5}])
    act()
    assert.equal(me.feed, 25, 'repeated marks cost nothing')
    game.step({yaw:0, fire:true})
    assert.equal(me.feed, 75)
    assert.deepEqual(game.snapshot().players[0].meal, {feed:50, health:0, marked:true})
    game.time += 0.41
    game.step({yaw:0, fire:true})
    assert.equal(me.feed, 100)
    assert.equal(me.meal.feed, 25, 'receipt reports only the gain below the cap')
    act()
    assert.equal(me.feed, 0)
    assert.equal(game.snapshot().players[0].berserkSeconds, 6)
    const z = me.z
    game.step({yaw:0, forward:1})
    const boosted = me.z - z
    game.time += 0.41
    me.hp = 171
    game.strike(me, scout)
    assert.deepEqual(me.meal, {feed:50, health:9, marked:true})
    assert.equal(me.hp, 180)
    act()
    assert.equal(me.feed, 50)
    game.time += 6
    const before = me.z
    game.step({yaw:0, forward:1})
    assert.ok(Math.abs(boosted - 1.25 * (me.z - before)) < 1e-6)
    assert.equal(game.snapshot().players[0].meal, null)
    assert.equal(game.snapshot().players[0].berserkSeconds, 0)
    assert.deepEqual(game.snapshot().spotted, [])
})

test('a Carrier needs a clear aimed target; the horde can track an existing mark through cover', () => {
    const game = new SwitchyardMatch(layout, () => 0, 'carrier')
    const [me, scout, ally] = game.players
    Object.assign(me, {x:450,z:760})
    Object.assign(scout, {x:450,z:945})
    const aim = (yaw = 0, pitch = 0) => game.action(me, 'horde', {yaw,pitch})
    aim()
    assert.equal(me.feed, 50)
    Object.assign(me, {x:820,z:480})
    Object.assign(scout, {x:820,z:700})
    aim(Math.PI)
    aim(0, 1)
    assert.equal(me.feed, 50)
    Object.assign(ally, {zombie:true, gun:null, feed:50, x:820,z:590})
    aim()
    assert.equal(me.feed, 50, 'an ally in the crosshair blocks acquisition')
    ally.x += 120
    game.action(ally, 'horde', {yaw:0})
    assert.equal(ally.feed, 50)
    aim()
    Object.assign(me, {x:450,z:760})
    Object.assign(scout, {x:450,z:945})
    assert.equal(game.snapshot().spotted[0].id, scout.id)
    const closer = {...scout, id:3, x:ally.x, z:ally.z+50, markedUntil:0}
    game.players.push(closer)
    game.bot(ally)
    assert.equal(closer.hp, 100)
    assert.deepEqual(game.routes.get(ally.id).goal, {x:scout.x,z:scout.z})
    me.hp = 1
    game.strike(scout, me)
    assert.deepEqual(game.snapshot().spotted, [])
    game.time += 4.1
    game.step()
    assert.equal(me.feed, 50)
    assert.deepEqual(game.snapshot().spotted, [])
})

test('an ordinary zombie can feed and go Berserk; a miss or friendly contact earns nothing', () => {
    const game = match()
    const [survivor, zombie, carrier] = game.players
    game.strike(carrier, Object.assign(zombie, {hp:1}))
    game.time += 2.1
    game.step()
    assert.equal(zombie.zombie, true)
    assert.equal(zombie.feed, 50)
    game.action(zombie, 'horde')
    assert.equal(zombie.feed, 50)
    for (const target of [null, carrier, survivor, survivor]) {
        game.time += 1
        game.strike(zombie, target)
        if (target !== survivor) assert.equal(zombie.feed, 50)
    }
    assert.equal(zombie.feed, 100)
    game.action(zombie, 'horde')
    assert.equal(zombie.feed, 0)
    assert.equal(game.snapshot().players[zombie.id].berserkSeconds, 6)
})

test('ten seconds of running exhaust a survivor; walking and resting recover at different rates', () => {
    const game = match(), me = game.players[0]
    const stamina = () => game.snapshot().players[0].stamina
    const move = (ticks, sprint) => {
        for (let i = 0; i < ticks; i++) game.step({forward:i % 2 ? -1 : 1, sprint})
    }
    const start = me.z
    game.step({forward:1, sprint:true})
    const restedSpeed = me.z - start
    move(299, true)
    assert.equal(stamina(), 0)
    const exhausted = me.z
    game.step({forward:1, sprint:true})
    assert.ok(Math.abs(me.z - exhausted - restedSpeed * 0.75) < 1e-8)
    move(30, false)
    assert.equal(stamina(), 10)
    for (let i = 0; i < 30; i++) game.step()
    assert.equal(stamina(), 40)
    Object.assign(me, {x:450, z:793})
    game.step({forward:1, sprint:true})
    assert.equal(me.z, 793, 'the wall stopped the attempted sprint')
    assert.equal(stamina(), 41)
    assert.deepEqual([60, 59, 26, 25].map(fatigueLevel), [null, 'tired', 'tired', 'exhausted'])
})

test('Panic restores stamina, protects it during the burst and respects its cooldown', () => {
    const game = match(), me = game.players[0]
    const run = ticks => {
        for (let i = 0; i < ticks; i++) game.step({forward:i % 2 ? -1 : 1, sprint:true})
    }
    run(90)
    assert.equal(game.snapshot().players[0].stamina, 70)
    game.action(me, 'panic')
    run(45)
    assert.equal(game.snapshot().players[0].stamina, 100)
    assert.equal(game.snapshot().players[0].panicActive, true)
    assert.equal(me.gun, 'pistol')
    run(60)
    const tired = game.snapshot().players[0].stamina
    assert.ok(tired < 100)
    game.action(me, 'panic')
    assert.equal(game.snapshot().players[0].stamina, tired)
    run(260)
    game.action(me, 'panic')
    assert.equal(game.snapshot().players[0].stamina, 100)
})

test('Carrier spawns with claws facing the yard and two survivor bots run the mission', () => {
    const game = new SwitchyardMatch(layout, () => 0, 'carrier')
    const [me, ...bots] = game.players
    assert.deepEqual([me.x, me.z], layout.spawns.attackers[0])
    assert.equal(me.yaw, layout.spawnRotations.attackers * Math.PI / 180)
    assert.equal(me.gun, null)
    assert.equal(me.zombie, true)
    assert.deepEqual(bots.map(p => p.zombie), [false, false])
    assert.equal(game.snapshot().players[0].stamina, undefined)
    const levels = new Set()
    for (let tick = 0; !game.result && tick < 2701; tick++) {
        game.step()
        for (const bot of game.snapshot().players.slice(1)) levels.add(fatigueLevel(bot.stamina))
    }
    assert.ok(levels.has('tired') && levels.has('exhausted'))
    assert.equal(game.result, 'Survivors escaped')
})

test('the human Carrier can turn a survivor bot and win with claws', () => {
    const game = new SwitchyardMatch(layout, () => 0, 'carrier')
    const [me, scout, porter] = game.players
    Object.assign(scout, {x:me.x, z:me.z + 95, hp:24})
    game.step({yaw:0, fire:true})
    assert.equal(scout.hp, 0)
    assert.equal(game.result, null)
    for (let i = 0; i < 62; i++) game.step()
    assert.ok(scout.zombie && scout.hp > 0)
    Object.assign(porter, {x:me.x, z:me.z + 95, hp:24})
    game.step({yaw:0, fire:true})
    assert.equal(game.result, 'Horde overran the yard')
})

test('the portable game includes the current published map and simulation', async () => {
    const actual = await readFile(new URL('switchyard.html', www), 'utf8')
    assert.ok(actual.replaceAll('\r\n', '\n') === await portableSwitchyard(), 'Regenerate www/switchyard.html with node web/build-solo.mjs')
})

test('the bundled classic worker plays both maps and releases held controls on pause', async () => {
    let tick, frame
    const self = {}
    runInNewContext(await portableWorker(), {
        self, postMessage: data => {frame = structuredClone(data)},
        setInterval: fn => {tick = fn; return 1}, clearInterval: () => {tick = null},
    })
    const send = data => self.onmessage({data})
    for (const map of ['switchyard', 'infirmary']) {
        const published = JSON.parse(await readFile(new URL('resources/map/' + map + '.layout.json', www), 'utf8'))
        send({kind:'start', layout:published, role:map === 'switchyard' ? 'carrier' : 'survivor'})
        assert.equal(frame.objective.kind, published.zombieAlarm.objectives[0].kind)
        assert.equal(frame.players[0].zombie, map === 'switchyard')
        assert.deepEqual(frame.furniture.map(p => [p.x,p.z]), published.zombieAlarm.furniture.map(p => p.position))
        send({kind:'input', input:{yaw:0, forward:1, use:true}})
        const before = frame.players[0].z
        tick()
        const moved = frame.players[0].z
        assert.notEqual(moved, before)
        send({kind:'pause'})
        assert.equal(tick, null)
        send({kind:'resume'})
        tick()
        assert.equal(frame.players[0].z, moved)
    }
})

test('Scout can complete each authored fuse route with the Carrier hunting', () => {
    for (const random of [0, 0.4, 0.8]) {
        const round = new SwitchyardMatch(layout, () => random)
        const stages = new Set()
        for (let i = 0; !round.result && i < 2800; i++) {
            round.step()
            stages.add(round.objective()?.label)
        }
        assert.equal(round.result, 'Survivors escaped')
        for (const objective of layout.zombieAlarm.objectives) assert.ok(stages.has(objective.label))
        assert.ok(round.players[1].shots > 0)
    }
})

test('the human can play the whole mission via movement and use inputs', () => {
    const round = match(), player = round.players[0]
    let recovered = false, installed = false
    for (let i = 0; !round.result && i < 2701; i++) {
        const goal = round.objective()
        const waypoint = round.nav.waypoint(player, goal)
        const yaw = Math.atan2(waypoint.x - player.x, waypoint.z - player.z)
        round.step({yaw, forward:1, sprint:true})
        const owned = round.holder === player.id
        round.action(player, 'use')
        recovered ||= round.holder === player.id
        installed ||= owned && round.stage === 1
    }
    assert.ok(recovered && installed, 'The human carried and installed the fuse')
    assert.equal(round.result, 'Survivors escaped')
})

test('a player can push the workshop cabinet into the doorway and stall the chaser', () => {
    const round = new SwitchyardMatch(layout, () => 0, 'survivor', soloRoster())
    const [human] = round.players
    const [cabinet] = round.nav.furniture
    const [doorX, doorZ] = layout.zombieAlarm.furniture[0].barricadePosition
    const inside = {x:doorX, z:doorZ - 110}, outside = {x:doorX, z:doorZ + 130}
    assert.ok(round.nav.clear(inside, outside), 'the workshop shortcut starts open')
    Object.assign(human, round.cargo)
    round.action(human, 'use')
    assert.equal(round.holder, human.id)
    Object.assign(human, {x:cabinet.x, z:cabinet.z - 130})
    for (let tick = 0; tick < 70 && cabinet.z < doorZ; tick++) round.step({yaw:0, forward:1, use:true})
    assert.deepEqual([cabinet.x, cabinet.z], [doorX, doorZ])
    assert.equal(round.nav.clear(inside, outside), false)
    assert.ok(round.nav.path(inside, outside).length > 2, 'the other route is still open')

    const {chaser} = round.pursuit.order
    Object.assign(chaser, outside)
    for (let tick = 0; tick < 24 && !round.pursuit.order.contact; tick++) round.step()
    assert.ok(round.pursuit.order.contact, 'the chase stalls on physical contact with the player barricade')
    const stopped = chaser.z
    for (let tick = 0; tick < 10; tick++) round.step()
    assert.equal(chaser.z, stopped)
    assert.equal(round.holder, human.id)
})

test('Scout moves to cover the human fuse carrier and fires at the nearer threat to them', () => {
    const round = new SwitchyardMatch(layout, () => 0, 'survivor', soloRoster())
    const [human, scout, nearScout, nearCarrier] = round.players
    round.time = 5
    Object.assign(human, round.cargo)
    round.action(human, 'use')
    assert.equal(round.holder, human.id)
    Object.assign(human, {x:1300, z:535})
    Object.assign(scout, {x:860, z:450})
    Object.assign(nearScout, {x:660, z:455})
    Object.assign(nearCarrier, {x:1480, z:560})
    assert.ok(round.nearby(scout, nearScout, 880) && round.nearby(scout, nearCarrier, 880))
    round.step()
    const hit = round.events.find(event => event.kind === 'hit' && event.actor === scout.id)
    assert.equal(hit?.target, nearCarrier.id)
    assert.ok(scout.x > 860, 'Scout closes the gap to the carrier while covering them')
    assert.equal(round.holder, human.id)
})

test('Scout can collect, load and fire one- and five-round drops from the solo starting roster', () => {
    for (const rounds of [1, 5]) {
        const round = new SwitchyardMatch(layout, () => 0, 'survivor', soloRoster())
        const [human, scout, carrier] = round.players
        scout.ammo = scout.reserve = 0
        round.action(human, 'unload')
        round.action(human, 'drop' + rounds)
        assert.equal(human.reserve, 24 - rounds)
        assert.equal(human.ammo, 0)
        for (let i = 0; i < 85; i++) round.step()
        assert.equal(round.supplies.some(s => s.kind === 'loose'), false)
        assert.equal(scout.ammo, rounds)
        assert.equal(scout.reserve, 0)
        Object.assign(carrier, {x:scout.x, z:scout.z + 110})
        round.step()
        assert.equal(scout.ammo, rounds - 1)
        assert.ok(carrier.hp < 180)
    }
})

test('Scout can pick up a nearby ammo drop while carrying the fuse', () => {
    const round = new SwitchyardMatch(layout, () => 0, 'survivor', soloRoster())
    const [human, scout] = round.players
    Object.assign(scout, round.cargo, {ammo:0, reserve:0})
    round.action(scout, 'use')
    assert.equal(round.holder, scout.id)
    Object.assign(human, {x:scout.x + 120, z:scout.z})
    round.action(human, 'drop1')
    round.step()
    assert.equal(scout.reserve, 1)
    assert.equal(round.supplies.some(s => s.kind === 'loose'), false)
    assert.equal(round.holder, scout.id)
})

test('a fourth starting player adds a supply cache use even when the added player is a bot', () => {
    for (const [players, uses] of [[3, 1], [4, 2]]) {
        const round = new SwitchyardMatch(layout, () => 0, 'survivor', soloRoster().slice(0, players))
        assert.ok(round.supplies.every(s => s.uses === uses))
        const cache = round.supplies.find(s => s.kind === 'ammo')
        const [human, scout] = round.players
        for (const actor of [human, scout]) Object.assign(actor, {x:cache.x, y:cache.y, z:cache.z})
        assert.equal(round.take(human, cache), true)
        assert.equal(human.reserve, 24)
        assert.equal(round.take(scout, cache), uses === 2)
        assert.equal(scout.reserve, uses === 2 ? 24 : 12)
        assert.equal(round.supplies.includes(cache), false)
        assert.equal(round.take(human, cache), false)
    }
})

test('a slain fuse carrier drops the item and respawns on the horde side', () => {
    const round = match(), [human, scout, carrier] = round.players
    Object.assign(human, round.cargo)
    round.action(human, 'use')
    assert.equal(round.holder, human.id)
    human.hp = 1
    round.strike(carrier, human)
    assert.equal(round.holder, null)
    assert.deepEqual(round.cargo, {x:human.x,z:human.z})
    for (let i = 0; i < 62; i++) round.step()
    assert.equal(human.zombie, true)
    assert.equal(round.snapshot().players[0].stamina, undefined)
    assert.equal(human.gun, null)
    scout.hp = 1
    round.strike(human, scout)
    assert.equal(round.result, 'Horde overran the yard')
})

test('walls block movement and shots, and running out of time ends the round', () => {
    const round = match(), [human, , carrier] = round.players
    Object.assign(human, {x:450, z:760})
    Object.assign(carrier, {x:450, z:945})
    round.step({forward:1,yaw:0,fire:true})
    assert.equal(carrier.hp, 180)
    for (let i = 0; i < 50; i++) round.step({forward:1,yaw:0})
    assert.ok(human.z < 820)
    round.time = 89.99
    round.step()
    assert.equal(round.result, 'Time expired — horde wins')
    const end = round.snapshot()
    round.step({forward:1})
    assert.deepEqual(round.snapshot(), end)
})
