import assert from 'node:assert/strict'
import {test} from 'node:test'
import {HostedMatch} from '../../web/hosted-match.mjs'
import {STEP} from '../../web/simulation/SwitchyardMatch.mjs'

test('an early host wake retries at the step deadline and catch-up remains bounded', (t) => {
    let now = 0, wake, delay, steps = 0
    const timer = (callback, ms) => {
        wake = callback
        delay = ms
        return {}
    }
    t.mock.method(performance, 'now', () => now)
    t.mock.method(globalThis, 'setInterval', timer)
    t.mock.method(globalThis, 'setTimeout', timer)
    const match = Object.assign(Object.create(HostedMatch.prototype), {
        members: [],
        settings: {freeze_time_sec: 0},
        inputs: new Map(),
        nextRound() {
            this.resumeAt = 0
            this.nextStepAt = STEP * 1000
            this.simulation = {step() { steps++ }}
        },
        broadcast() {},
    })
    match.start(() => assert.fail('the match ended unexpectedly'))

    now = 33
    wake()
    assert.equal(steps, 0)
    assert.equal(delay, 1, 'wake at the pending deadline instead of waiting for a second interval')

    now += delay
    wake()
    assert.equal(steps, 1)
    assert.equal(delay, 33)

    now = 1000
    wake()
    assert(steps > 1 && steps <= 5, 'catch-up runs at most four fixed steps after a long delay')
    assert(delay >= 1 && delay <= 34, 'the normal cadence resumes after bounded catch-up')
})
