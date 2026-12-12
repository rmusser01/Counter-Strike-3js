import assert from 'node:assert/strict'
import {test} from 'node:test'
import {ScoreBoard} from '../../www/assets/js/hud/ScoreBoard.js'
import {Control} from '../../www/assets/js/Control.js'
import {PlayerAction} from '../../www/assets/js/PlayerAction.js'
import {Setting} from '../../www/assets/js/Setting.js'

for (const [mode, defenders] of [['Counter-Strike', 10], ['Zombie-Alarm', 19]]) {
    test(`${mode} distinguishes every human on a full scoreboard`, () => {
        const zombieAlarm = mode === 'Zombie-Alarm'
        const players = []
        for (let id = 1; id <= 20; id++) {
            const isAttacker = id > defenders
            const color = (id - 1 - (isAttacker ? defenders : 0)) % 5 + 1
            players[id] = {data: {id, color, isAttacker}}
        }
        const game = {players, isZombieAlarm: () => zombieAlarm, isDeathmatch: () => false}
        const score = new ScoreBoard(game, {})
        const names = players.filter(Boolean).map(({data}) => score.getPlayerName(data, players[1].data))
        assert.equal(new Set(names).size, 20)
        assert.match(names[5], /Blue.*6/)
        players[6].data.isBot = true
        assert.equal(score.getPlayerName(players[6].data, players[1].data), 'Bot 6')
        players.length = 3
        assert.equal(score.getPlayerName(players[2].data, players[1].data), 'Green')
    })
}

test('captured scoreboard scrolling consumes equipment and buy shortcuts until release', () => {
    const element = new EventTarget()
    const document = new EventTarget()
    document.defaultView = new EventTarget()
    element.ownerDocument = document
    let scroll = 0
    const scoreboard = {clientHeight: 320, scrollBy: ({top}) => { scroll += top }}
    const game = {isPlaying: () => true, meIsAlive: () => true, playerMe: {data: {slots: {}}},
        getPlayerMeRotation: () => [0, 0], buyList: []}
    const hud = {toggleScore: (enabled) => { document.activeElement = enabled ? scoreboard : element }}
    const control = new Control(game, new PlayerAction(game, hud))
    control.init(element, {isLocked: true}, new Setting(), new AbortController().signal, scoreboard)
    const key = (type, code) => element.dispatchEvent(Object.assign(new Event(type, {cancelable: true}), {code}))
    const wheel = () => element.dispatchEvent(Object.assign(new Event('wheel', {cancelable: true}), {deltaMode: 2, deltaY: 1, deltaX: 0}))
    key('keydown', 'Tab')
    assert.equal(wheel(), false)
    assert.equal(scroll, 320)
    assert.equal(key('keydown', 'PageDown'), true)
    key('keyup', 'Tab')
    key('keyup', 'PageDown')
    assert.doesNotMatch(control.getTickAction(), /equip|buy/)
    wheel()
    key('keydown', 'PageDown')
    key('keyup', 'PageDown')
    const commands = control.getTickAction()
    assert.match(commands, /equip/)
    assert.match(commands, /buy/)
})
