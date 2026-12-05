import {Action, InventorySlot} from "./Enums.js";
import {getWeaponById} from './WeaponCatalog.js'

export class Control {
    #game
    #action
    #setting

    constructor(game, action) {
        this.#game = game
        this.#action = action
    }

    init(element, pointer, setting, signal, scoreboard) {
        this.#setting = setting
        const listenerOptions = {signal}
        const self = this
        const action = this.#action
        const game = this.#game
        const ownerDocument = element.ownerDocument
        const sprayEnableSlots = [InventorySlot.SLOT_KNIFE, InventorySlot.SLOT_PRIMARY, InventorySlot.SLOT_BOMB]
        const navigationKeys = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'PageUp', 'PageDown', 'Home', 'End']
        // A scroll key released after Tab must not trigger its gameplay binding.
        const scrollingKeys = new Set()

        ownerDocument.addEventListener('pointerlockchange', () => {
            if (!pointer.isLocked) {
                scrollingKeys.clear()
                action.releaseInputs()
            }
        }, listenerOptions)
        ownerDocument.defaultView.addEventListener('blur', () => {
            scrollingKeys.clear()
            action.releaseInputs()
            if (pointer.isLocked) pointer.unlock()
        }, listenerOptions)

        element.addEventListener("mouseup", function (event) {
            action.sprayingDisable()
            if (pointer.isLocked) {
                event.preventDefault()
            }
        }, listenerOptions)
        element.addEventListener("mousedown", function (event) {
            action.sprayingDisable()
            if (!game.isPlaying() || game.isPaused()) {
                return
            }
            if (game.meIsSpectating()) {
                game.spectatePlayer(event.buttons === 1)
                return
            }
            if (!pointer.isLocked) {
                return;
            }
            event.preventDefault()

            if (event.buttons === 2) {
                action.attack2()
            }
            if (event.buttons === 1) {
                const equipped = getWeaponById(game.playerMe.data.item.id)
                if (equipped?.tuning?.automatic ?? sprayEnableSlots.includes(game.playerMe.getEquippedSlotId())) {
                    action.sprayingEnable()
                }
                if (game.playerMe.data.canAttack) {
                    action.attack(game.getPlayerMeRotation())
                }
            }
        }, listenerOptions)
        element.addEventListener('wheel', (event) => {
            if (!game.isPlaying() || !pointer.isLocked) {
                return;
            }
            if (scoreboard && ownerDocument.activeElement === scoreboard) {
                const unit = event.deltaMode === 2 ? scoreboard.clientHeight : event.deltaMode === 1 ? 16 : 1
                scoreboard.scrollBy({top: event.deltaY * unit, left: event.deltaX * unit})
                event.preventDefault()
                return
            }

            if (event.deltaY > 0) { // wheel down
                if (game.playerMe.data.slots[InventorySlot.SLOT_SECONDARY]) {
                    action.equip(InventorySlot.SLOT_SECONDARY)
                } else {
                    action.equip(InventorySlot.SLOT_KNIFE)
                }
            } else { // wheel up
                if (game.playerMe.data.slots[InventorySlot.SLOT_PRIMARY]) {
                    action.equip(InventorySlot.SLOT_PRIMARY)
                } else {
                    action.equip(InventorySlot.SLOT_KNIFE)
                }
            }
        }, {...listenerOptions, passive: false})
        element.addEventListener('keydown', function (event) {
            if (!game.isPlaying()) {
                return
            }
            if (event.code === 'Escape' && pointer.isLocked) {
                pointer.unlock()
                return
            }
            if (scrollingKeys.has(event.code)) return
            if (!event.repeat && scoreboard && ownerDocument.activeElement === scoreboard && navigationKeys.includes(event.code)
                && setting.getBinds()[event.code] !== Action.SCORE_BOARD) {
                scrollingKeys.add(event.code)
                return
            }
            self.#processKeyboardEvent(event, true, pointer.isLocked)
        }, listenerOptions);
        element.addEventListener('keyup', function (event) {
            if (scrollingKeys.delete(event.code)) return
            if (!game.isPlaying()) {
                return
            }

            self.#processKeyboardEvent(event, false, pointer.isLocked)
        }, listenerOptions);
    }

    #processKeyboardEvent(event, isKeyDown, captured) {
        let actionIndex = this.#setting.getBinds()[event.code]
        if (actionIndex === Action.TEAM_VOICE) return
        if (actionIndex === Action.ALARM_HORDE && !this.#game.canUseAlarmHorde()) {
            actionIndex = event.code === 'KeyV' ? Action.EQUIP_KNIFE : undefined
        }
        if (event.repeat && [Action.ALARM_ABILITY, Action.ALARM_HORDE, Action.UNLOAD_AMMO, Action.DROP_ONE_ROUND, Action.DROP_FIVE_ROUNDS].includes(actionIndex)) return
        const menu = actionIndex === Action.BUY_MENU || actionIndex === Action.GAME_MENU
        if (actionIndex === undefined || (!captured && !menu)) return
        event.preventDefault()
        this.#action.execute(actionIndex, isKeyDown)
    }

    getTickAction() {
        if (this.#game.isPlaying() && this.#game.meIsAlive()) {
            return this.#action.getPlayerAction(this.#game, this.#setting)
        }
        this.#action.resetStates()
        return ''
    }
}
