import assert from 'node:assert/strict'
import {test} from 'node:test'
import {Control} from '../../www/assets/js/Control.js'
import {PlayerAction} from '../../www/assets/js/PlayerAction.js'
import {Setting} from '../../www/assets/js/Setting.js'

test('releasing mouse capture clears held gameplay controls and keeps menus accessible', () => {
    const element = new EventTarget()
    const document = new EventTarget()
    document.defaultView = new EventTarget()
    element.ownerDocument = document
    const pointer = {
        isLocked: true,
        unlock() {
            this.isLocked = false
            document.dispatchEvent(new Event('pointerlockchange'))
        },
    }
    const game = {isPlaying: () => true, meIsAlive: () => true, getPlayerMeRotation: () => [0, 0], buyList: []}
    let buyMenuToggled = false
    const hud = {toggleBuyMenu: () => buyMenuToggled = true, toggleScore: () => {}}
    const control = new Control(game, new PlayerAction(game, hud))
    const signal = new AbortController().signal
    control.init(element, pointer, new Setting(), signal)

    const press = (code) => element.dispatchEvent(Object.assign(new Event('keydown', {cancelable: true}), {code}))
    const commands = () => control.getTickAction().split('|')

    press('KeyW')
    press('ControlLeft')
    press('ShiftLeft')
    const held = commands()
    for (const command of ['forward', 'crouch', 'walk']) assert(held.includes(command))

    pointer.unlock()
    const released = commands()
    assert(!released.includes('forward'))
    assert(released.includes('stand'))
    assert(released.includes('run'))

    assert.equal(press('KeyW'), true)
    assert(!commands().includes('forward'))
    assert.equal(press('Tab'), true)
    press('KeyB')
    assert.equal(buyMenuToggled, true)

    pointer.isLocked = true
    press('KeyW')
    assert(commands().includes('forward'))
    press('Escape')
    assert.equal(pointer.isLocked, false)
    assert(!commands().includes('forward'))

    pointer.isLocked = true
    press('KeyW')
    assert(commands().includes('forward'))
    document.defaultView.dispatchEvent(new Event('blur'))
    assert.equal(pointer.isLocked, false)
    assert(!commands().includes('forward'))
})
