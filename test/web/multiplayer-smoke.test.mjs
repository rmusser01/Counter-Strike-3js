import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {once} from 'node:events'
import {rm, writeFile} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join as joinPath} from 'node:path'
import {test} from 'node:test'
import {openLobby, socketEvent} from './lobby-fixture.mjs'

test('three players see ordered input and can play again on the same host', {timeout: 60000}, async (t) => {
    const config = joinPath(tmpdir(), 'multiplayer-smoke-' + randomUUID() + '.json')
    t.after(() => rm(config, {force: true}))
    await writeFile(config, JSON.stringify({max_rounds: 1, round_time_ms: 2000, freeze_time_sec: 0, round_end_cool_down_sec: 0}))
    const {join, port} = await openLobby(t, {GAME_MAP: 'depot', GAME_CONFIG: config})
    const lobby = await (await fetch(`http://127.0.0.1:${port}/api/lobby`)).json()
    assert.equal(lobby.players, 3)

    for (const pitches of [[13, 27, 19], [24, 11, 35]]) {
        let senderId
        async function play(isSender) {
            const socket = join('/play/zombie-alarm/survival', ['lobby-map', 'team-voice'])
            const closed = once(socket, 'close', {signal: t.signal})
            assert.equal((await socketEvent(socket, 'message')).data, 'MAP depot')
            const observed = []
            let id, roster, finished = false
            socket.onmessage = ({data}) => {
                if (data.startsWith('LOBBY ')) return
                const {events, players} = JSON.parse(data)
                for (const event of events) {
                    if (event.code === 6) id = event.data.playerId
                    if (event.code === 1) finished = true
                }
                if (!roster && id && players.length === 3) {
                    roster = players.filter(p => !p.isBot).map(p => p.id).sort((a, b) => a - b)
                    if (isSender) {
                        senderId = id
                        // Queue the entire burst before waiting for a single acknowledgement.
                        for (const pitch of pitches) socket.send('look 0 ' + pitch)
                    }
                }
                const pitch = players.find(p => p.id === senderId)?.look.vertical
                if (pitches.includes(pitch) && observed.at(-1) !== pitch) observed.push(pitch)
            }
            socket.send('login-map depot auto')
            const [event] = await closed
            assert.equal(event.reason, 'Match finished. Join again to play.')
            assert.ok(finished, 'player ' + id + ' missed the game-over event')
            assert.deepEqual(observed, pitches, 'input order seen by player ' + id)
            return {id, roster}
        }
        const players = await Promise.all([play(true), play(false), play(false)])
        const ids = players.map(p => p.id).sort((a, b) => a - b)
        assert.equal(new Set(ids).size, 3)
        for (const player of players) assert.deepEqual(player.roster, ids)
    }
})
