import * as Enum from "./Enums.js";
import {BuyMenu} from "./hud/BuyMenu.js";
import {ScoreBoard} from "./hud/ScoreBoard.js";
import {KillFeed} from "./hud/KillFeed.js";
import {Radar} from "./hud/Radar.js";
import {createLayoutRadar} from './MapLayout.js'
import {getWeaponById} from './WeaponCatalog.js'
import {HitFeedback} from "./hud/HitFeedback.js";
import {GameMenu} from "./hud/GameMenu.js";
import {RoundDamageStat} from "./hud/RoundDamageStat.js";

const ALARM_VARIANTS = {survival: 'Survival', objective: 'Objective', hardcore: 'Hardcore'}
const ALARM_SUPPLY_NAMES = {ammo: 'ammo', medkit: 'medkit', smg: 'Compact SMG', shotgun: 'Pump Shotgun'}
const AMMO_NAMES = {light: 'light rounds', shells: 'shells', rifle: 'rifle rounds'}
const ALARM_FURNITURE_NAMES = {cabinet: 'cabinet', table: 'worktable', sofa: 'sofa'}

function displayKey(binds, action) {
    if (action === undefined) return ''
    return Object.keys(binds).find((key) => binds[key] === action)?.replace(/^(Key|Digit)/, '') ?? ''
}

function formatRoundClock(milliseconds) {
    const seconds = Math.ceil(Math.max(0, milliseconds) / 1000)
    const minutes = Math.floor(seconds / 60)
    return `${minutes.toString().padStart(2, '0')}:${(seconds % 60).toString().padStart(2, '0')}`
}

export function getZombieAlarmReadout(state, player, role, variant, binds, teammates = []) {
    const alive = player.health > 0
    const turning = state?.turning?.find(({id}) => id === player.id)
    const respawning = state?.respawning?.includes(player.id)
    const feed = alive && player.isAttacker && Number.isFinite(player.alarmAbility?.feed)
        ? player.alarmAbility.feed
        : null
    const seconds = (ms) => `${Math.ceil(ms / 1000)}s`
    const readout = {
        clock: Number.isFinite(state?.remainingMs) ? formatRoundClock(state.remainingMs) : '',
        variant: ALARM_VARIANTS[variant] ?? '',
        role,
        reserves: state?.reinforcements === null ? 'Unlimited' : state?.reinforcements?.toString() ?? '',
        status: '',
        objective: '',
        delivery: '',
        hint: '',
        ability: '',
        ammoHint: '',
        feed,
        stamina: alive && !player.isAttacker ? player.alarmAbility?.stamina ?? null : null,
        fatigueHint: alive && player.isAttacker ? 'Tired survivors glow orange. Exhausted survivors glow red.' :
            alive && player.alarmAbility?.stamina < 60 ? 'Walk or stop to recover stamina.' : '',
        horde: '',
    }
    if (!alive) {
        readout.status = respawning ? (player.isAttacker ? 'Reinforcement queued' : 'Respawning as a zombie') : 'Eliminated'
    } else if (turning) {
        readout.status = `Turning in ${seconds(turning.ms)}`
    }

    const stage = state?.field?.objective
    const useKey = displayKey(binds, Enum.Action.USE)
    if (stage) {
        readout.objective = `${stage.index} / ${stage.total}  ${stage.label}`
        if (stage.kind === 'deliver') {
            const held = stage.carrierId != null
            const holding = stage.carrierId === player.id
            if (holding) {
                const dropKey = displayKey(binds, Enum.Action.DROP)
                readout.delivery = `Carrying the ${stage.item}${dropKey ? ` · ${dropKey} to drop` : ''}`
            } else if (held) {
                readout.delivery = player.isAttacker
                    ? `A survivor is carrying the ${stage.item}`
                    : `Teammate carrying the ${stage.item}`
            } else {
                readout.delivery = stage.dropped ? `Dropped ${stage.item}` : `Find the ${stage.item}`
            }
            if (alive && player.isAttacker) {
                readout.hint = 'Keep the case away from the teal receiver.'
            } else if (alive && !useKey) {
                readout.hint = 'Bind Use in Settings.'
            } else if (alive && holding) {
                readout.hint = `Aim at the teal receiver and press ${useKey} to deliver.`
            } else if (alive && held) {
                readout.hint = 'Escort your teammate to the teal receiver.'
            } else if (alive) {
                readout.hint = `Aim at the amber case and press ${useKey} to pick up.`
            }
        } else if (alive && player.isAttacker) {
            readout.hint = 'Guard the escape route.'
        } else if (alive) {
            readout.hint = useKey ? `Aim at the station and hold ${useKey}.` : 'Bind Use in Settings.'
        }
    } else if (variant !== 'objective') {
        readout.objective = player.isAttacker ? 'Hunt the survivors' : 'Survive until time expires'
    }

    if (alive && useKey && state) {
        const distance = (position, height) => Math.hypot(
            position.x - player.position.x, position.y + height - player.position.y - player.sight,
            position.z - player.position.z,
        )
        const nearStation = stage && distance(stage.position, 65) <= 235
        const barricade = state.barricades?.find(({state, position}) =>
            state === (player.isAttacker ? 'boarded' : 'open') && distance(position, 90) <= 235
        )
        const furniture = state.furniture?.find(({position: [x, y, z], width, height, depth}) => {
            const eye = player.position.y + player.sight
            return Math.hypot(
                Math.max(0, Math.abs(x - player.position.x) - width / 2),
                Math.max(y - eye, eye - (y + height), 0),
                Math.max(0, Math.abs(z - player.position.z) - depth / 2),
            ) <= 235
        })
        if (barricade && (player.isAttacker || !nearStation)) {
            if (player.isAttacker) {
                readout.hint = barricade.tearMs > 0
                    ? `Hold ${useKey} to tear it down · ${seconds(barricade.tearMs)}`
                    : `Aim at the boards and hold ${useKey} to tear them down.`
            } else {
                readout.hint = `Aim between the posts and press ${useKey} to barricade.`
            }
        } else if (furniture && !nearStation) {
            readout.hint = `Aim at the ${ALARM_FURNITURE_NAMES[furniture.kind] ?? 'furniture'} and hold ${useKey} to push.`
        } else if (!player.isAttacker && !nearStation) {
            const supply = state.field?.supplies?.find(({position}) => distance(position, 65) <= 235)
            if (supply) {
                const content = supply.ammoType ? `${supply.rounds} ${AMMO_NAMES[supply.ammoType]}` :
                    (ALARM_SUPPLY_NAMES[supply.kind] ?? 'supplies') + (supply.uses > 1 ? ` (${supply.uses} uses left)` : '')
                const benefit = supply.kind === 'medkit' && turning && variant === 'hardcore' ? ' to cure infection' : ''
                const carryingPrimary = player.slots[Enum.InventorySlot.SLOT_PRIMARY] && ['smg', 'shotgun'].includes(supply.kind)
                readout.hint = carryingPrimary
                    ? `Drop your primary before taking the ${content}.`
                    : `Aim at the ${content} and press ${useKey}${benefit}.`
            } else if (player.ammoReserve > 0 && teammates.some((mate) =>
                mate.id !== player.id && mate.health > 0 && mate.slots[player.item.slot]?.id === player.item.id
                && distance(mate.position, mate.sight - 25) <= 235
            )) {
                readout.hint = `Aim at a teammate and press ${useKey} to share matching ammo.`
            } else if (variant === 'hardcore') {
                readout.hint = 'Medkits cure infection.'
            } else if (!stage && state.field?.supplies?.length) {
                readout.hint = `Press ${useKey} at supply crates.`
            }
        }
    }

    const pickup = state?.field?.ammoPickup
    if (alive && !player.isAttacker && pickup) {
        const who = pickup.player === player.id ? 'You' : (pickup.bot ? 'Bot ' : 'Player ') + pickup.player
        const ammo = pickup.rounds === 1 ? AMMO_NAMES[pickup.ammoType].replace(/s$/, '') : AMMO_NAMES[pickup.ammoType]
        readout.ammoHint = `${who} picked up ${pickup.rounds} ${ammo}.`
    } else if (alive && !player.isAttacker && player.ammoType) {
        const controls = [[Enum.Action.UNLOAD_AMMO, 'unload'], [Enum.Action.DROP_ONE_ROUND, 'drop 1'], [Enum.Action.DROP_FIVE_ROUNDS, 'drop 5']]
        readout.ammoHint = [AMMO_NAMES[player.ammoType], ...controls.map(([action, label]) => {
            const key = displayKey(binds, action)
            return key ? `${key} ${label}` : ''
        }).filter(Boolean)].join(' · ')
    }
    if (alive && player.alarmAbility) {
        const {activeMs, cooldownMs, berserkMs} = player.alarmAbility
        const key = displayKey(binds, Enum.Action.ALARM_ABILITY)
        const ability = player.isAttacker ? 'Lunge' : 'Panic sprint'
        if (activeMs > 0) {
            readout.ability = `${ability} · Active ${seconds(activeMs)}`
        } else if (cooldownMs > 0) {
            readout.ability = `${ability} · Ready in ${seconds(cooldownMs)}`
        } else if (feed !== null && feed < 25) {
            readout.ability = 'Lunge needs 25 feed'
        } else if (key) {
            const detail = player.isAttacker ? (feed === null ? '' : ' (25 feed)') : ' (keep held weapon, drop spare guns)'
            readout.ability = `${key} · ${ability}${detail}`
        } else {
            readout.ability = `Bind ${ability.toLowerCase()} in Settings`
        }
        if (feed !== null) {
            const meal = player.alarmAbility.meal
            if (meal) {
                const gain = meal.feed ? `+${meal.feed} feed` : 'Feed full'
                readout.status = `${meal.marked ? 'Marked hit' : 'Claw hit'} · ${gain}` + (meal.health ? ` · +${meal.health} HP` : '')
            } else if (state?.spotted?.length) {
                readout.status = 'Horde mark active · Follow the diamond'
            }
            if (!readout.hint) readout.hint = 'Claw hits earn 25 feed, or 50 on a marked survivor.'
            const hordeKey = displayKey(binds, Enum.Action.ALARM_HORDE)
            if (berserkMs > 0) {
                readout.horde = `Berserk · ${seconds(berserkMs)} remaining · Claw hits heal 15 HP`
            } else if (!hordeKey) {
                readout.horde = 'Bind Horde ability in Settings'
            } else if (feed >= 100) {
                readout.horde = `${hordeKey} · Berserk (100 feed)`
            } else if (role === 'Carrier') {
                readout.horde = feed >= 25
                    ? `${hordeKey} · Spot a survivor in your sights (25 feed)`
                    : 'Spot needs 25 feed'
            } else {
                readout.horde = 'Claw hits charge Berserk'
            }
        }
    }
    return readout
}

export class HUD {
    #game
    #buyMenu = null;
    #scoreBoard = null;
    #gameMenu = null;
    #killFeed = null;
    #hitFeedback = null;
    #roundDamageStat = null;
    #radar = null;
    #showAble = {
        showScore: false,
        showBuyMenu: false,
        showGameMenu: false,
    }
    #elements = {
        flash: null,
        score: null,
        scoreDetail: null,
        buyMenu: null,
        gameMenu: null,
        mouseCapture: null,
        canBuyIcon: null,
        canPlantIcon: null,
        haveDefuseKit: null,
        haveBomb: null,
        spectateUi: null,
        inventory: null,
        money: null,
        health: null,
        armor: null,
        armorType: null,
        ammo: null,
        infectionRole: null,
        deathmatchKills: null,
        deathmatchRespawn: null,
        deathmatchResult: null,
        deathmatchBack: null,
        rescueObjective: null,
        rescueRole: null,
        rescueProgress: null,
        rescueInstructions: null,
        zombieAlarm: null,
        messageTop: null,
        messageBottom: null,
        scoreMyTeam: null,
        scoreOpponentTeam: null,
        aliveMyTeam: null,
        aliveOpponentTeam: null,
        time: null,
        killFeed: null,
        cross: null,
        scope: null,
        scopeCross: null,
    }
    #flashInterval = null;
    #countDownTimeoutId = null;
    #scoreBoardData = null;
    #deathmatchStandings = []
    #weaponSlots = [Enum.InventorySlot.SLOT_PRIMARY, Enum.InventorySlot.SLOT_SECONDARY, Enum.InventorySlot.SLOT_KNIFE, Enum.InventorySlot.SLOT_TASER]
    #grenadeSlots = [Enum.InventorySlot.SLOT_GRENADE_DECOY, Enum.InventorySlot.SLOT_GRENADE_HE, Enum.InventorySlot.SLOT_GRENADE_MOLOTOV, Enum.InventorySlot.SLOT_GRENADE_SMOKE, Enum.InventorySlot.SLOT_GRENADE_FLASH]

    injectDependency(game) {
        this.#game = game
    }

    pause(msg, timeMs) {
        this.#startCountDown(timeMs)
        this.displayTopMessage(msg)
    }

    toggleBuyMenu() {
        this.#showAble.showBuyMenu = !this.#showAble.showBuyMenu
    }

    toggleGameMenu() {
        this.#showAble.showGameMenu = !this.#showAble.showGameMenu
    }

    toggleScore(enabled) {
        if (this.#showAble.showScore === enabled) return
        this.#showAble.showScore = enabled
        this.#elements.score.classList.toggle('hidden', !enabled)
        if (enabled) this.#elements.score.focus({preventScroll: true})
    }

    blocksMouseCapture() {
        return this.#showAble.showBuyMenu || this.#showAble.showGameMenu || this.#showAble.showScore
    }

    updateMouseCapture() {
        this.#elements.mouseCapture.classList.toggle('hidden', !this.#game.canCaptureMouse())
    }

    showScore() {
        this.#elements.score.classList.remove('hidden')
    }

    bombPlanted(detonationTimeSec) {
        this.#resetCountDown()
        this.#elements.time.innerText = '⚠️ 💣'
        this.displayBottomMessage(`<span class="text-danger">⚠️ Alert</span><br>The bomb has been planted.<br>${detonationTimeSec} seconds till detonation.`)
        setTimeout(() => this.clearBottomMessage(), 3000)
    }

    requestFullScoreBoardUpdate(scoreBoardData) {
        this.#scoreBoardData = scoreBoardData
    }

    updateRoundDamage(roundDamage, enemyPlayers) {
        this.#roundDamageStat.update(roundDamage, enemyPlayers, (player) => this.#scoreBoard.getPlayerLabel(player))
    }

    updateMyTeamPlayerMoney(playerData, money) {
        const moneyElement = this.#scoreBoard.getPlayerStatRowElement(playerData)?.querySelector('[data-money]')
        if (moneyElement) moneyElement.textContent = String(money)
    }

    spectatorHit(fromLeft, fromRight, fromFront, fromBack) {
        this.#hitFeedback.hit(fromLeft, fromRight, fromFront, fromBack)
    }

    showKill(playerCulprit, playerDead, wasHeadshot, playerMe, killedItemId) {
        this.#killFeed.showKill(playerCulprit, playerDead, wasHeadshot, playerMe, killedItemId, this.#game.isDeathmatch(), this.#game.isZombieAlarm())
    }

    showFlashBangScreen(fullFlashTimeMs = 1000, resetTimeMs = 3000) {
        clearTimeout(this.#flashInterval)
        const element = this.#elements.flash
        element.style.opacity = 1.0
        const timePortion = resetTimeMs / 100

        const callback = function () {
            element.style.opacity -= 0.01
            if (element.style.opacity < .01) {
                element.style.opacity = 0
            } else {
                setTimeout(callback, timePortion)
            }
        }
        this.#flashInterval = setTimeout(callback, fullFlashTimeMs)
    }

    updateCrossHair(scopeLevel, itemId) {
        const isSniper = itemId === Enum.ItemId.RifleAWP || getWeaponById(itemId)?.family === 'sniper'
        this.#elements.cross.style.opacity = (scopeLevel === 0 && !isSniper ? 1.0 : 0.0)
        this.#elements.scope.style.opacity = (scopeLevel === 0 ? 0.0 : 1.0)
    }

    scopeBlur(int) {
        this.#elements.scopeCross.style.filter = `blur(${int}px)`
    }

    roundStart(roundTimeMs) {
        this.#startCountDown(roundTimeMs)
    }

    #resetCountDown() {
        clearTimeout(this.#countDownTimeoutId)
    }

    #startCountDown(timeMs) {
        this.#resetCountDown()
        const deadline = performance.now() + Math.max(0, timeMs)
        const timeElement = this.#elements.time
        const renderTime = () => {
            const remaining = Math.max(0, deadline - performance.now())
            const seconds = Math.ceil(remaining / 1000)
            timeElement.textContent = formatRoundClock(remaining)
            if (remaining > 0) {
                this.#countDownTimeoutId = setTimeout(renderTime, Math.ceil(remaining - (seconds - 1) * 1000))
            }
        }
        renderTime()
    }

    startWarmup(timeMs) {
        this.displayTopMessage('Waiting for all players to connect')
        this.#startCountDown(timeMs)
    }

    displayTopMessage(msg) {
        this.#elements.messageTop.innerText = msg
    }

    displayBottomMessage(msg) {
        this.#elements.messageBottom.innerHTML = msg
    }

    clearAlerts() {
        this.clearTopMessage()
        this.clearBottomMessage()
        this.#elements.killFeed.innerHTML = ''
    }

    clearTopMessage() {
        this.#elements.messageTop.innerText = ''
    }

    clearBottomMessage() {
        this.#elements.messageBottom.innerHTML = ''
    }

    changeSpectatePlayer(player) {
        const name = this.#game.isZombieAlarm()
            ? `${this.#scoreBoard.getPlayerName(player.data, this.#game.playerMe.data)} · ${this.#game.getZombieAlarmRole(player)}`
            : this.#scoreBoard.getPlayerLabel(player.data)
        this.#elements.spectateUi.querySelector('span').textContent = name
    }

    setInfectionStatus(status) {
        this.#elements.infectionRole.textContent = status
        this.#elements.infectionRole.classList.remove('hidden')
        this.#elements.money.parentElement.classList.add('hidden')
    }

    setDeathmatchMode() {
        const {score, scoreMyTeam, aliveMyTeam, aliveOpponentTeam, money, deathmatchKills} = this.#elements
        for (const element of [scoreMyTeam.parentElement, aliveMyTeam, aliveOpponentTeam, money.parentElement]) {
            element.classList.add('hidden')
        }
        deathmatchKills.classList.remove('hidden')
        score.classList.add('deathmatch-scoreboard')
    }

    updateDeathmatchStandings(standings) {
        const previous = this.#deathmatchStandings
        if (standings.length === previous.length && standings.every((row, index) =>
            row.id === previous[index].id && row.kills === previous[index].kills && row.deaths === previous[index].deaths
        )) return

        this.#deathmatchStandings = standings
        this.#scoreBoard.updateDeathmatch(standings)
        const localId = this.#game.playerMe.getId()
        const kills = standings.find((row) => row.id === localId)?.kills ?? 0
        this.#elements.deathmatchKills.textContent = `${kills} ${kills === 1 ? 'kill' : 'kills'}`
    }

    setDeathmatchRespawning(respawning) {
        this.#elements.deathmatchRespawn.textContent = respawning ? 'Respawning…' : ''
        this.#elements.cross.classList.toggle('hidden', respawning)
        this.#elements.scope.classList.toggle('hidden', respawning)
    }

    showDeathmatchResult(message, backToLobby) {
        this.#resetCountDown()
        this.#elements.time.textContent = '00:00'
        const {deathmatchRespawn, deathmatchResult, deathmatchBack, gameMenu, score} = this.#elements
        deathmatchRespawn.textContent = ''
        gameMenu.classList.add('hidden')
        deathmatchResult.textContent = message
        deathmatchResult.classList.remove('hidden')
        deathmatchBack.classList.remove('hidden')
        deathmatchBack.addEventListener('click', backToLobby, {once: true})
        score.classList.add('deathmatch-finished')
        this.showScore()
        deathmatchBack.focus()
    }

    updateHostageRescue(hostages, player, binds) {
        const {rescueObjective, rescueRole, rescueProgress, rescueInstructions} = this.#elements
        const isAttacker = player.isAttacker()
        const rescued = hostages.filter((hostage) => hostage.rescued).length
        const progress = hostages.length > 0 ? `${rescued} / ${hostages.length} rescued` : ''
        const role = isAttacker ? 'Guard hostages' : 'Escort hostages'
        let instructions = ''

        if (hostages.length === 0 || rescued < hostages.length) {
            if (isAttacker) {
                instructions = 'Keep a hostage away from the teal extraction zone until time expires.'
            } else if (hostages.some((hostage) => !hostage.rescued && hostage.escortId === player.getId())) {
                instructions = 'You are escorting a hostage. Reach the teal extraction zone.'
            } else {
                const useKey = Object.keys(binds).find((key) => binds[key] === Enum.Action.USE)?.replace(/^(Key|Digit)/, '')
                instructions = useKey
                    ? `Aim at a nearby hostage and hold ${useKey}. Escort both to the teal zone.`
                    : 'Bind Use in settings to escort a hostage to extraction.'
            }
        }

        if (rescueRole.textContent !== role) rescueRole.textContent = role
        if (rescueProgress.textContent !== progress) rescueProgress.textContent = progress
        if (rescueInstructions.textContent !== instructions) rescueInstructions.textContent = instructions
        rescueObjective.classList.remove('hidden')
    }

    updateZombieAlarm(state, me, viewer, binds) {
        const {zombieAlarm, money, cross, scope} = this.#elements
        const teammates = me.isAlive() && !me.isAttacker() ? this.#game.getViewTeamPlayers().map(({data}) => data) : []
        const {clock, feed, stamina, ...readout} = getZombieAlarmReadout(state, me.data, this.#game.getZombieAlarmRole(me), this.#game.getZombieAlarmVariant(), binds, teammates)
        if (clock && this.#game.isPlaying() && !this.#game.isPaused()) {
            this.#resetCountDown()
            if (this.#elements.time.textContent !== clock) this.#elements.time.textContent = clock
        }
        const panel = zombieAlarm.root
        if (panel.classList.contains('hidden')) {
            panel.classList.remove('hidden')
            panel.closest('#hud-container').classList.add('zombie-alarm-active')
            money.parentElement.classList.add('hidden')
            this.#elements.spectateUi.firstChild.textContent = 'Spectating '
        }
        for (const [field, text] of Object.entries(readout)) {
            if (zombieAlarm[field].textContent !== text) zombieAlarm[field].textContent = text
        }
        const resource = stamina ?? feed
        zombieAlarm.feedRow.classList.toggle('hidden', resource === null)
        const label = stamina === null ? 'Feed' : stamina <= 25 ? 'Stamina · Exhausted' : stamina < 60 ? 'Stamina · Tired' : 'Stamina'
        if (resource !== null && zombieAlarm.feedLabel.textContent !== label) zombieAlarm.feedLabel.textContent = label
        if (resource !== null && zombieAlarm.feedMeter.value !== resource) {
            zombieAlarm.feedMeter.value = resource
            zombieAlarm.feedValue.textContent = `${resource} / 100`
        }
        panel.dataset.role = readout.role
        panel.classList.toggle('alarm-turning', me.isAlive() && !me.isAttacker() && Boolean(readout.status))
        zombieAlarm.reserves.parentElement.classList.toggle('hidden', readout.reserves === '')
        cross.classList.toggle('hidden', !viewer.isAlive())
        scope.classList.toggle('hidden', !viewer.isAlive())
    }

    equip(slotId, itemId, availableSlots) {
        const inventory = document.createDocumentFragment()
        for (const slot of this.#weaponSlots) {
            const item = availableSlots[slot]
            if (!item) continue

            const label = document.createElement('p')
            label.classList.toggle('highlight', slotId === slot)
            label.textContent = Enum.ItemIdToIcon[item.id] ?? '?'
            inventory.append(label)
        }
        const grenades = document.createElement('div')
        grenades.className = 'grenades'
        for (const slot of this.#grenadeSlots) {
            const item = availableSlots[slot]
            if (!item) continue

            const label = document.createElement('span')
            label.classList.toggle('highlight', slotId === slot)
            label.textContent = Enum.ItemIdToIcon[item.id] ?? '?'
            const count = Number(item.pcs)
            if (count > 1) {
                const quantity = document.createElement('span')
                quantity.className = 'count'
                quantity.textContent = `x${count}`
                label.append(quantity)
            }
            grenades.append(label)
        }
        inventory.append(grenades)
        this.#elements.inventory.replaceChildren(inventory)
    }

    updateHud(player) {
        if (this.#radar) {
            this.#radar.update(
                this.#game.getViewTeamPlayers(),
                this.#game.playerSpectate.getId(),
                this.#game.getPlayerSpectateRotation()[0],
                this.#game.playerMe.isAttacker() ? this.#game.bombDropPosition : null,
                this.#game.hostageRescue,
                this.#game.zombieAlarm?.field,
                this.#game.zombieAlarm?.barricades,
            )
        }
        if (this.#scoreBoardData !== null) {
            this.#scoreBoard.update(this.#scoreBoardData)
            this.#scoreBoardData = null
        }
        const buyer = this.#game.playerMe
        const canBuy = buyer.isAlive() && buyer.data.canBuy
        this.#elements.canBuyIcon.classList.toggle('hidden', !canBuy);
        this.#elements.canPlantIcon.classList.toggle('hidden', !player.canPlant);
        this.#elements.haveDefuseKit.classList.toggle('hidden', (player.slots[Enum.InventorySlot.SLOT_KIT] === undefined));
        this.#elements.haveBomb.classList.toggle('hidden', (player.slots[Enum.InventorySlot.SLOT_BOMB] === undefined));
        this.#elements.spectateUi.classList.toggle('hidden', this.#game.playerMe.getId() === this.#game.playerSpectate.getId());
        if (canBuy && this.#showAble.showBuyMenu) {
            const opening = this.#elements.buyMenu.classList.contains('hidden')
            this.#elements.buyMenu.classList.remove('hidden')
            this.#game.requestPointerUnLock()
            this.#buyMenu.refresh(buyer.data, this.#game.getTeamName(buyer.isAttacker()))
            if (opening) this.#buyMenu.focus()
        } else if (!this.#elements.buyMenu.classList.contains('hidden')) {
            this.#elements.buyMenu.classList.add('hidden')
            this.#showAble.showBuyMenu = false
        } else {
            this.#showAble.showBuyMenu = false
        }
        if (this.#showAble.showGameMenu) {
            this.#game.requestPointerUnLock()
            this.#gameMenu.show()
            this.#elements.gameMenu.classList.remove('hidden');
        } else if (!this.#elements.gameMenu.classList.contains('hidden')) {
            this.#gameMenu.close()
            this.#elements.gameMenu.classList.add('hidden');
            this.#showAble.showGameMenu = false
        }
        this.updateMouseCapture()

        this.#elements.money.innerText = player.money
        this.#elements.health.innerText = player.health
        this.#elements.armor.innerText = player.armor
        this.#elements.armorType.innerText = Enum.ArmorTypeIcon[player.armorType]
        const claws = this.#game.isZombieAlarm() && player.isAttacker
        const armed = !this.#game.isZombieAlarm() || player.health > 0
        this.#elements.inventory.classList.toggle('hidden', !armed || claws)
        this.#elements.ammo.classList.toggle('hidden', !armed)
        if (claws) {
            this.#elements.ammo.innerText = 'Claws'
        } else if (player.ammo === null) {
            this.#elements.ammo.innerText = Enum.ItemIdToName[player.item.id]
        } else {
            this.#elements.ammo.innerText = `${Enum.ItemIdToName[player.item.id]} \u00a0 ${player.ammo} / ${player.ammoReserve}`
        }

        if (!this.#game.isDeathmatch()) {
            const myTeamIndex = this.#game.playerMe.getTeamIndex()
            const otherTeamIndex = this.#game.playerMe.getOtherTeamIndex()
            this.#elements.scoreMyTeam.textContent = this.#game.score.score[myTeamIndex]
            this.#elements.scoreOpponentTeam.textContent = this.#game.score.score[otherTeamIndex]
            this.#elements.aliveMyTeam.textContent = this.#game.alivePlayers[myTeamIndex]
            this.#elements.aliveOpponentTeam.textContent = this.#game.alivePlayers[otherTeamIndex]
        }
    }

    createHud(elementHud, map, setting, alarm = false) {
        if (this.#elements.score) {
            throw new Error("HUD already created")
        }

        elementHud.innerHTML = `
        <div id="scope"><div class="scope-cross"></div></div>
        <div id="flash"></div>
    <div id="hud-container">
        <div id="cross"></div>
        <div id="hit-feedback"></div>
        <div id="mouse-capture" class="hidden">
            <button type="button" aria-describedby="mouse-capture-status">Capture mouse</button>
            <span id="mouse-capture-status" role="status">Esc releases the cursor</span>
        </div>
        <div id="scoreboard" class="hidden" role="region" aria-label="Scoreboard" tabindex="-1">
            <p id="deathmatch-result" class="hidden" role="status"></p>
            <div id="scoreboard-detail"></div>
            <button id="deathmatch-back" class="hidden" type="button" aria-describedby="deathmatch-result">Back to lobby</button>
        </div>
        <div id="deathmatch-respawn" role="status"></div>
        <div id="buy-menu" class="hidden" role="dialog" aria-modal="true" aria-labelledby="buy-menu-title"></div>
        <div id="game-menu" class="hidden"></div>
        <section>
            <div class="left">
                <div class="top">
                    <div id="radar">
                        <canvas id="radar-canvas"></canvas>
                    </div>
                    <div class="money bg"><span data-money>0</span> $ <span data-can-buy>🛒</span></div>
                    <div data-have-bomb class="hidden icons" style="margin:22px 4px;font-size:200%;color:#fdf46e"><span data-can-plant class="hidden">⬇&nbsp;</span>\uE031</div>
                    <div data-have-defuse-kit class="hidden icons" style="margin:22px 4px;font-size:200%;color:#5d8dea">\uE066</div>
                </div>
                <div class="bottom">
                    <div id="round-damage-stat"></div>
                    <div id="fps-stats" class="row"></div>
                    <div class="health row bg icons">
                        <div class="hp">
                            + <span data-health>100</span>
                        </div>
                        <div class="hp">
                            <span data-armor-type>♢️</span> <span data-armor>0</span>
                        </div>
                    </div>
                </div>
            </div>
            <div class="middle">
                <div class="timer">
                    <div class="team-me-alive"></div>
                    <div class="timer-center bg">
                        <div id="time">---</div>
                        <div class="row">
                            <div class="team-me-score">0</div>
                            <div class="team-opponent-score">0</div>
                        </div>
                        <div id="deathmatch-kills" class="hidden">0 kills</div>
                    </div>
                    <div class="team-opponent-alive"></div>
                </div>
                <div><span id="infection-role" class="bg hidden" role="status"></span></div>
                <div id="rescue-objective" class="hidden" role="status">
                    <div class="rescue-summary">
                        <strong id="rescue-role"></strong>
                        <span id="rescue-progress"></span>
                    </div>
                    <div id="rescue-instructions"></div>
                </div>
                <div id="zombie-alarm-status" class="hidden">
                    <div class="alarm-header">
                        <strong>Zombie-Alarm</strong>
                        <span data-alarm="variant"></span>
                        <strong data-alarm="role"></strong>
                    </div>
                    <div class="alarm-reserves hidden">Zombie reserves <strong data-alarm="reserves"></strong></div>
                    <div data-alarm="status" role="status"></div>
                    <div data-alarm="objective"></div>
                    <div data-alarm="delivery"></div>
                    <div data-alarm="hint"></div>
                    <div class="alarm-tips">
                        <div class="alarm-feed hidden">
                            <span id="alarm-resource-label">Feed</span>
                            <meter min="0" max="100" aria-labelledby="alarm-resource-label"></meter>
                            <span class="alarm-feed-value" aria-hidden="true">0 / 100</span>
                        </div>
                        <div data-alarm="fatigueHint"></div>
                        <div data-alarm="ammoHint"></div>
                        <div data-alarm="ability"></div>
                        <div data-alarm="horde"></div>
                    </div>
                </div>
                <div id="message-top"></div>
                <div id="message-bottom"></div>
                <div id="mode-spectate" class="hidden">Spectating player <span></span></div>
            </div>
            <div class="right">
                <div class="kill-feed icons">
                </div>
                <div class="inventory icons"></div>
                <div>
                    <span data-ammo class="ammo bg"></span>
                </div>
            </div>
        </section>
    </div>
    `;

        elementHud.style.setProperty('--flash-bang-color', setting.getFlashBangColor())
        elementHud.style.setProperty('--scope-size', setting.getScopeSize())
        setting.addUpdateCallback('hudColor', (newValue) => elementHud.style.setProperty('--hud-color', newValue))
        setting.update('hudColor', setting.getHudColor())
        setting.addUpdateCallback('hudColorShadow', (newValue) => elementHud.style.setProperty('--hud-color-shadow', newValue))
        setting.update('hudColorShadow', setting.getHudColorShadow())

        this.#elements.flash = elementHud.querySelector('#flash')
        this.#elements.score = elementHud.querySelector('#scoreboard')
        this.#elements.buyMenu = elementHud.querySelector('#buy-menu')
        this.#elements.gameMenu = elementHud.querySelector('#game-menu')
        this.#elements.mouseCapture = elementHud.querySelector('#mouse-capture')
        this.#elements.canBuyIcon = elementHud.querySelector('[data-can-buy]')
        this.#elements.canPlantIcon = elementHud.querySelector('[data-can-plant]')
        this.#elements.haveDefuseKit = elementHud.querySelector('[data-have-defuse-kit]')
        this.#elements.haveBomb = elementHud.querySelector('[data-have-bomb]')
        this.#elements.spectateUi = elementHud.querySelector('#mode-spectate')
        this.#elements.scoreDetail = elementHud.querySelector('#scoreboard-detail')
        this.#elements.inventory = elementHud.querySelector('.inventory')
        this.#elements.money = elementHud.querySelector('[data-money]')
        this.#elements.health = elementHud.querySelector('[data-health]')
        this.#elements.armor = elementHud.querySelector('[data-armor]')
        this.#elements.armorType = elementHud.querySelector('[data-armor-type]')
        this.#elements.ammo = elementHud.querySelector('[data-ammo]')
        this.#elements.infectionRole = elementHud.querySelector('#infection-role')
        this.#elements.deathmatchKills = elementHud.querySelector('#deathmatch-kills')
        this.#elements.deathmatchRespawn = elementHud.querySelector('#deathmatch-respawn')
        this.#elements.deathmatchResult = elementHud.querySelector('#deathmatch-result')
        this.#elements.deathmatchBack = elementHud.querySelector('#deathmatch-back')
        this.#elements.rescueObjective = elementHud.querySelector('#rescue-objective')
        this.#elements.rescueRole = elementHud.querySelector('#rescue-role')
        this.#elements.rescueProgress = elementHud.querySelector('#rescue-progress')
        this.#elements.rescueInstructions = elementHud.querySelector('#rescue-instructions')
        const alarmPanel = elementHud.querySelector('#zombie-alarm-status')
        this.#elements.zombieAlarm = {
            root: alarmPanel,
            feedRow: alarmPanel.querySelector('.alarm-feed'),
            feedLabel: alarmPanel.querySelector('#alarm-resource-label'),
            feedMeter: alarmPanel.querySelector('meter'),
            feedValue: alarmPanel.querySelector('.alarm-feed-value'),
        }
        for (const field of alarmPanel.querySelectorAll('[data-alarm]')) {
            this.#elements.zombieAlarm[field.dataset.alarm] = field
        }
        this.#elements.messageTop = elementHud.querySelector('#message-top')
        this.#elements.messageBottom = elementHud.querySelector('#message-bottom')
        this.#elements.scoreMyTeam = elementHud.querySelector('.team-me-score')
        this.#elements.scoreOpponentTeam = elementHud.querySelector('.team-opponent-score')
        this.#elements.aliveMyTeam = elementHud.querySelector('.team-me-alive')
        this.#elements.aliveOpponentTeam = elementHud.querySelector('.team-opponent-alive')
        this.#elements.time = elementHud.querySelector('#time')
        this.#elements.killFeed = elementHud.querySelector('.kill-feed')
        this.#elements.cross = elementHud.querySelector('#cross')
        this.#elements.scope = elementHud.querySelector('#scope')
        this.#elements.scopeCross = elementHud.querySelector('#scope .scope-cross')

        const crosshair = this.#elements.cross
        crosshair.innerText = setting.getCrosshairSymbol()
        const styleCrosshair = (color, size) => {
            crosshair.classList.toggle('default-reticle', setting.getCrosshairSymbol() === '✛' && color === '#d31b1b' && size === 40)
            crosshair.style.color = color
            crosshair.style.fontSize = size + 'px'
        }
        setting.addUpdateCallback('crosshairColor', color => styleCrosshair(color, setting.getCrosshairSize()))
        setting.update('crosshairColor', setting.getCrosshairColor())
        setting.addUpdateCallback('crosshairSize', size => styleCrosshair(setting.getCrosshairColor(), size))
        setting.update('crosshairSize', setting.getCrosshairSize())

        const game = this.#game
        this.#buyMenu = new BuyMenu(
            this.#elements.buyMenu,
            (itemId) => game.buyList.push(itemId),
            () => this.#showAble.showBuyMenu = false,
        )
        this.#scoreBoard = new ScoreBoard(game, this.#elements.scoreDetail)
        this.#gameMenu = new GameMenu(this.#elements.gameMenu, setting, this)
        this.#killFeed = new KillFeed(this.#scoreBoard, this.#elements.killFeed)
        this.#hitFeedback = new HitFeedback(elementHud.querySelector('#hit-feedback'))
        this.#roundDamageStat = new RoundDamageStat(elementHud.querySelector('#round-damage-stat'))

        const self = this
        const prepareRadar = (radarImage) => {
            const radarSquareCanvas = elementHud.querySelector('#radar-canvas')
            radarSquareCanvas.width = radarSquareCanvas.height = radarImage.width
            self.#radar = new Radar(radarSquareCanvas, radarImage, map.radar, game)
            setting.addUpdateCallback('radarZoom', (newValue) => self.#radar.setZoom(parseFloat(newValue), setting.getRadarAlwaysCentered()))
            setting.update('radarZoom', setting.getRadarZoom())
        }
        if (map.layout) {
            prepareRadar(createLayoutRadar(map.layout, alarm))
        } else {
            const radarImage = new Image()
            radarImage.onload = () => prepareRadar(radarImage)
            radarImage.src = `./resources/map/${map.name}.png`
        }
    }
}
