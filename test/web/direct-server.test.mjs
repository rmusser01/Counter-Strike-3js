import assert from 'node:assert/strict'
import {createSocket} from 'node:dgram'
import {once} from 'node:events'
import {readFile} from 'node:fs/promises'
import {test} from 'node:test'
import {startDirectServer} from '../../web/direct-server.mjs'
import {MatchProtocol} from '../../web/match-protocol.mjs'

test('desktop UDP and a browser WebSocket play the same direct Competitive match', {timeout:10000}, async t => {
    const map = 'depot'
    const layout = JSON.parse(await readFile(new URL('../../www/resources/map/depot.layout.json',import.meta.url)))
    const host = await startDirectServer({bind:'127.0.0.1',port:0,playerCount:2,bots:0,map,layout,mode:'competitive',
        settings:{freeze_time_sec:0,max_rounds:1,round_time_ms:1200,randomize_spawn_position:false}})
    t.after(() => host.close())
    const udp = createSocket('udp4')
    t.after(() => udp.close())
    let udpId, wsId
    const udpSeen = [], wsSeen = []
    const udpResult = new Promise(resolve => udp.on('message', msg => {
        const {players,events} = JSON.parse(msg)
        for (const e of events) {
            if (e.code === 6) { udpId = e.data.playerId; udp.send('look 90 14|forward|buy 1') }
            if (e.code === 1) resolve(e.data.reason)
        }
        if (players.length) udpSeen.push(players)
    }))
    const ready = once(udp,'connect')
    udp.connect(host.port,'127.0.0.1')
    await ready
    udp.send('login-map depot acode')
    const ws = new WebSocket('ws://127.0.0.1:'+host.port)
    t.after(() => ws.close())
    const wsResult = new Promise(resolve => ws.addEventListener('message', e => {
        const {players,events} = JSON.parse(e.data)
        for (const ev of events) {
            if (ev.code === 6) { wsId = ev.data.playerId; ws.send('look 180 -19|forward') }
            if (ev.code === 1) resolve(ev.data.reason)
        }
        if (players.length) wsSeen.push(players)
    }))
    await once(ws,'open')
    ws.send('login-map depot dcode')
    assert.deepEqual(await Promise.all([udpResult,wsResult]), [3,3])
    assert.notEqual(udpId,wsId)
    for (const seen of [udpSeen,wsSeen]) {
        const frame = seen.find(f => f.find(p => p.id === udpId)?.look.vertical === 14 && f.find(p => p.id === wsId)?.look.vertical === -19)
        assert.ok(frame, 'both clients saw both independently controlled views')
        assert.equal(frame.find(p => p.id === udpId).isAttacker,true)
        assert.equal(frame.find(p => p.id === wsId).isAttacker,false)
    }
})

test('malformed compound controls are rejected atomically and aim persists across ticks', () => {
    const wire = new MatchProtocol({mode:'competitive',map:'depot'})
    assert.deepEqual(wire.command('look 110 15|unknown'), [])
    assert.equal(wire.command('forward')[0].input.yaw,0)
    const [aim,buy,equip] = wire.command('look 90 -45|buy 112|equip 7')
    assert.equal(aim.input.yaw, Math.PI/2)
    assert.equal(buy.action,'buy:112')
    assert.equal(equip.action,'equip:7')
    assert.equal(wire.command('')[0].input.pitch,-Math.PI/4)
})
