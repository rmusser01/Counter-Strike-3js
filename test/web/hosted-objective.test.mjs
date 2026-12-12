import assert from 'node:assert/strict'
import {on, once} from 'node:events'
import {copyFile, mkdir, mkdtemp, readFile, readdir, rm, symlink, writeFile} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join as joinPath} from 'node:path'
import {test} from 'node:test'
import {fileURLToPath} from 'node:url'
import {openLobby, socketEvent} from './lobby-fixture.mjs'

async function joinObjective(join, path, map, signal) {
    const socket = join(path, ['objective-js', 'lobby-map'])
    const messages = on(socket, 'message', {signal, close: ['close']})
    async function next(kind, check = () => true) {
        for (;;) {
            const {value, done} = await messages.next()
            assert.equal(done, false, 'Match socket closed while waiting for ' + kind)
            const [event] = value
            if (typeof event.data !== 'string' || !event.data.startsWith('{')) continue
            const packet = JSON.parse(event.data)
            if (packet.kind === kind && check(packet)) return packet
        }
    }
    assert.equal((await socketEvent(socket, 'message')).data, 'MAP ' + map)
    assert.equal(socket.protocol, 'objective-js')
    socket.send('login-map ' + map + ' auto')
    return {socket, next, send: packet => socket.send(JSON.stringify(packet))}
}

async function hostObjective(t, settings, overrides = {}) {
    const directory = await mkdtemp(joinPath(tmpdir(), 'hosted-objective-'))
    t.after(() => rm(directory, {recursive: true, force: true}))
    const config = joinPath(directory, 'settings.json')
    await writeFile(config, JSON.stringify({freeze_time_sec: 0, round_end_cool_down_sec: 0, ...settings}))
    return openLobby(t, {PLAYERS: '2', GAME_CONFIG: config, ...overrides})
}

for (const map of ['switchyard', 'infirmary']) {
    test('two Objective clients share inputs, bots and round resets on ' + map, {timeout: 20000}, async t => {
        const {join} = await hostObjective(t, {max_rounds: 3, round_time_ms: 900, zombie_alarm_spawn_seed: 34871})
        const path = '/play/zombie-alarm/objective/' + map
        const a = await joinObjective(join, path, map, t.signal)
        const otherMap = map === 'switchyard' ? 'infirmary' : 'switchyard'
        assert.equal((await socketEvent(join('/play/zombie-alarm/objective/' + otherMap), 'close')).code, 1013)
        const b = await joinObjective(join, path + '/volunteer', map, t.signal)
        const clients = [a, b]
        const closed = clients.map(({socket}) => once(socket, 'close', {signal: t.signal}))
        const [aId, bId] = await Promise.all(clients.map(async client => (await client.next('start')).playerId))
        assert.notEqual(aId, bId)
        const [initial, other] = await Promise.all(clients.map(client => client.next('snapshot')))
        assert.deepEqual(initial.state.supplies, other.state.supplies)
        assert.deepEqual(initial.state.objective, other.state.objective)
        const {players} = initial.state
        assert.equal(players[aId].zombie, false)
        assert.equal(players[bId].carrier, true)
        assert.ok(players.filter(p => p.bot && p.zombie).length >= 2)
        assert.ok(players.some(p => p.bot && !p.zombie))
        a.send({kind: 'input', playerId: bId, input: {forward: 1, yaw: 0}})
        b.send({kind: 'input', playerId: aId, input: {right: 1, yaw: 0}})
        a.send({kind: 'action', action: 'panic'})
        const moved = ({state}) => state.players[aId].z > players[aId].z + 10
            && state.players[bId].x > players[bId].x + 10 && state.players[aId].panicActive
        for (const {state} of await Promise.all(clients.map(client => client.next('snapshot', moved)))) {
            assert.equal(state.players[aId].x, players[aId].x)
            assert.equal(state.players[bId].z, players[bId].z)
            assert.ok(state.players.some(p => p.bot && (p.x !== players[p.id].x || p.z !== players[p.id].z)))
        }
        const rounds = [initial.state]
        for (const round of [2, 3]) {
            const [first, second] = await Promise.all(clients.map(client => client.next('snapshot', p => p.state.round === round)))
            assert.deepEqual(first.state.supplies, second.state.supplies)
            assert.deepEqual(first.state.objective, second.state.objective)
            rounds.push(first.state)
        }
        for (const index of rounds[0].supplies.keys()) {
            assert.equal(new Set(rounds.map(frame => JSON.stringify([frame.supplies[index].x, frame.supplies[index].z]))).size, 3)
        }
        assert.equal(rounds[0].supplies.length, 5)
        if (map === 'switchyard') {
            assert.equal(new Set(rounds.map(frame => JSON.stringify([frame.objective.x, frame.objective.z]))).size, 3)
        }
        await Promise.all(clients.map(client => client.next('snapshot', p => p.state.round === 3 && p.state.result)))
        for (const [event] of await Promise.all(closed)) assert.equal(event.reason, 'Match finished. Join again to play.')
        const solo = await joinObjective(join, path + '/solo/zombies', map, t.signal)
        const {playerId} = await solo.next('start')
        const {state} = await solo.next('snapshot')
        assert.ok(state.players[playerId].carrier)
        assert.ok(state.players.some(p => p.bot && !p.zombie))
        const sites = frame => frame.supplies.map(({x, z}) => [x, z])
        assert.deepEqual(sites(state), sites(initial.state), 'the configured seed replays the starting sites')
        assert.deepEqual(state.objective, initial.state.objective)
        const soloClosed = socketEvent(solo.socket, 'close')
        solo.socket.close()
        await soloClosed
    })
}

test('pinned Objective routes keep team voice private and release the match after disconnect', {timeout: 12000}, async t => {
    const map = 'infirmary'
    const {join} = await hostObjective(t, {}, {PLAYERS: '3', ZOMBIE_ALARM_OBJECTIVE_MAP: map})
    const path = '/play/zombie-alarm/objective'
    const clients = []
    for (const suffix of ['', '', '/volunteer']) clients.push(await joinObjective(join, path + suffix, map, t.signal))
    const ids = await Promise.all(clients.map(async client => (await client.next('start')).playerId))
    const received = [[], [], []]
    clients.forEach(({socket}, i) => {
        socket.binaryType = 'arraybuffer'
        socket.addEventListener('message', ({data}) => { if (typeof data !== 'string') received[i].push(Buffer.from(data)) })
    })
    const frame = Buffer.alloc(770, 42)
    frame.writeUInt16LE(1)
    clients[0].socket.send(frame) // A survivor cannot send to the horde channel.
    frame.writeUInt16LE(0)
    clients[0].socket.send(frame)
    await clients[1].next('snapshot', () => received[1].length > 0)
    assert.deepEqual(received.map(frames => frames.length), [0, 1, 0])
    assert.equal(received[1][0].readUInt16LE(), ids[0])
    const closes = clients.map(({socket}) => socketEvent(socket, 'close'))
    clients[1].socket.close()
    const ended = await Promise.all(closes)
    assert.equal(ended[0].reason, 'A player left the match.')
    assert.equal(ended[2].reason, 'A player left the match.')
    const solo = await joinObjective(join, path + '/solo/survivors', map, t.signal)
    const {playerId} = await solo.next('start')
    assert.equal((await solo.next('snapshot')).state.players[playerId].zombie, false)
})

test('the lobby offers every ruleset and explicit objective map links', {timeout: 30000}, async t => {
    const {port, join} = await hostObjective(t, {})
    const manifest = await (await fetch('http://127.0.0.1:' + port + '/api/lobby')).json()
    assert.deepEqual(manifest.zombieAlarm.map(({id}) => id), ['survival', 'objective', 'hardcore'])
    assert.equal(manifest.counterStrike, true)
    assert.equal(manifest.hostageMap, 'depot')
    assert.deepEqual(manifest.objectiveMaps.map(({id}) => id), ['relay', 'switchyard', 'infirmary'])
    for (const {id} of manifest.objectiveMaps) {
        const base = '/play/zombie-alarm/objective'
        const permalink = base + '/' + id
        const path = id === manifest.zombieAlarm.find(variant => variant.id === 'objective').map ? base : permalink
        const first = await joinObjective(join, path, id, t.signal)
        const second = await joinObjective(join, permalink + '/volunteer', id, t.signal)
        const starts = await Promise.all([first, second].map(async client => (await client.next('start')).map))
        assert.deepEqual(starts, [id, id])
        const closed = [first, second].map(client => socketEvent(client.socket, 'close'))
        first.socket.close()
        await Promise.all(closed)
    }
})

test('an installed custom delivery map serves its own layout, queue, and simulation', {timeout: 20000}, async t => {
    const directory = await mkdtemp(joinPath(tmpdir(), 'custom-delivery-'))
    const source = fileURLToPath(new URL('../../', import.meta.url))
    const root = path => joinPath(directory, path)
    try {
        for (const dir of ['cli', 'www/assets/js', 'www/resources/map', 'www/resources/model', 'web/simulation']) await mkdir(root(dir), {recursive: true})
        const simulation = await readdir(joinPath(source, 'web/simulation'))
        const runtime = await readdir(joinPath(source, 'web'))
        const datasets = await readdir(joinPath(source, 'www/resources'))
        const modules = ['cli/generateNavmesh.mjs', 'www/resources/model/player-hitboxes.json',
            'www/assets/js/Enums.js', 'www/assets/js/MapLayoutFormat.js', 'www/assets/js/MapMakerLayout.js',
            ...datasets.filter(name => name.endsWith('.json')).map(name => 'www/resources/' + name),
            ...runtime.filter(name => name.endsWith('.mjs')).map(name => 'web/' + name),
            ...simulation.map(name => 'web/simulation/' + name)]
        for (const path of modules) await copyFile(joinPath(source, path), root(path))
        await symlink(joinPath(source, 'web/node_modules'), root('web/node_modules'), 'junction')
        const custom = JSON.parse(await readFile(joinPath(source, 'www/resources/map/switchyard.layout.json'), 'utf8'))
        custom.title = 'Warehouse North'
        const map = 'warehouse-north'
        await writeFile(root('www/resources/map/' + map + '.layout.json'), JSON.stringify(custom))
        const {port, join} = await openLobby(t, {GAME_MAP: map, ZOMBIE_ALARM_OBJECTIVE_MAP: map, PLAYERS: '2'}, directory)
        const site = 'http://127.0.0.1:' + port
        const lobby = await (await fetch(site + '/api/lobby')).json()
        assert.deepEqual(lobby.objectiveMaps.map(m => [m.id, m.title, m.delivery]), [[map, custom.title, true]])
        assert.deepEqual(await (await fetch(site + '/resources/map/' + map + '.layout.json')).json(), custom)
        const client = await joinObjective(join, '/play/zombie-alarm/objective/' + map + '/solo/survivors', map, t.signal)
        const start = await client.next('start')
        const {state} = await client.next('snapshot')
        assert.equal(start.map, map)
        assert.equal(state.mode, 'zombie-alarm-objective')
        assert.equal(state.objective.kind, 'deliver')
        assert.equal(state.players[start.playerId].zombie, false)
        assert.ok(state.players.some(p => p.bot && p.zombie))
    } finally {
        // The child releases its working directory in the fixture shutdown hook.
        t.after(() => rm(directory, {recursive: true, force: true}))
    }
})
