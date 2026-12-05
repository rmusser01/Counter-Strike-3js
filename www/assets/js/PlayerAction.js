import {Action, GrenadeSlots, InventorySlot} from "./Enums.js";

export class PlayerAction {
    #game
    #states = {}
    #actionCallback = {}

    constructor(game, hud) {
        this.#game = game
        this.#loadCallbacks(game, hud)
        this.resetStates()
    }

    execute(actionIndex, isKeyDown) {
        if (this.#actionCallback[actionIndex]) {
            this.#actionCallback[actionIndex](isKeyDown)
            return
        }

        if (!isKeyDown && actionIndex.startsWith('buy ')) {
            const match = actionIndex.match(/buy (\d+)([,\d]+)?/)
            if (match === null) {
                return
            }
            if (match[1]) {
                this.#game.buyList.push(match[1])
            }
            if (match[2]) {
                match[2].split(',').forEach((value) => {
                    let buyItemId = parseInt(value)
                    if (buyItemId) {
                        this.#game.buyList.push(buyItemId)
                    }
                })
            }
            return
        }
    }

    resetStates() {
        this.#states = {
            attackLook: '',
            lastLook: '',
            attack2StartMs: 0,
            sprayTriggerStartMs: null,
            moveForward: false,
            moveBackward: false,
            moveLeft: false,
            moveRight: false,
            use: false,
            alarmAbility: false,
            alarmHorde: false,
            ammoOrders: [],
            jumping: false,
            crouch: false,
            crouching: false,
            standing: false,
            attack: false,
            attack2: false,
            shifting: false,
            running: false,
            reload: false,
            equip: false,
            drop: false,
            spraying: false,
        }
    }

    releaseInputs() {
        this.resetStates()
        this.#states.standing = true
        this.#states.running = true
        this.execute(Action.SCORE_BOARD, false)
    }

    #loadCallbacks(game, hud) {
        this.#actionCallback[Action.MOVE_FORWARD] = (enabled) => this.#states.moveForward = enabled
        this.#actionCallback[Action.MOVE_LEFT] = (enabled) => this.#states.moveLeft = enabled
        this.#actionCallback[Action.MOVE_BACK] = (enabled) => this.#states.moveBackward = enabled
        this.#actionCallback[Action.MOVE_RIGHT] = (enabled) => this.#states.moveRight = enabled
        this.#actionCallback[Action.USE] = (enabled) => this.#states.use = enabled
        this.#actionCallback[Action.ALARM_ABILITY] = (enabled) => {
            if (enabled && game.isInfection()) this.#states.alarmAbility = true
        }
        this.#actionCallback[Action.ALARM_HORDE] = (enabled) => {
            if (enabled && game.canUseAlarmHorde()) this.#states.alarmHorde = true
        }
        for (const [action, rounds] of [[Action.UNLOAD_AMMO, 0], [Action.DROP_ONE_ROUND, 1], [Action.DROP_FIVE_ROUNDS, 5]]) {
            this.#actionCallback[action] = (enabled) => {
                if (enabled && game.isZombieAlarm() && game.playerMe.data.ammoType) this.#states.ammoOrders.push(rounds)
            }
        }
        this.#actionCallback[Action.JUMP] = (enabled) => enabled && (this.#states.jumping = true)
        this.#actionCallback[Action.JUMP_THROW] = (enabled) => {
            if (enabled && GrenadeSlots.includes(game.playerMe.getEquippedSlotId())) {
                this.#states.jumping = true
                this.attack(game.getPlayerMeRotation())
            }
        }
        this.#actionCallback[Action.CROUCH] = (enabled) => enabled ? this.#states.crouching = true : this.#states.standing = true
        this.#actionCallback[Action.WALK] = (enabled) => enabled ? this.#states.shifting = true : this.#states.running = true
        this.#actionCallback[Action.DROP] = (enabled) => enabled && (this.#states.drop = true)
        this.#actionCallback[Action.RELOAD] = (enabled) => enabled && this.reload()
        this.#actionCallback[Action.EQUIP_KNIFE] = (enabled) => enabled && this.equip(InventorySlot.SLOT_KNIFE)
        this.#actionCallback[Action.EQUIP_PRIMARY] = (enabled) => enabled && this.equip(InventorySlot.SLOT_PRIMARY)
        this.#actionCallback[Action.EQUIP_SECONDARY] = (enabled) => enabled && this.equip(InventorySlot.SLOT_SECONDARY)
        this.#actionCallback[Action.EQUIP_TASER] = (enabled) => enabled && this.equip(InventorySlot.SLOT_TASER)
        this.#actionCallback[Action.EQUIP_BOMB] = (enabled) => enabled && this.equip(InventorySlot.SLOT_BOMB)
        this.#actionCallback[Action.EQUIP_SMOKE] = (enabled) => enabled && this.equip(InventorySlot.SLOT_GRENADE_SMOKE)
        this.#actionCallback[Action.EQUIP_FLASH] = (enabled) => enabled && this.equip(InventorySlot.SLOT_GRENADE_FLASH)
        this.#actionCallback[Action.EQUIP_HE] = (enabled) => enabled && this.equip(InventorySlot.SLOT_GRENADE_HE)
        this.#actionCallback[Action.EQUIP_MOLOTOV] = (enabled) => enabled && this.equip(InventorySlot.SLOT_GRENADE_MOLOTOV)
        this.#actionCallback[Action.EQUIP_DECOY] = (enabled) => enabled && this.equip(InventorySlot.SLOT_GRENADE_DECOY)
        this.#actionCallback[Action.BUY_MENU] = (enabled) => enabled && hud.toggleBuyMenu()
        this.#actionCallback[Action.GAME_MENU] = (enabled) => enabled && hud.toggleGameMenu()
        this.#actionCallback[Action.CLEAR_DECALS] = (enabled) => enabled && game.clearDecals()
        this.#actionCallback[Action.SWITCH_HANDS] = (enabled) => enabled && game.switchHands()
        this.#actionCallback[Action.SCORE_BOARD] = (enabled) => hud.toggleScore(enabled)
        this.#actionCallback[Action.DROP_BOMB] = (enabled) => {
            if (enabled && game.playerMe.data.slots[InventorySlot.SLOT_BOMB]) {
                this.equip(InventorySlot.SLOT_BOMB)
                this.#states.drop = true
            }
        }
    }

    #rotationToServerLook(xy) {
        return `look ${xy[0].toFixed(2)} ${xy[1].toFixed(2)}`
    }

    attack(xy) {
        this.#states.attack = true
        this.#states.attackLook = this.#rotationToServerLook(xy)
    }

    attack2() {
        this.#states.attack2 = true
    }

    equip(slotId) {
        this.sprayingDisable()
        this.#states.equip = slotId
    }

    reload() {
        this.#states.reload = true
    }

    sprayingEnable() {
        this.#states.sprayTriggerStartMs = Date.now()
        this.#states.spraying = true
    }

    sprayingDisable() {
        if (!this.#states.spraying) {
            return
        }

        this.#states.spraying = false
        this.#states.sprayTriggerStartMs = null
    }

    getPlayerAction(game, userSetting) {
        let action = []
        const alarmUse = this.#states.use && game.isZombieAlarm()

        if (game.buyList.length) {
            game.buyList.forEach(function (buyMenuItemId) {
                action.push('buy ' + buyMenuItemId)
            })
            game.buyList = []
        }
        if (this.#states.moveForward) {
            action.push('forward')
        }
        if (this.#states.moveLeft) {
            action.push('left')
        }
        if (this.#states.moveRight) {
            action.push('right')
        }
        if (this.#states.moveBackward) {
            action.push('backward')
        }
        if (this.#states.use && !alarmUse) {
            action.push('use')
        }
        if (this.#states.alarmAbility) {
            action.push('alarmAbility')
            this.#states.alarmAbility = false
        }
        if (this.#states.jumping) {
            action.push('jump')
            this.#states.jumping = false
        }
        if (this.#states.crouching) {
            action.push('crouch')
            this.#states.crouch = true
            this.#states.crouching = false
        }
        if (this.#states.standing) {
            action.push('stand')
            this.#states.crouch = false
            this.#states.standing = false
        }
        if (this.#states.shifting) {
            action.push('walk')
            this.#states.shifting = false
        }
        if (this.#states.running) {
            action.push('run')
            this.#states.running = false
        }
        if (this.#states.equip !== false) {
            action.push('equip ' + this.#states.equip)
            this.#states.equip = false
        }
        if (this.#states.reload) {
            action.push('reload')
            this.#states.reload = false
        }
        if (this.#states.ammoOrders.length) action.push('alarmAmmo ' + this.#states.ammoOrders.shift())
        if (this.#states.drop) {
            action.push('drop')
            this.#states.drop = false
        }

        if (this.#states.attack2 && this.#states.attack2StartMs + userSetting.getMouseClickTimeMs() < Date.now()) {
            action.push('attack2')
            this.#states.attack2 = false
            this.#states.attack2StartMs = Date.now()
        }
        const horde = this.#states.alarmHorde
        const firing = this.#states.attack || (this.#states.spraying && this.#states.sprayTriggerStartMs
            && this.#states.sprayTriggerStartMs + userSetting.getSprayTriggerDeltaMs() < Date.now())
        const look = this.#states.attack && !horde && !alarmUse
            ? this.#states.attackLook
            : this.#rotationToServerLook(game.getPlayerMeRotation())
        if (horde || firing || this.#states.lastLook !== look) action.push(look)
        if (horde || alarmUse || !firing) this.#states.lastLook = look
        if (alarmUse) action.push('use')
        if (horde) {
            action.push('alarmHorde')
            this.#states.alarmHorde = false
        }
        if (firing) {
            action.push('attack')
            this.#states.attack = false
        }

        return action.join('|')
    }

    isMoving() {
        return (this.#states.moveLeft || this.#states.moveRight || this.#states.moveForward || this.#states.moveBackward)
    }

    isCrouching() {
        return (this.#states.crouch)
    }

}
