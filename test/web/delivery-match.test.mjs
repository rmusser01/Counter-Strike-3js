import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import test from 'node:test'
import {deliveryRoster, objectiveSpawnPicker, SwitchyardMatch} from '../../web/simulation/SwitchyardMatch.mjs'

for (const map of ['switchyard', 'infirmary']) {
    const layout = JSON.parse(await readFile(new URL('../../www/resources/map/' + map + '.layout.json', import.meta.url)))

    test(map + ' survivor bots navigate from spawn through all three objective stages', () => {
        const roster = deliveryRoster([{name:'You', zombie:true, bot:false}])
        const game = new SwitchyardMatch(layout, () => 0, 'carrier', roster)
        const stages = new Set()
        let pickedUp = false
        while (!game.result) {
            stages.add(game.stage)
            game.step()
            pickedUp ||= game.holder !== null
        }
        assert.equal(pickedUp, true)
        assert.deepEqual([...stages], [0, 1, 2])
        assert.equal(game.result, 'Survivors escaped')
    })

    test(map + ' plays its authored delivery stage and hands the item to a living teammate', () => {
        const game = new SwitchyardMatch(layout, () => 0)
        const [giver, receiver, zombie] = game.players
        const delivery = layout.zombieAlarm.objectives.find(stage => stage.kind === 'deliver')
        while (game.objective().kind !== 'deliver') {
            const {x, z} = game.objective()
            Object.assign(giver, {x, z})
            assert.equal(game.useObjective(giver), true)
            assert.equal(game.holder, null)
        }
        assert.equal(game.objective().item, delivery.item)
        assert.deepEqual([game.objective().x, game.objective().z], delivery.pickup)
        Object.assign(giver, game.cargo)
        assert.equal(game.useObjective(giver), true)
        game.step()
        assert.equal(game.handoff(giver, zombie), false)
        assert.equal(game.handoff(giver, receiver), false)
        Object.assign(receiver, {x:giver.x, z:giver.z + 80})
        game.action(giver, 'dropCargo', {yaw:0})
        assert.equal(game.holder, receiver.id)
        assert.equal(game.handoff(receiver, giver), false)
        const station = game.objective()
        Object.assign(receiver, {x:station.x, z:station.z})
        assert.equal(game.useObjective(receiver), true)
        assert.equal(game.holder, null)
        while (!game.result) {
            const {x, z} = game.objective()
            Object.assign(receiver, {x, z})
            assert.equal(game.useObjective(receiver), true)
        }
        assert.equal(game.result, 'Survivors escaped')
    })

    test(map + ' shuffles each item across rounds, including between shuffled sets', () => {
        const choose = objectiveSpawnPicker(() => 0.4)
        const samples = Array.from({length:6}, () => {
            const game = new SwitchyardMatch(layout, Math.random, 'survivor', undefined, choose)
            return [game.cargo, ...game.supplies].map(p => p.x + ',' + p.z)
        })
        for (let i = 0; i < samples[0].length; i++) {
            for (const start of [0, 3]) assert.equal(new Set(samples.slice(start, start + 3).map(row => row[i])).size, 3)
            assert.notEqual(samples[2][i], samples[3][i])
        }
    })
}

test('host seats keep independent inputs, team-private marks and control after conversion', async () => {
    const layout = JSON.parse(await readFile(new URL('../../www/resources/map/switchyard.layout.json', import.meta.url)))
    const roster = deliveryRoster([{name:'A', zombie:true, bot:false}, {name:'B', zombie:false, bot:false}])
    assert.equal(roster.filter(p => p.bot && p.zombie).length, 2)
    assert.ok(roster.some(p => p.bot && !p.zombie))
    const game = new SwitchyardMatch(layout, () => 0, 'carrier', roster)
    const [a,b] = game.players
    const origin = [a.x, b.x]
    game.step(new Map([[1, {forward:1, yaw:Math.PI / 2}]]))
    assert.equal(a.x, origin[0])
    assert.ok(b.x > origin[1])
    Object.assign(b, {x:a.x, z:a.z + 90})
    game.action(a, 'horde', {yaw:0})
    assert.equal(game.snapshot(a.id).spotted[0].id, b.id)
    assert.deepEqual(game.snapshot(b.id).spotted, [])
    b.hp = 1
    game.strike(a, b)
    game.time += 2.1
    game.step()
    assert.equal(b.zombie, true)
    assert.equal(b.bot, false)
    assert.equal(deliveryRoster(Array.from({length:20}, (_, i) => ({bot:false,zombie:i===0,name:String(i)})), 20).length, 20)
})

test('a living delivery carrier turns in place after a Carrier wound and leaves the item for a teammate', async () => {
    const layout = JSON.parse(await readFile(new URL('../../www/resources/map/switchyard.layout.json', import.meta.url)))
    const game = new SwitchyardMatch(layout, () => 0, 'carrier')
    const [zombie, holder] = game.players
    Object.assign(holder, game.cargo)
    assert.equal(game.useObjective(holder), true)
    const start = {x:holder.x, z:holder.z}
    game.strike(zombie, holder)
    game.action(zombie, 'panic')
    assert.equal(zombie.feed, 50)
    game.action(zombie, 'panic')
    assert.equal(zombie.feed, 50, 'a second lunge must wait for the cooldown')
    game.time = 12
    game.step()
    assert.equal(holder.zombie, true)
    assert.equal(game.holder, null)
    assert.deepEqual(game.cargo, start)
    assert.equal(holder.x, start.x)
    assert.equal(holder.z, start.z)
})
