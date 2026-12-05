import assert from 'node:assert/strict'
import {register} from 'node:module'
import {test} from 'node:test'

const three = new URL('../../www/assets/threejs/three.min.js', import.meta.url)
register('data:text/javascript,' + encodeURIComponent(`export function resolve(name, context, next) {
    return next(name === 'three' ? ${JSON.stringify(three.href)} : name, context)
}`))
const {Game} = await import('../../www/assets/js/Game.js')
const {WebSocketConnector} = await import('../../www/assets/js/WebSocketConnector.js')
const {InventorySlot, SoundType} = await import('../../www/assets/js/Enums.js')
const {Object3D} = await import('three')

test('software rendering leaves CPU time between completed draws and never queues a second one', async () => {
    const {SoftwareFramePacer} = await import('../../www/assets/js/SoftwareFramePacer.js')
    let status = 2
    const deleted = [], waits = [], fence = {}
    const gl = {
        SYNC_GPU_COMMANDS_COMPLETE: 1, TIMEOUT_EXPIRED: 2, CONDITION_SATISFIED: 3, WAIT_FAILED: 4,
        fenceSync: () => fence, flush() {}, deleteSync: value => deleted.push(value),
        clientWaitSync: (...args) => { waits.push(args); return status },
    }
    const pacer = new SoftwareFramePacer(gl)
    assert(pacer.ready(0))
    pacer.submitted(5)
    assert.equal(pacer.ready(40), false)
    status = gl.CONDITION_SATISFIED
    assert.equal(pacer.ready(75), false)
    assert.equal(pacer.ready(94), false)
    assert(pacer.ready(96))
    pacer.submitted(100)
    pacer.dispose()
    assert.deepEqual(deleted, [fence, fence])
    assert.deepEqual(waits, [[fence, 0, 0], [fence, 0, 0]])
})

test('a late animation callback can draw immediately when the preceding short frame already finished', async () => {
    const {SoftwareFramePacer} = await import('../../www/assets/js/SoftwareFramePacer.js')
    const gl = {
        SYNC_GPU_COMMANDS_COMPLETE: 1, TIMEOUT_EXPIRED: 2, CONDITION_SATISFIED: 3, WAIT_FAILED: 4,
        fenceSync: () => ({}), flush() {}, deleteSync() {}, clientWaitSync: () => 3,
    }
    const pacer = new SoftwareFramePacer(gl)
    assert(pacer.ready(0))
    pacer.submitted(4)
    assert(pacer.ready(80), 'already idle while waiting for the display callback')
    pacer.submitted(84)
    assert.equal(pacer.ready(98), false, 'the 30 FPS cap still applies to short frames')
    assert(pacer.ready(114))
})

test('a healthy simulation resumes at the first display callback after a long GPU draw completes', async () => {
    const {SoftwareFramePacer} = await import('../../www/assets/js/SoftwareFramePacer.js')
    let busy = false
    const pacer = new SoftwareFramePacer({
        SYNC_GPU_COMMANDS_COMPLETE: 1, TIMEOUT_EXPIRED: 2, WAIT_FAILED: 4,
        fenceSync: () => ({}), flush() {}, deleteSync() {}, clientWaitSync: () => busy ? 2 : 3,
    })
    for (let now = 0; now < 12000; now += 40) {
        if (pacer.ready(now, now)) pacer.submitted(now + 4)
    }
    assert(pacer.ready(12000, 12000))
    pacer.submitted(12006)
    busy = true
    for (const now of [12016, 12032, 12048, 12064, 12080]) assert.equal(pacer.ready(now, now), false)
    busy = false
    assert(pacer.ready(12096, 12096), 'the 100 Hz server clock kept pace throughout the draw')
})

test('a slow solo simulation gets CPU time back and a recovered match raises the draw rate again', async () => {
    const {SoftwareFramePacer} = await import('../../www/assets/js/SoftwareFramePacer.js')
    const pacer = new SoftwareFramePacer({
        SYNC_GPU_COMMANDS_COMPLETE: 1, TIMEOUT_EXPIRED: 2, CONDITION_SATISFIED: 3, WAIT_FAILED: 4,
        fenceSync: () => ({}), flush() {}, deleteSync() {}, clientWaitSync: () => 3,
    })
    let now = 0, simulation = 0
    function drawsPerSecond(rate) {
        let draws = 0
        for (let i = 0; i < 30; i++) {
            if (pacer.ready(now, simulation)) {
                pacer.submitted(now + 2)
                draws++
            }
            now += 1000 / 30
            simulation += rate * 1000 / 30
        }
        return draws
    }
    let healthy
    for (let i = 0; i < 20; i++) healthy = drawsPerSecond(1)
    let slow
    for (let i = 0; i < 4; i++) slow = drawsPerSecond(0.45)
    assert(slow < healthy * 0.75, 'rendering yields when authoritative ticks fall behind')
    let recovered
    for (let i = 0; i < 60; i++) recovered = drawsPerSecond(1)
    assert(recovered >= healthy - 1, 'a transient slowdown must not permanently lower FPS')
})

test('a slowed match never makes a cheap frame wait longer than its work and one display poll', async () => {
    const {SoftwareFramePacer} = await import('../../www/assets/js/SoftwareFramePacer.js')
    const pacer = new SoftwareFramePacer({
        SYNC_GPU_COMMANDS_COMPLETE: 1, TIMEOUT_EXPIRED: 2, WAIT_FAILED: 4,
        fenceSync: () => ({}), flush() {}, deleteSync() {}, clientWaitSync: () => 3,
    })
    let last = 0, longest = 0
    for (let step = 0; step < 600; step++) {
        const now = step * 1000 / 60
        if (pacer.ready(now, now * 0.7)) {
            if (step > 120) longest = Math.max(longest, now - last)
            pacer.submitted(now + 2)
            last = now
        }
    }
    assert(longest < 40, 'a cheap scene must recover even when the simulation slows for unrelated reasons')
})

test('a slow server can reserve one more display interval after an expensive frame finishes', async () => {
    const {SoftwareFramePacer} = await import('../../www/assets/js/SoftwareFramePacer.js')
    let busy = false
    const pacer = new SoftwareFramePacer({
        SYNC_GPU_COMMANDS_COMPLETE: 1, TIMEOUT_EXPIRED: 2, WAIT_FAILED: 4,
        fenceSync: () => ({}), flush() {}, deleteSync() {}, clientWaitSync: () => busy ? 2 : 3,
    })
    let now = 0
    for (; now < 12000; now += 20) {
        if (pacer.ready(now, now * 0.85)) pacer.submitted(now + 4)
    }
    while (!pacer.ready(now, now * 0.85)) now += 20
    pacer.submitted(now + 6)
    busy = true
    for (const delta of [16, 32, 48, 64]) assert.equal(pacer.ready(now + delta, (now + delta) * 0.85), false)
    busy = false
    assert.equal(pacer.ready(now + 74, (now + 74) * 0.85), false)
    assert(pacer.ready(now + 91, (now + 91) * 0.85))
})

test('a slow frame applies the newest pose, preserves event order and sends every input', () => {
    const game = new Game({}, {}, null)
    const applied = [], inputs = []
    game.tick = (state, ticks = 1) => applied.push([state.players[0].x, ticks, state.events.map(e => e.code)])
    const receive = (x, events = []) => game.receiveState(JSON.stringify({players: [{x}], events}),
        {getTickAction: () => 'input-' + x}, command => inputs.push(command))
    game.setDependency({}, {shouldMatchServerFps: () => false}, {})

    receive(1)
    receive(2)
    receive(3)
    assert.deepEqual(applied, [])
    game.flushPendingState()
    game.flushPendingState()
    receive(4)
    receive(5, [{code: 8}])
    receive(6, [{code: 1}])
    assert.deepEqual(applied, [[3, 3, []], [5, 2, [8]], [6, 1, [1]]])
    assert.deepEqual(inputs, [1, 2, 3, 4, 5, 6].map(x => 'input-' + x))

    game.setDependency({}, {shouldMatchServerFps: () => true}, {})
    receive(7)
    assert.deepEqual(applied.at(-1), [7, 1, []])

    game.setDependency({}, {shouldMatchServerFps: () => false}, {})
    const packet = JSON.stringify({players: [{x: 9}], events: [{code: 8}], elapsedTicks: 17})
    assert.equal(game.receiveState(packet), false)
    assert.deepEqual(applied.at(-1), [9, 17, [8]])
    assert.equal(receive(10), true)
})

test('a pose acknowledgement releases the latest complete snapshot without a new host tick', async () => {
    const {PacedSnapshots} = await import('../../web/match-protocol.mjs')
    const pacing = new PacedSnapshots()
    const snapshot = (x, events = []) => ({players: [{x}], events, elapsedTicks: 1})
    assert.deepEqual(pacing.offer(snapshot(1)), snapshot(1))
    assert.equal(pacing.offer(snapshot(2)), null)
    assert.equal(pacing.offer(snapshot(3)), null)
    assert.deepEqual(pacing.acknowledge(), {...snapshot(3), elapsedTicks: 2})

    const events = [{code: 8}]
    assert.equal(pacing.offer(snapshot(4)), null)
    assert.deepEqual(pacing.offer(snapshot(5, events)), {...snapshot(5, events), elapsedTicks: 2})
    assert.equal(pacing.acknowledge(), null, 'the event already carried the newer state')
    assert.deepEqual(pacing.offer(snapshot(6)), snapshot(6))
})

for (const protocol of ['frame-pacing', 'frame-pacing-v2']) {
    test(`paced browser controls sample and release input without a snapshot (${protocol})`, async (t) => {
        const sent = []
        const nativeSocket = globalThis.WebSocket
        t.after(() => { globalThis.WebSocket = nativeSocket })
        globalThis.WebSocket = class {
            static OPEN = 1
            static CLOSING = 2
            readyState = 1
            protocol = protocol
            constructor(url, protocols) {
                assert(protocols.includes(this.protocol))
                queueMicrotask(() => this.onmessage({data: 'MAP default'}))
            }
            send(command) { sent.push(command) }
            close() { this.readyState = 3 }
        }
        let sample
        const timer = {}
        t.mock.method(globalThis, 'setInterval', (callback, interval) => {
            assert.equal(interval, 10)
            sample = callback
            return timer
        })
        const clear = t.mock.method(globalThis, 'clearInterval', () => {})
        const connector = new WebSocketConnector({})
        await connector.reserveLobbyMap('ws://localhost', true)
        const actions = ['forward', '', '', 'look 79 0']
        connector.startInputClock({getTickAction: () => actions.shift()}, 10)
        for (let tick = 0; tick < 4; tick++) sample()
        assert.deepEqual(sent, protocol === 'frame-pacing' ? ['forward', 'look 79 0'] : ['forward', '', 'look 79 0'])
        connector.close()
        assert.equal(clear.mock.calls.at(-1).arguments[0], timer)
    })
}

test('drop motion and landing events arriving after pickup leave the model and radar clear', () => {
    const model = new Object3D()
    const game = new Game({itemDropped: () => model, destroyObject() {}, playSound() {}}, {}, null)
    game.playerSpectate = {getId: () => 1}
    const item = {slot: InventorySlot.SLOT_BOMB}
    const sound = type => game.processSound({type, item, player: 2, extra: {id: 7}, position: {x: 9, y: 5, z: 4}})
    game.itemDrop(item, 7)
    sound(SoundType.ITEM_DROP_AIR)
    assert.deepEqual(model.position.toArray(), [9, 5, -4])
    game.itemPickUp(7)
    sound(SoundType.ITEM_DROP_AIR)
    sound(SoundType.ITEM_DROP_LAND)
    assert.equal(game.bombDropPosition, null)
    game.itemDrop(item, 8)
    game.processSound({type: SoundType.ITEM_DROP_LAND, item, player: 2, extra: {id: 8}, position: {x: 1, y: 2, z: 3}})
    assert.deepEqual(game.bombDropPosition, {x: 1, y: 2, z: 3})
    assert.deepEqual(model.position.toArray(), [1, 2, -3])
})
