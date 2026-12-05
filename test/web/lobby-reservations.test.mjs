import assert from 'node:assert/strict'
import {spawnSync} from 'node:child_process'
import {randomUUID} from 'node:crypto'
import {once} from 'node:events'
import {rm, writeFile} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join as joinPath} from 'node:path'
import {test} from 'node:test'
import {setTimeout as delay} from 'node:timers/promises'
import {fileURLToPath} from 'node:url'
import {matchEvent, openLobby, socketEvent} from './lobby-fixture.mjs'

test('a host that exits before listening releases its fixture and reports the startup error', async t => {
    await assert.rejects(openLobby(t, {PLAYERS: '1'}), /PLAYERS must be an integer between 2 and 20/)
})

test('unknown and empty rotation entries stop the host before it opens a lobby', () => {
    for (const map of ['unknown-rotation-test-map', '', '../depot']) {
        const host = spawnSync(process.execPath, [...process.execArgv, 'web/server.mjs'], {
            cwd: fileURLToPath(new URL('../../', import.meta.url)),
            env: {...process.env, GAME_MAP_ROTATION: 'depot,' + map},
            encoding: 'utf8', windowsHide: true, timeout: 4000,
        })
        assert.equal(host.status, 1)
        assert.ok(host.stderr.includes("Unknown map '" + map + "'"))
    }
})

test('a slow solo browser receives round events and can aim while a pose awaits acknowledgement', {timeout: 45000}, async (t) => {
    const config = joinPath(tmpdir(), 'practice-pacing-' + randomUUID() + '.json')
    await writeFile(config, JSON.stringify({freeze_time_sec: 1}))
    t.after(() => rm(config, {force: true}))
    const {join} = await openLobby(t, {PLAYERS: '20', PRACTICE_CONFIG: config})
    const socket = join('/play/practice/defenders', ['frame-pacing', 'lobby-map'])
    assert.equal((await socketEvent(socket, 'message')).data, 'MAP default')
    assert.equal(socket.protocol, 'frame-pacing')
    let poses = 0
    const advanced = Promise.withResolvers()
    const aimed = Promise.withResolvers()
    const resumed = Promise.withResolvers()
    socket.onmessage = ({data}) => {
        if (data.startsWith('{')) {
            const state = JSON.parse(data)
            if (state.events.some(event => event.code === 4)) advanced.resolve(state)
            if (state.players.some(player => !player.isBot && player.look.horizontal === 79)) aimed.resolve()
            if (state.events.length === 0) {
                poses++
                if (poses === 2) resumed.resolve(state)
            }
        }
    }
    socket.send('login auto')
    const roundStart = await matchEvent(socket, advanced.promise)
    assert.equal(poses, 1)
    assert(roundStart.elapsedTicks > 1)
    // Fire to publish an event-bearing pose immediately, even with the display acknowledgement held.
    socket.send('look 79 0|attack')
    await matchEvent(socket, aimed.promise)
    assert.equal(poses, 1)
    socket.send('POSE')
    const state = await matchEvent(socket, resumed.promise)
    assert.equal(state.players.filter(player => player.isBot).length, 19)
    assert.equal(state.players.find(player => !player.isBot).look.horizontal, 79)
})

test('a slow Zombie-Alarm browser can hold a direction, fire once and release between samples', {timeout: 45000}, async (t) => {
    const config = joinPath(tmpdir(), 'alarm-movement-' + randomUUID() + '.json')
    await writeFile(config, JSON.stringify({freeze_time_sec: 1, randomize_spawn_position: false}))
    t.after(() => rm(config, {force: true}))
    const {join} = await openLobby(t, {PLAYERS: '20', GAME_CONFIG: config})
    const socket = join('/play/zombie-alarm/survival/solo/survivors', ['frame-pacing-v2', 'frame-pacing'], {perMessageDeflate: true})
    assert.equal((await socketEvent(socket, 'message')).data, 'MAP default')
    assert.match(socket.extensions, /permessage-deflate/)
    let compressed = 0
    const receiver = socket._receiver
    const decompress = receiver.decompress.bind(receiver)
    receiver.decompress = (...args) => {
        compressed++
        return decompress(...args)
    }
    const start = Promise.withResolvers()
    let player, tick = 0, largestSnapshot = 0
    socket.onmessage = ({data}) => {
        if (!data.startsWith('{')) return
        const state = JSON.parse(data)
        if (state.players.length !== 20) return
        largestSnapshot = Math.max(largestSnapshot, data.length)
        tick += state.elapsedTicks
        player = state.players.find(p => !p.isBot)
        if (state.events.some(event => event.code === 4)) start.resolve()
        if (!state.events.length) socket.send('POSE')
    }
    const advance = async count => {
        const until = tick + count
        while (tick < until) {
            assert.equal(socket.readyState, WebSocket.OPEN)
            await delay(5, undefined, {signal: t.signal})
        }
    }
    socket.send('login auto')
    await matchEvent(socket, start.promise)
    await advance(10)
    const initial = player
    socket.send('look 0 0|forward|attack')
    await advance(25)
    socket.send('')
    await advance(5)
    const stopped = player.position
    assert(stopped.z - initial.position.z > 40, 'distance with Forward held for 25 ticks: ' + (stopped.z - initial.position.z))
    assert.equal(player.ammo, initial.ammo - 1)
    await advance(12)
    assert.deepEqual(player.position, stopped)
    socket.send('look 180 0|forward')
    await advance(90)
    const expired = player.position
    assert(expired.z < stopped.z - 40)
    await advance(12)
    assert.deepEqual(player.position, expired, 'movement expires when the browser stops sending samples')
    assert.equal(socket.protocol, 'frame-pacing-v2')
    assert(largestSnapshot > 4096)
    assert.equal(compressed, 0, 'paced local snapshots bypass compression even when negotiated')
    t.diagnostic(`Forward moved ${stopped.z - initial.position.z} map units across the 25-tick sample interval`)
})

test('team voice attributes the speaker and excludes opponents and legacy clients', {timeout: 30000}, async (t) => {
    const {join, ready} = await openLobby(t, {GAME_MAP: 'depot', PLAYERS: '5'})
    const clients = []
    for (let i = 0; i < 5; i++) {
        const client = {socket: join('/play/competitive', i === 4 ? 'lobby-map' : 'team-voice'), audio: []}
        client.socket.binaryType = 'arraybuffer'
        const playing = Promise.withResolvers()
        client.playing = playing.promise
        client.socket.onmessage = ({data}) => {
            if (typeof data !== 'string') {
                client.audio.push(Buffer.from(data))
            } else if (data.startsWith('{')) {
                const state = JSON.parse(data)
                const start = state.events.find((event) => event.code === 6)
                if (start) client.player = start.data.player
                if (state.players.length === 5) playing.resolve()
            }
        }
        await ready(client.socket, 'login-map depot auto')
        clients.push(client)
    }
    await Promise.all(clients.map((client) => matchEvent(client.socket, client.playing)))
    const [sender, , listener] = clients
    assert.equal(sender.player.isAttacker, listener.player.isAttacker)
    assert.equal(sender.player.isAttacker, clients[4].player.isAttacker)
    const frame = Buffer.alloc(770, 19)
    frame.writeUInt16LE(Number(!sender.player.isAttacker))
    sender.socket.send(frame) // Outdated side after a team change.
    sender.socket.send(frame.subarray(0, 768))
    frame.writeUInt16LE(Number(sender.player.isAttacker))
    sender.socket.send(frame)
    const timeout = AbortSignal.timeout(3000)
    while (!listener.audio.length) await delay(10, undefined, {signal: timeout})
    await delay(80)
    assert.deepEqual(clients.map((client) => client.audio.length), [0, 0, 1, 0, 0])
    assert.equal(listener.audio[0].readUInt16LE(), sender.player.id)
    assert.deepEqual(listener.audio[0].subarray(2), frame.subarray(2))
})

test('solo and multiplayer lobby reservations exclude each other', {timeout: 15000}, async (t) => {
    const {join, ready} = await openLobby(t)
    const soloRoutes = [
        ['/play/solo', 'login invalid'],
        ['/play/practice/attackers', 'login invalid'],
        ['/play/practice/defenders', 'login invalid'],
        ['/play/deathmatch', 'login auto'],
    ]
    for (const [path, invalidLogin] of soloRoutes) {
        const pendingSolo = join(path)
        await socketEvent(pendingSolo, 'open')
        assert.equal((await socketEvent(join('/play'), 'close')).code, 1013)
        assert.equal((await socketEvent(join(path), 'close')).code, 1013)
        assert.equal((await socketEvent(join('/play/practice/defenders'), 'close')).code, 1013)
        const soloClose = socketEvent(pendingSolo, 'close')
        pendingSolo.send(invalidLogin)
        assert.equal((await soloClose).code, 1008)
    }

    const firstHuman = join('/play')
    assert.match(await ready(firstHuman), /^LOBBY .*1\/3/)
    for (const [path] of soloRoutes) {
        assert.equal((await socketEvent(join(path), 'close')).code, 1013)
    }
    assert.match(await ready(join('/play')), /^LOBBY .*2\/3/)
})

test('clients share the reserved map across matches and wraparound', {timeout: 90000}, async (t) => {
    const config = joinPath(tmpdir(), 'cs-rotation-' + randomUUID() + '.json')
    t.after(() => rm(config, {force: true}))
    const {join} = await openLobby(t, {
        GAME_MAP_ROTATION: 'depot, default', GAME_CONFIG: config, HOSTAGE_CONFIG: config, PLAYERS: '2',
    })
    async function reserve(path, map) {
        const socket = join(path, 'lobby-map')
        assert.equal((await socketEvent(socket, 'message')).data, 'MAP ' + map)
        return socket
    }
    const login = (map) => map === 'default' ? 'login auto' : 'login-map ' + map + ' auto'
    async function play(path, map) {
        const sockets = await Promise.all([reserve(path, map), reserve(path, map)])
        const starts = []
        const finishes = []
        const closed = sockets.map((socket, i) => {
            socket.onmessage = ({data}) => {
                if (data.startsWith('LOBBY ')) return
                for (const event of JSON.parse(data).events) {
                    if (event.code === 6) starts[i] = event.data
                    if (event.code === 1) finishes[i] = true
                }
            }
            const close = once(socket, 'close', {signal: AbortSignal.timeout(20000)})
            socket.send(login(map))
            return close
        })
        for (const [event] of await Promise.all(closed)) {
            assert.equal(event.reason, 'Match finished. Join again to play.')
        }
        assert.deepEqual(starts.map((start) => start.map), [map, map])
        assert.equal(new Set(starts.map((start) => start.playerId)).size, 2)
        assert.deepEqual(finishes, [true, true])
    }

    // A missing rules file forces a pre-game failure. Retrying must use the same entry.
    const failed = await Promise.all([reserve('/play', 'depot'), reserve('/play', 'depot')])
    await Promise.all(failed.map((socket) => {
        const close = socketEvent(socket, 'close')
        socket.send(login('depot'))
        return close.then((event) => assert.equal(event.reason, 'The game server stopped. Try again.'))
    }))
    await writeFile(config, JSON.stringify({max_rounds: 1, round_time_ms: 500, freeze_time_sec: 0, round_end_cool_down_sec: 0}))
    await play('/play', 'depot')
    for (const path of ['/play/solo', '/play/practice/defenders', '/play/deathmatch']) {
        const socket = await reserve(path, 'default')
        const closed = socketEvent(socket, 'close')
        socket.close()
        await closed
    }
    await play('/play/hostage', 'depot')
    await play('/play', 'default')
    await play('/play', 'depot')
})

test('Hostage Rescue requires the depot map and reserves its own multiplayer route', {timeout: 15000}, async (t) => {
    const {join, ready, port} = await openLobby(t)
    const manifest = await fetch('http://127.0.0.1:' + port + '/api/lobby')
    const {players, hostageMap, deathmatchMap} = await manifest.json()
    assert.deepEqual({players, hostageMap, deathmatchMap}, {players: 3, hostageMap: 'depot', deathmatchMap: 'depot'})

    const wrongMap = join('/play/hostage')
    await socketEvent(wrongMap, 'open')
    const wrongMapClose = socketEvent(wrongMap, 'close')
    wrongMap.send('login auto')
    assert.equal((await wrongMapClose).code, 1008)

    const infection = join('/play')
    assert.match(await ready(infection), /^LOBBY .*1\/3/)
    assert.equal((await socketEvent(join('/play/hostage'), 'close')).code, 1013)
    const infectionClose = socketEvent(infection, 'close')
    infection.close()
    await infectionClose

    assert.match(await ready(join('/play/hostage'), 'login-map depot auto'), /^LOBBY .*1\/3/)
    assert.equal((await socketEvent(join('/play'), 'close')).code, 1013)
    assert.equal((await socketEvent(join('/play/practice/attackers'), 'close')).code, 1013)
    assert.match(await ready(join('/play/hostage'), 'login-map depot auto'), /^LOBBY .*2\/3/)
})

test('solo Hostage Rescue reserves one spot on each starting-side route', {timeout: 15000}, async (t) => {
    const {join, ready} = await openLobby(t)
    const soloPaths = ['/play/hostage/attackers', '/play/hostage/defenders']
    for (const path of soloPaths) {
        const solo = join(path)
        await socketEvent(solo, 'open')
        assert.equal((await socketEvent(join(path), 'close')).code, 1013)
        assert.equal((await socketEvent(join('/play/hostage'), 'close')).code, 1013)
        const wrongMapClose = socketEvent(solo, 'close')
        solo.send('login auto')
        assert.equal((await wrongMapClose).code, 1008)
    }

    assert.match(await ready(join('/play/hostage'), 'login-map depot auto'), /^LOBBY .*1\/3/)
    for (const path of soloPaths) {
        assert.equal((await socketEvent(join(path), 'close')).code, 1013)
    }
})

test('Zombie-Alarm variants reserve the right map and keep Competitive in its own queue', {timeout: 20000}, async (t) => {
    const {join, ready, port} = await openLobby(t)
    const lobby = await (await fetch('http://127.0.0.1:' + port + '/api/lobby')).json()
    assert.equal(lobby.carrierVolunteers, true)
    assert.deepEqual(lobby.zombieAlarm.map(({id}) => id), ['survival', 'objective', 'hardcore'])
    assert.deepEqual(lobby.objectiveMaps.map(({id}) => id), ['relay', 'switchyard', 'infirmary'])
    for (const map of ['switchyard', 'infirmary']) {
        for (const suffix of ['', '/volunteer', '/solo/survivors', '/solo/zombies']) {
            const peer = join('/play/zombie-alarm/objective/' + map + suffix, 'lobby-map')
            assert.equal((await socketEvent(peer, 'message')).data, 'MAP ' + map)
            assert.equal((await socketEvent(join('/play/zombie-alarm/objective'), 'close')).code, 1013)
            const closed = socketEvent(peer, 'close')
            peer.close()
            await closed
        }
    }
    for (const variant of lobby.zombieAlarm) {
        const map = variant.id === 'objective' ? 'relay' : 'default'
        for (const suffix of ['', '/solo/survivors', '/solo/zombies']) {
            const peer = join('/play/zombie-alarm/' + variant.id + suffix, 'lobby-map')
            assert.equal((await socketEvent(peer, 'message')).data, 'MAP ' + map)
            assert.equal((await socketEvent(join('/play/competitive'), 'close')).code, 1013)
            const close = socketEvent(peer, 'close')
            peer.close()
            await close
        }
    }
    const legacy = join('/play')
    assert.match(await ready(legacy), /1\/3/)
    assert.match(await ready(join('/play/zombie-alarm/survival')), /2\/3/)
    assert.equal((await socketEvent(join('/play/zombie-alarm/hardcore'), 'close')).code, 1013)
})

test('pinning an Objective map keeps the original Objective join route', async (t) => {
    const {join, port} = await openLobby(t, {ZOMBIE_ALARM_OBJECTIVE_MAP: 'infirmary'})
    const lobby = await (await fetch('http://127.0.0.1:' + port + '/api/lobby')).json()
    assert.deepEqual(lobby.objectiveMaps.map(({id}) => id), ['infirmary'])
    const survivor = join('/play/zombie-alarm/objective', 'lobby-map')
    assert.equal((await socketEvent(survivor, 'message')).data, 'MAP infirmary')
    const carrier = join('/play/zombie-alarm/objective/volunteer', 'lobby-map')
    assert.equal((await socketEvent(carrier, 'message')).data, 'MAP infirmary')
})

test('20 browser slots accept 20 reservations, refuse the next, and reopen a released slot', async (t) => {
    const {join, port} = await openLobby(t, {PLAYERS: '20'})
    const manifest = await (await fetch('http://127.0.0.1:' + port + '/api/lobby')).json()
    assert.equal(manifest.players, 20)
    const reserve = async () => {
        const socket = join('/play/competitive', 'lobby-map')
        assert.equal((await socketEvent(socket, 'message')).data, 'MAP default')
        return socket
    }
    const players = await Promise.all(Array.from({length: 20}, reserve))
    assert.equal((await socketEvent(join('/play/competitive'), 'close')).code, 1013)
    const left = socketEvent(players[0], 'close')
    players[0].close()
    await left
    await reserve()
})

test('20 browser players reach each alarm ruleset and a 10v10 Competitive match', {timeout: 180000}, async (t) => {
    const capacity = 20
    const config = joinPath(tmpdir(), 'zombie-alarm-' + randomUUID() + '.json')
    t.after(() => rm(config, {force: true}))
    await writeFile(config, JSON.stringify({max_rounds: 1, round_time_ms: 1500, freeze_time_sec: 0, round_end_cool_down_sec: 0}))
    const {join} = await openLobby(t, {PLAYERS: String(capacity), GAME_MAP: 'depot', GAME_CONFIG: config, COMPETITIVE_CONFIG: config})

    function play(path, perMessageDeflate = true) {
        const socket = join(path, 'lobby-map', {perMessageDeflate})
        let start, state, sawInput = false, finished = false
        socket.onmessage = ({data}) => {
            if (data.startsWith('MAP ')) {
                assert.equal(socket.extensions.includes('permessage-deflate'), perMessageDeflate)
                socket.send('login-map ' + data.slice(4) + ' auto')
                return
            }
            if (data.startsWith('LOBBY ')) return
            const frame = JSON.parse(data)
            for (const {code, data: event} of frame.events) {
                if (code === 6) start = event
                if (code === 1) finished = true
            }
            if (start && frame.players.length === capacity) {
                if (!state) {
                    state = frame
                    socket.send(`look 0 ${start.playerId}`)
                } else if (frame.players.find((player) => player.id === start.playerId)?.look.vertical === start.playerId) {
                    sawInput = true
                }
            }
        }
        return once(socket, 'close', {signal: AbortSignal.timeout(60000)}).then(([code, reason]) => {
            const closed = `${path} closed (${code}, ${reason})`
            assert(start, `${closed} before player login`)
            assert(state, `${closed} before the full roster arrived`)
            assert(finished, `${closed} before the match result`)
            assert.equal(start.playersCount, capacity)
            assert(sawInput, path + ' did not echo player ' + start.playerId + ' input')
            assert.equal(new Set(state.players.map((player) => JSON.stringify(player.position))).size, capacity)
            return {start, state}
        })
    }

    for (const [variant, side] of [['objective', 'zombies'], ['hardcore', 'survivors']]) {
        const {start, state} = await play('/play/zombie-alarm/' + variant + '/solo/' + side)
        assert.equal(start.map, variant === 'objective' ? 'relay' : 'depot')
        const me = state.players.find(({id}) => id === start.playerId)
        assert.equal(me.isAttacker, side === 'zombies')
        assert.equal(state.players.filter((player) => player.isBot).length, capacity - 1)
        assert.equal(state.zombieAlarm.variant, variant)
        assert.equal(state.zombieAlarm.reinforcements, variant === 'objective' ? null : 2 * (capacity - 1))
        assert.equal(state.zombieAlarm.field.objective?.kind, variant === 'objective' ? 'power' : undefined)
        assert.equal(me.alarmAbility.cooldownMs, 0)
    }
    for (const path of ['/play/zombie-alarm/survival', '/play/competitive']) {
        const competitive = path === '/play/competitive'
        const members = await Promise.all(Array.from({length: capacity}, (_, index) =>
            play(!competitive && index === 2 ? path + '/volunteer' : path, index !== 0)))
        assert.equal(new Set(members.map(({start}) => start.playerId)).size, capacity)
        if (!competitive) {
            const volunteer = members[2]
            assert.deepEqual(volunteer.state.zombieAlarm.carriers, [volunteer.start.playerId])
        }
        for (const {state} of members) {
            assert.equal(state.players.filter((player) => player.isAttacker).length, competitive ? capacity / 2 : 1)
            assert.equal(state.zombieAlarm?.variant, competitive ? undefined : 'survival')
            assert.equal(state.players.some((player) => player.isBot), false)
        }
    }
})
