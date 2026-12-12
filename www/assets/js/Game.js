import * as THREE from 'three' // fixme try remove from game, maybe only allow import Vec3...
import {EventProcessor} from "./EventProcessor.js"
import {Player} from "./Player.js"
import {InventorySlot, SoundType} from "./Enums.js"
import {SoundRepository} from "./SoundRepository.js"
import {fatigueLevel} from './ZombieAlarmFatigue.js'
import {Utils} from "./Utils.js";

const HOSTAGE_ROUND_REASONS = {
    0: 'The opposing team was eliminated.',
    1: 'Time expired with a hostage still on the map.',
    4: 'Both hostages rescued.',
}

export class Game {
    #world
    #hud
    #stats
    #pointer
    #setting
    #playerAction
    #shouldRenderInsideTick
    #tick = 0
    #pendingState = null
    #pendingTicks = 0
    #hasServerClock = false
    #round = 1
    #roundHalfTime = null
    #paused = false
    #started = false
    #ended = false
    #lastRoundResult = ''
    #zombieAlarmSnapshotTime = 0
    #options = null
    #readyCallback
    #endCallback
    #soundRepository
    #hudDebounceTicks = 1
    #bombTimerId = null
    #eventProcessor
    #dropItems = {}
    #throwables = {}
    #volumetrics = {}
    #roundIntervalIds = []
    #roundDamage = {did: {}, got: {}}
    #playerSlotsVisibleModels = [
        InventorySlot.SLOT_KNIFE, InventorySlot.SLOT_PRIMARY, InventorySlot.SLOT_SECONDARY,
        InventorySlot.SLOT_BOMB, InventorySlot.SLOT_GRENADE_DECOY, InventorySlot.SLOT_GRENADE_MOLOTOV,
        InventorySlot.SLOT_GRENADE_SMOKE, InventorySlot.SLOT_GRENADE_FLASH, InventorySlot.SLOT_GRENADE_HE,
        InventorySlot.SLOT_TASER, InventorySlot.SLOT_KIT,
    ]
    score = null
    bombDropPosition = null
    hostageRescue = null
    zombieAlarm = null
    alivePlayers = [0, 0]
    buyList = []
    players = []
    playerMe = null
    playerSpectate = null

    constructor(world, hud, stats) {
        this.#world = world
        this.#hud = hud
        this.#stats = stats
        this.#eventProcessor = new EventProcessor(this)
        this.#soundRepository = new SoundRepository((...args) => world.playSound(...args))
    }

    #roundReset() {
        clearInterval(this.#bombTimerId)
        this.#roundIntervalIds.forEach((id) => clearInterval(id))
        this.#roundIntervalIds = []
        Object.keys(this.#dropItems).forEach((id) => this.itemPickUp(id))
        Object.keys(this.#throwables).forEach((id) => this.removeGrenade(id))
        for (const {parts} of Object.values(this.#volumetrics)) {
            for (const flame of Object.values(parts)) {
                this.#world.destroyObject(flame)
            }
        }
        this.#volumetrics = {}
        this.bombDropPosition = null
        this.#world.reset()
    }

    pause(msg, score, timeMs) {
        this.#paused = true
        console.log("Pause: " + msg + " for " + timeMs + "ms")
        this.#roundReset()

        this.#returnToPlayerView()
        const roundRespawns = !this.isInfection() && !this.isDeathmatch()
        this.players.forEach((player) => {
            if (player !== this.playerMe) {
                player.get3DObject().getObjectByName('figure').visible = true
            }
            if (roundRespawns) {
                player.respawn()
            }
        })
        if (!this.#started) {
            this.#gameStartOrHalfTimeOrEnd()
            this.#started = true
        }
        if (this.#roundHalfTime === this.#round + 1) {
            this.#world.playSound('voice/blanka-last_round_of_half.mp3', null, true)
        }
        this.#hud.pause(msg, timeMs)
        if (!this.isDeathmatch()) this.#updateScore(score)
    }

    unpause() {
        this.#paused = false
        this.#hud.clearTopMessage()
        this.#hud.updateRoundDamage(null)
        this.#roundDamage = {did: {}, got: {}}
        console.log("Game unpause")
    }

    end(msg, matchComplete = false) {
        this.#ended = true
        this.#pendingState = null
        this.#pendingTicks = 0
        console.log('Game ended')
        this.#gameStartOrHalfTimeOrEnd()
        if (this.#endCallback) {
            const result = matchComplete && this.#lastRoundResult
            this.#endCallback(result ? `${msg}\n${result}` : msg, matchComplete)
        }
    }

    endDeathmatch(winnerIds) {
        const winners = winnerIds.map((id) => this.getDeathmatchPlayerName(id))
        let message = 'Deathmatch complete.'
        if (winners.length > 1) {
            message = `Tie for first (${winners.join(', ')}).`
        } else if (winners.length === 1) {
            message = winnerIds[0] === this.playerMe.getId() ? 'You win!' : `${winners[0]} wins!`
        }
        this.end(message, true)
    }

    roundStart(aliveAttackers, aliveDefenders) {
        console.log("Starting round " + this.#round)
        this.#lastRoundResult = ''
        this.alivePlayers[0] = aliveDefenders
        this.alivePlayers[1] = aliveAttackers
        this.#hud.clearAlerts()
        this.#hud.roundStart(this.#options.setting.round_time_ms)
    }

    roundEnd(attackersWins, newRoundNumber, score, reason) {
        const winner = this.getTeamName(attackersWins)
        console.log("Round " + this.#round + " ended. Round wins: " + winner)
        this.#round = newRoundNumber
        let reasonText = this.isHostageRescue() ? HOSTAGE_ROUND_REASONS[reason] : null
        if (this.isZombieAlarm()) {
            if (reason === 5) reasonText = 'Evacuation complete.'
            if (reason === 1) reasonText = this.getZombieAlarmVariant() === 'objective'
                ? 'The survivors ran out of time to escape.'
                : 'The survivors held out until time expired.'
        }
        const result = reasonText ? `${winner} win. ${reasonText}` : `${winner} win`
        if (this.isHostageRescue() || this.isZombieAlarm()) this.#lastRoundResult = result
        this.#hud.displayTopMessage(result)
        this.#updateScore(score)
        const roundOpponents = this.isInfection()
            ? this.players.filter((player) => this.#roundDamage.did[player.getId()] || this.#roundDamage.got[player.getId()])
            : this.getEnemyPlayers()
        this.#hud.updateRoundDamage(this.#roundDamage, roundOpponents)
    }

    #updateScore(score) {
        this.score = score
        this.#hud.requestFullScoreBoardUpdate(score)
    }

    isInfection() {
        return this.isZombieAlarm() || this.#options?.setting?.infection_respawn_ms > 0
    }

    getZombieAlarmVariant() {
        return this.zombieAlarm?.variant || this.#options?.setting?.zombie_alarm_variant || null
    }

    isZombieAlarm() {
        return Boolean(this.getZombieAlarmVariant())
    }

    getZombieAlarmRole(player) {
        if (!player.isAttacker()) return 'Survivor'
        return this.zombieAlarm?.carriers?.includes(player.getId()) ? 'Carrier' : 'Zombie'
    }

    canUseAlarmHorde() {
        return this.isZombieAlarm() && this.playerMe?.isAlive() && this.playerMe.isAttacker()
            && Number.isFinite(this.playerMe.data.alarmAbility?.feed)
    }

    isDeathmatch() {
        return this.#options?.setting?.deathmatch_respawn_ms > 0
    }

    getDeathmatchPlayerName(id) {
        if (id === this.playerMe.getId()) return 'You'
        return `${this.players[id]?.data.isBot ? 'Bot' : 'Player'} ${Number(id)}`
    }

    isHostageRescue() {
        return this.#options?.setting?.hostage_rescue_enabled === true
    }

    getTeamName(isAttacker) {
        if (this.isInfection()) {
            return isAttacker ? 'Zombies' : 'Survivors'
        }
        return isAttacker ? 'Attackers' : 'Defenders'
    }

    halfTime() {
        this.#gameStartOrHalfTimeOrEnd()
    }

    #gameStartOrHalfTimeOrEnd() {
        this.#world.playSound('538422__rosa-orenes256__referee-whistle-sound.wav', null, true)
    }

    playerHit(data, wasHeadshot) {
        const playerHitId = data.player
        if (playerHitId === this.playerSpectate.getId()) {
            const anglePlayer = Math.round(this.getPlayerSpectateRotation()[0])
            const camera = this.#world.getCamera()

            const cameraPosition = new THREE.Vector3()
            camera.getWorldPosition(cameraPosition)
            cameraPosition.z = Math.abs(cameraPosition.z)

            const angleHit = Utils.radianToDegree(Math.atan2(data.extra.origin.x - cameraPosition.x, data.extra.origin.z - cameraPosition.z))
            const delta = Utils.smallestDeltaAngle(anglePlayer, angleHit)
            this.#hud.spectatorHit(
                (delta < -30 && delta > -150),
                (delta > 30 && delta < 150),
                (Math.abs(delta) <= 40),
                (Math.abs(delta) >= 120),
            )

            // Update hit position for better audio feedback
            const rotate = Utils.rotatePointY(angleHit, 0, 10)
            data.position.x = cameraPosition.x + rotate[0]
            data.position.y = cameraPosition.y + (Math.sign(data.extra.origin.y - cameraPosition.y) * 3)
            data.position.z = cameraPosition.z + rotate[1]
        } else {
            this.#world.bulletPlayerHit(data.position, wasHeadshot)
        }

        if (this.isDeathmatch()) return

        const damage = data.extra.damage
        const myId = this.playerMe.getId()
        const attackerId = data.extra.shooter
        if (playerHitId === myId) {
            if (!this.#roundDamage.got[attackerId]) {
                this.#roundDamage.got[attackerId] = []
            }
            this.#roundDamage.got[attackerId].push(damage)
        } else if (attackerId === myId) {
            if (!this.#roundDamage.did[playerHitId]) {
                this.#roundDamage.did[playerHitId] = []
            }
            this.#roundDamage.did[playerHitId].push(damage)
        }
    }

    processSound(data) {
        const spectatorId = this.playerSpectate.getId()
        if (this.isZombieAlarm() && this.playerSpectate.isAttacker() && data.player === spectatorId
            && (data.type === SoundType.ITEM_ATTACK || data.type === SoundType.ITEM_ATTACK2)) {
            this.#world.strikeWithZombieClaws()
        }
        if (data.type === SoundType.ITEM_ATTACK) {
            this.#world.itemAttack(this.players[data.player], data.item, (data.player === spectatorId))
        }
        if (data.type === SoundType.BULLET_HIT) {
            if (data.player) {
                this.playerHit(data, false)
            } else {
                this.#world.bulletWallHit(data.extra.origin, data.position, data.item)
            }
        } else if (data.type === SoundType.BULLET_HIT_HEADSHOT) {
            this.playerHit(data, true)
        }
        if (data.type === SoundType.FLAME_PLAYER_HIT) {
            this.playerHit(data, false)
        }
        if (data.type === SoundType.ITEM_PICKUP) {
            this.itemPickUp(data.extra.id)
        }
        if (data.type === SoundType.FLAME_SPAWN) {
            this.spawnFlame(data.position, data.extra.height, data.extra.id, `${data.position.x}-${data.position.y}-${data.position.z}`)
        }
        if (data.type === SoundType.SMOKE_SPAWN) {
            this.spawnSmoke(data.position, data.extra.height, data.extra.id, `${data.position.x}-${data.position.y}-${data.position.z}`)
        }
        if (data.type === SoundType.FLAME_EXTINGUISH) {
            this.destroyFlame(data.extra.id, `${data.position.x}-${data.position.y}-${data.position.z}`)
        }
        if (data.type === SoundType.SMOKE_FADE) {
            this.smokeFade(data.extra.id)
        }
        if (data.type === SoundType.ITEM_DROP_AIR || data.type === SoundType.ITEM_DROP_LAND) {
            const item = this.#dropItems[data.extra.id]
            if (!item) return
            if (data.type === SoundType.ITEM_DROP_AIR) {
                item.rotation.x -= 0.1
                item.rotation.y -= 0.1
                item.rotation.z -= 0.1
            } else {
                if (data.item.slot === InventorySlot.SLOT_BOMB) this.bombDropPosition = data.position
                item.rotation.set(0, 0, 0)
                item.rotateOnWorldAxis(new THREE.Vector3(0, 1, 0), Math.random() * 6.28)
            }
            item.position.set(data.position.x, data.position.y, -data.position.z)
        }
        if (data.type === SoundType.BOMB_DEFUSED || data.type === SoundType.BOMB_EXPLODED) {
            clearInterval(this.#bombTimerId)
        }
        if (data.type === SoundType.GRENADE_AIR || data.type === SoundType.GRENADE_BOUNCE || data.type === SoundType.GRENADE_LAND) {
            const grenade = this.#throwables[data.extra.id]
            grenade.rotation.x += 0.1
            grenade.rotation.y += 0.1
            grenade.rotation.z += 0.1
            grenade.position.set(data.position.x, data.position.y, -data.position.z)

            if (data.type === SoundType.GRENADE_LAND) {
                this.#grenadeLand(data.extra.id, data.item, data.player, data.position, data.extra.flashed)
            }
        }

        this.#soundRepository.play(data, spectatorId, this.#tick)
    }

    #grenadeLand(throwableId, item, playerId, position, flashed) {
        const game = this
        if (item.slot === InventorySlot.SLOT_GRENADE_DECOY) {
            const player = this.players[playerId]
            const soundItem = player.data.slots[InventorySlot.SLOT_PRIMARY] ? player.data.slots[InventorySlot.SLOT_PRIMARY] : (player.data.slots[InventorySlot.SLOT_SECONDARY] ? player.data.slots[InventorySlot.SLOT_SECONDARY] : player.data.slots[InventorySlot.SLOT_KNIFE])
            const soundName = this.#soundRepository.getItemAttackSound(soundItem)

            const world = this.#world
            let endTime = Date.now() + 15 * 1E3
            const callback = function () {
                world.playSound(soundName, position, false)
                if (Date.now() > endTime) {
                    game.removeGrenade(throwableId)
                    return
                }
                game.#roundIntervalIds.push(setTimeout(callback, Math.random() * 1000))
            }
            game.#roundIntervalIds.push(setTimeout(callback, 100))
            return
        }
        if (item.slot === InventorySlot.SLOT_GRENADE_FLASH) {
            if (Array.isArray(flashed)) {
                if (flashed.includes(this.playerSpectate.getId())) this.#hud.showFlashBangScreen()
                this.removeGrenade(throwableId)
                return
            }
            const grenade = this.#throwables[throwableId]?.getObjectByName('collider')
            if (!grenade) return
            const sight = this.playerSpectate.sightNode
            const sightPosition = sight.getWorldPosition(new THREE.Vector3())
            const direction = grenade.getWorldPosition(new THREE.Vector3()).sub(sightPosition).normalize()
            if (this.#world.getCamera().getWorldDirection(new THREE.Vector3()).dot(direction) <= 0) { // flash behind spectator
                this.removeGrenade(throwableId)
                return
            }

            const ray = new THREE.Raycaster(sightPosition, direction)
            ray.layers.set(Utils.LAYER_WORLD)
            grenade.layers.set(Utils.LAYER_WORLD)
            const intersects = ray.intersectObjects([grenade, this.getScene()])
            if (intersects.length >= 1 && intersects[0].object === grenade) {
                this.#hud.showFlashBangScreen()
            }
            this.removeGrenade(throwableId)
            return
        }
        if (item.slot === InventorySlot.SLOT_GRENADE_HE) {
            this.removeGrenade(throwableId) // fixme add some cool effect
            return
        }

        game.#roundIntervalIds.push(setTimeout(() => this.removeGrenade(throwableId), 500))
    }

    itemDrop(item, id) {
        const model = this.#world.itemDropped(item)
        this.#dropItems[id] = model
    }

    itemPickUp(id) {
        const dropItem = this.#dropItems[id]
        this.#world.destroyObject(dropItem)
        delete this.#dropItems[id]
    }

    spawnGrenade(item, id, radius) {
        this.#throwables[id] = this.#world.spawnGrenade(item, radius)
    }

    removeGrenade(id) {
        const grenade = this.#throwables[id]
        this.#world.destroyObject(grenade)
        delete this.#throwables[id]
    }

    grillStart(fireId, position, size, maxTimeMs, maxPartCount) {
        this.#volumetrics[fireId] = {size, parts: {}}
        this.#world.playSound('338301_4811732-lq.mp3', position, false)
    }

    spawnFlame(point, height, fireId, partId) {
        const fire = this.#volumetrics[fireId]
        if (!fire) return
        const {size, parts} = fire
        height = Utils.lerp(height, Utils.randomInt(16, 26), Math.min(Math.sqrt(1 + Object.keys(parts).length) / Utils.randomInt(7, 9), 1))
        parts[partId] = this.#world.spawnFlame(point, size, height)
    }

    destroyFlame(fireId, flameId) {
        const fire = this.#volumetrics[fireId]
        if (!fire) return
        this.#world.destroyObject(fire.parts[flameId])
        delete fire.parts[flameId]
    }

    smokeStart(smokeId, position, size, maxTimeMs, maxPartCount) {
        this.#world.initSmoke(smokeId, size, maxPartCount)
    }

    spawnSmoke(point, height, smokeId, partId) {
        this.#world.spawnSmoke(point, height, smokeId)
    }

    smokeFade(smokeId) {
        const game = this
        const intervalId = setInterval(function () {
            if (game.#world.fadeSmoke(smokeId)) {
                clearInterval(intervalId)
            }
        }, 50)
        this.#roundIntervalIds.push(intervalId)
    }

    bombPlanted(timeMs, position) {
        const world = this.#world
        world.spawnBomb(position)
        this.bombDropPosition = position

        const bombSecCount = Math.ceil(timeMs / 1000)
        this.#hud.bombPlanted(bombSecCount)

        const tenSecWarningSecCount = Math.round(timeMs / 1000 - 10)
        let tickSecondsCount = 0
        let bombTimerId = setInterval(function () {
            if (tickSecondsCount === bombSecCount) {
                clearInterval(bombTimerId)
            }
            if (tickSecondsCount === tenSecWarningSecCount) {
                world.playSound('88532__northern87__woosh-northern87.wav', null, true)
            }
            world.playSound('536422__rudmer-rotteveel__setting-electronic-timer-1-beep.wav', position, false)
            tickSecondsCount++
        }, 1000)
        this.#bombTimerId = bombTimerId
    }

    getRoundNumber() {
        return this.#round
    }

    isPaused() {
        return this.#paused
    }

    isPlaying() {
        return this.#started
    }

    onReady(callback) {
        this.#readyCallback = callback
    }

    onEnd(callback) {
        this.#endCallback = callback
    }

    gameStart(options) {
        this.#options = options
        Utils.tickMs = options.tickMs
        if (options.setting.swap_teams_at_halftime !== false && options.setting.max_rounds > 1) {
            this.#roundHalfTime = Math.floor(options.setting.max_rounds / 2) + 1
        }
        this.#hud.startWarmup(options.warmupSec * 1000)

        const playerId = options.playerId
        if (this.players[playerId]) {
            throw new Error("My Player is already set!")
        }

        this.playerMe = new Player(options.player, this.#world.createPlayerMe())
        this.players[playerId] = this.playerMe
        this.playerSpectate = this.playerMe
        if (this.isZombieAlarm()) {
            this.#updateZombieAlarmView()
        } else if (this.isInfection()) {
            this.#hud.setInfectionStatus(this.playerMe.isAttacker() ? 'Zombie' : 'Survivor')
        }
        if (this.isDeathmatch()) this.#hud.setDeathmatchMode()

        if (this.#readyCallback) {
            this.#readyCallback(this.#options)
        }
    }

    playerKilled(playerIdDead, playerIdCulprit, wasHeadshot, killItemId) {
        const culpritPlayer = this.players[playerIdCulprit]
        const deadPlayer = this.players[playerIdDead]

        if (!culpritPlayer || !deadPlayer) return

        const roundElimination = !this.isInfection() && !this.isDeathmatch()
        if (roundElimination) {
            deadPlayer.died()
            this.alivePlayers[deadPlayer.getTeamIndex()]--
        }

        this.#hud.showKill(
            culpritPlayer.data,
            deadPlayer.data,
            wasHeadshot,
            this.playerMe.data,
            killItemId
        )

        if (roundElimination && playerIdDead === this.playerSpectate.getId()) {
            this.requestPointerUnLock()
            this.spectatePlayer()
        }
    }

    #returnToPlayerView(vertical = 0) {
        if (this.playerSpectate !== this.playerMe) {
            this.playerSpectate.get3DObject().getObjectByName('figure').visible = true
        }
        const camera = this.#world.getCamera()
        camera.rotation.set(
            Utils.serverVerticalRotationToThreeRadian(vertical),
            Utils.serverHorizontalRotationToThreeRadian(this.playerMe.data.look.horizontal),
            0
        )
        this.playerMe.sightNode.add(camera)
        this.#pointer?.reset()
        this.playerSpectate = this.playerMe
    }

    #restoreRespawnView(vertical = 0) {
        this.#returnToPlayerView(vertical)
        this.#playerAction.resetStates()
        this.#pointer.pointerSpeed = this.#setting.getSensitivity()
        this.#world.updateCameraZoom(1)
        this.#world.getCamera().getObjectByName('pov-item').visible = true
        this.equip(this.playerMe.data.item.slot)
        this.#hud.updateCrossHair(0, this.playerMe.data.item.id)
        this.#hud.scopeBlur(0)
    }

    #syncDeathmatchPlayer(wasAlive) {
        const alive = this.playerMe.isAlive()
        if (alive === wasAlive) return

        this.#hud.setDeathmatchRespawning(!alive)
        if (alive) {
            this.#restoreRespawnView(this.playerMe.data.look.vertical)
        } else {
            this.#playerAction.resetStates()
            this.#pointer.pointerSpeed = 0
            this.#world.updateCameraZoom(1)
            this.#world.getCamera().getObjectByName('pov-item').visible = false
        }
    }

    #syncInfectionPlayer(wasAlive, wasZombie) {
        this.alivePlayers[0] = 0
        this.alivePlayers[1] = 0
        this.players.forEach((player) => {
            if (player.isAlive()) {
                this.alivePlayers[player.getTeamIndex()]++
            }
        })

        const alive = this.playerMe.isAlive()
        const zombie = this.playerMe.isAttacker()
        if (alive) {
            if (!wasAlive || wasZombie !== zombie) {
                this.#restoreRespawnView(this.isZombieAlarm() ? this.playerMe.data.look.vertical : 0)
                if (!this.isZombieAlarm()) this.#hud.setInfectionStatus(zombie ? 'Zombie' : 'Survivor')
            }
            return
        }

        if (wasAlive) {
            // Keep pointer lock through spectating so aiming resumes at spawn.
            this.#pointer.pointerSpeed = 0
            if (this.isZombieAlarm()) {
                this.#playerAction.resetStates()
            } else {
                this.#hud.setInfectionStatus(zombie ? 'Zombie eliminated' : 'Respawning as a zombie')
            }
        }
        if (this.playerSpectate !== this.playerMe &&
            (!this.playerSpectate.isAlive() || this.playerSpectate.getTeamIndex() !== this.#viewTeamIndex())) {
            this.#returnToPlayerView()
        }
        if (this.playerSpectate === this.playerMe) {
            this.spectatePlayer()
            if (this.isZombieAlarm() && this.playerSpectate === this.playerMe) {
                this.#world.updateCameraZoom(1)
                this.#world.getCamera().getObjectByName('pov-item').visible = false
            }
        }
    }

    spectatePlayer(directionNext = true) {
        if (this.isDeathmatch() || this.playerMe.isAlive() || this.alivePlayers[this.#viewTeamIndex()] === 0) {
            return
        }

        const myId = this.playerSpectate.getId()
        let aliveAvailableSpectateMates = this.getViewTeamPlayers().filter((player) => player.isAlive() && myId !== player.getId())
        if (aliveAvailableSpectateMates.length === 0) {
            return
        }

        const zombieAlarm = this.isZombieAlarm()
        const ids = aliveAvailableSpectateMates.map((player) => player.getId())
        if (zombieAlarm) {
            ids.sort((a, b) => a - b)
        } else {
            ids.sort()
        }
        if (!directionNext) {
            ids.reverse()
        }

        const playerId = ids.find((id) => zombieAlarm && directionNext ? id > myId : id < myId) ?? ids[0]

        const camera = this.#world.getCamera()
        camera.rotation.set(0, 0, 0)

        const player = this.players[playerId]
        player.sightNode.add(camera)
        player.get3DObject().getObjectByName('figure').visible = false

        if (this.playerSpectate.isAlive()) {
            this.playerSpectate.get3DObject().getObjectByName('figure').visible = true
        }
        this.playerSpectate = player

        this.equip(this.isZombieAlarm() ? player.data.item.slot : player.getEquippedSlotId())
        if (this.isZombieAlarm()) this.#applyZombieAlarmViewScope(player)
        this.#hud.changeSpectatePlayer(player)
    }

    #applyZombieAlarmViewScope(player) {
        const scope = player.data.scopeLevel ?? 0
        this.#world.updateCameraZoom(Utils.scopeLevelToZoom(scope))
        this.#world.getCamera().getObjectByName('pov-item').visible = scope === 0
        this.#hud.updateCrossHair(scope, player.data.item.id)
        this.#hud.scopeBlur(0)
    }

    #updateZombieAlarmView() {
        const localId = this.playerMe.getId()
        const viewer = this.playerSpectate
        const zombieVision = viewer.isAttacker() || (
            !viewer.isAlive() && this.zombieAlarm?.respawning?.includes(localId) === true
        )
        const spots = []
        const hunting = !this.#paused && viewer === this.playerMe && viewer.isAlive() && viewer.isAttacker()
        for (const target of this.players) {
            if (!target || target === this.playerMe) continue
            const fatigue = hunting && target.isAlive() && !target.isAttacker() ? fatigueLevel(target.data.alarmAbility?.stamina) : null
            this.#world.updatePlayerOutfit(target, target.isAttacker(), this.getZombieAlarmRole(target),
                fatigue)
        }
        if (hunting) {
            const age = performance.now() - this.#zombieAlarmSnapshotTime
            for (const {id, ms} of this.zombieAlarm?.spotted ?? []) {
                const target = this.players[id]
                if (ms <= age || !target?.isAlive() || target.isAttacker()) continue
                const position = target.getSightPositionThreeVector()
                position.y += 33
                spots.push({id, ms: ms - age, position})
            }
        }
        const field = this.zombieAlarm?.field ?? null
        const holder = this.players[field?.objective?.carrierId]
        const payloadHolder = holder?.isAlive() && holder !== viewer ? holder.get3DObject() : null
        this.#world.updateZombieAlarm(field, zombieVision, this.zombieAlarm?.barricades, spots, this.zombieAlarm?.furniture, payloadHolder)
        this.#hud.updateZombieAlarm(this.zombieAlarm, this.playerMe, viewer, this.#setting.getBinds())
    }

    createPlayer(data) {
        if (this.players[data.id]) {
            throw new Error('Player already exist with id ' + data.id)
        }

        const player = new Player(data)
        const opponentOutfit = this.isDeathmatch() || (this.isInfection() ? data.isAttacker : this.playerMe.isAttacker() !== data.isAttacker)
        this.#world.spawnPlayer(player, opponentOutfit)
        this.players[data.id] = player
        return player
    }

    equip(slotId) {
        if (!this.playerSpectate.data.slots[slotId]) {
            return false
        }

        this.playerSpectate.equip(slotId)
        const item = this.playerSpectate.data.slots[slotId]
        const povItems = this.#world.getCamera().getObjectByName('pov-item')
        povItems.children.forEach((mesh) => mesh.visible = false)

        if (this.isZombieAlarm() && this.playerSpectate.isAttacker()) {
            this.#world.showZombieClaws(this.getZombieAlarmRole(this.playerSpectate) === 'Carrier')
        } else {
            let model = povItems.getObjectByName(`item-${item.id}`)
            if (!model) {
                model = this.#world.getModelForItem(item)
                povItems.add(model)
            }
            model.children.forEach((root) => root.visible = false)
            model.getObjectByName('pov').visible = true
            model.visible = true
        }

        this.#hud.equip(slotId, item.id, this.playerSpectate.data.slots)
        return true
    }

    switchHands() {
        const povItem = this.#world.getCamera().getObjectByName('pov-item')
        povItem.scale.x *= -1
        povItem.position.x *= -1
    }

    clearDecals() {
        this.#world.clearDecals()
    }

    getScene() {
        return this.#world.getScene()
    }

    intersectWorld(raycaster) {
        return this.#world.intersectWorld(raycaster)
    }

    receiveState(message, control, send) {
        let state
        try {
            state = JSON.parse(message)
            if (!Array.isArray(state?.players) || !Array.isArray(state.events)) {
                throw new Error('Expected players and events')
            }
        } catch (error) {
            this.end('Cannot read game state. ' + error.message)
            return
        }
        if (control) send(control.getTickAction())
        // Each snapshot supersedes previous poses. Events must run in order against their own snapshot.
        this.#pendingState = state
        if (Number.isSafeInteger(state.elapsedTicks) && state.elapsedTicks > 0) {
            this.#pendingTicks += state.elapsedTicks
            this.#hasServerClock = true
        } else {
            this.#pendingTicks++
        }
        if (this.#shouldRenderInsideTick !== false || state.events.length > 0) this.flushPendingState()
        return state.events.length === 0
    }

    flushPendingState() {
        if (!this.#pendingState) return
        const state = this.#pendingState
        const ticks = this.#pendingTicks
        this.#pendingState = null
        this.#pendingTicks = 0
        this.tick(state, ticks)
    }

    tick(state, ticks = 1) {
        this.#stats?.begin()
        this.#tick += ticks
        const game = this
        if (state.zombieAlarm) {
            this.zombieAlarm = state.zombieAlarm
            this.#zombieAlarmSnapshotTime = performance.now()
        }

        if (this.#options !== null) {
            const wasAlive = this.playerMe.isAlive()
            const wasAttacker = this.playerMe.isAttacker()
            state.players.forEach(function (serverState) {
                let player = game.players[serverState.id]
                if (player === undefined) {
                    player = game.createPlayer(serverState)
                }
                game.updatePlayerData(player, serverState)
            })
            if (this.isInfection() && state.players.length > 0) {
                this.#syncInfectionPlayer(wasAlive, wasAttacker)
            }
            if (this.isDeathmatch()) {
                this.#syncDeathmatchPlayer(wasAlive)
                if (Array.isArray(state.deathmatch?.standings)) {
                    this.#hud.updateDeathmatchStandings(state.deathmatch.standings)
                }
            }
        }
        state.events.forEach(function (event) {
            game.#eventProcessor.process(event)
        })

        if (!this.#ended && this.isHostageRescue()) {
            this.hostageRescue = state.hostageRescue ?? null
            this.#world.updateHostageRescue(this.hostageRescue, this.playerSpectate.getId())
            this.#hud.updateHostageRescue(this.hostageRescue?.hostages ?? [], this.playerMe, this.#setting.getBinds())
        }
        if (!this.#ended && this.playerMe && this.isZombieAlarm()) {
            this.#updateZombieAlarmView()
        }

        if (!this.#ended) this.#render(ticks)
        this.#stats?.end()
    }

    updatePlayerData(player, serverState) {
        const playerObject = player.get3DObject()
        player.sightNode.position.y = serverState.sight
        playerObject.position.set(serverState.position.x, serverState.position.y, -serverState.position.z)

        const deathmatch = this.isDeathmatch()
        const infection = this.isInfection()
        const zombieAlarm = this.isZombieAlarm()
        const alive = serverState.health > 0
        const wasAlive = player.isAlive()
        if (!deathmatch || alive) this.#updateScopeState(player, serverState.scopeLevel)
        if (deathmatch || infection) {
            const changedTeam = infection && player.isAttacker() !== serverState.isAttacker
            if (alive && (!wasAlive || changedTeam)) {
                player.respawn()
            }
            playerObject.visible = alive
            if (changedTeam || (zombieAlarm && wasAlive !== alive)) {
                if (changedTeam && !zombieAlarm && player !== this.playerMe) {
                    this.#world.updatePlayerOutfit(player, serverState.isAttacker)
                }
                if (this.score) {
                    this.#hud.requestFullScoreBoardUpdate(this.score)
                }
            }
        }
        if (!deathmatch && player.data.isAttacker === this.playerMe.data.isAttacker && player.data.money !== serverState.money) {
            this.#hud.updateMyTeamPlayerMoney(player.data, serverState.money)
        }
        player.updateData(serverState)

        if (this.playerSpectate.getId() === serverState.id && this.playerSpectate.isInventoryChanged(serverState)) {
            this.equip(serverState.item.slot)
        }
        if (this.playerMe.getId() !== serverState.id) {
            this.updateOtherPlayersModels(player, serverState)
        }
        if (zombieAlarm && this.playerSpectate === player && player.isAttacker() && alive) {
            this.#world.showZombieClaws(this.getZombieAlarmRole(player) === 'Carrier')
        }
    }

    updateOtherPlayersModels(player, data) {
        const playerObject = player.get3DObject()
        playerObject.rotation.y = Utils.serverHorizontalRotationToThreeRadian(data.look.horizontal)
        player.sightNode.rotation.x = Utils.serverVerticalRotationToThreeRadian(data.look.vertical)

        const hand = player.handNode
        if (hand.children.length) {
            hand.children[0].rotation.y = Utils.serverVerticalRotationToThreeRadian(Math.max(Math.min(data.look.vertical, 50), -50)) // cap hand item vertical look rotation
        }

        player.animate()
        if (player.isInventoryChanged(data)) {
            this.#otherPlayersInventoryChanged(player, data)
            player.equip(data.item.slot)
        }
        if (this.isZombieAlarm() && data.isAttacker && hand.children.length) {
            hand.children[0].visible = false
        }
    }

    #otherPlayersInventoryChanged(player, data) {
        const world = this.#world
        const hand = player.handNode
        const belt = player.get3DObject().getObjectByName('belt')

        if (hand.children.length === 1) {
            const lastHandItemModel = hand.children[0]
            lastHandItemModel.rotation.set(0, 0, 0)
            belt.getObjectByName(`slot-${lastHandItemModel.userData.slot}`).add(lastHandItemModel)
        } else if (hand.children.length > 1) {
            throw new Error("Too many items in hands?")
        }

        this.#playerSlotsVisibleModels.forEach(function (slotId) {
            const item = data.slots[slotId]
            const beltSlot = belt.getObjectByName(`slot-${slotId}`)
            beltSlot.children.forEach((model) => model.visible = false)
            if (!item) { // do not have slotID filled
                return
            }

            let itemModel = beltSlot.getObjectByName(`item-${item.id}`)
            if (!itemModel) {
                itemModel = world.getModelForItem(item)
                beltSlot.add(itemModel)
            }
            itemModel.children.forEach((root) => root.visible = false)
            itemModel.getObjectByName('item').visible = true
            itemModel.visible = true
        })

        const modelInHand = belt.getObjectByName(`slot-${data.item.slot}`).getObjectByName(`item-${data.item.id}`)
        hand.add(modelInHand)
        modelInHand.userData.slot = data.item.slot
        modelInHand.children.forEach((root) => root.visible = false)
        modelInHand.getObjectByName('item').visible = true
        modelInHand.visible = true
    }

    #updateScopeState(player, scopeLevel) {
        const isPlayerSpectate = (this.playerSpectate.getId() === player.getId())

        if (isPlayerSpectate) {
            this.#hud.updateCrossHair(scopeLevel, this.playerSpectate.data.item.id)
            scopeLevel > 0 && this.#hud.scopeBlur((this.#playerAction.isMoving() && !this.#playerAction.isCrouching()) ? 3 : 0)
        }
        if (player.data.scopeLevel === scopeLevel) {
            return
        }

        if (scopeLevel > 0) {
            this.#world.playSound('210018__supakid13__sniper-scope-zoom-in.wav', player.getSightPosition(), isPlayerSpectate)
        }
        if (isPlayerSpectate) {
            const isNotScopedIn = (scopeLevel === 0)
            this.#world.getCamera().getObjectByName('pov-item').visible = isNotScopedIn
            this.#world.updateCameraZoom(Utils.scopeLevelToZoom(scopeLevel))
            if (this.meIsAlive()) {
                this.#pointer.pointerSpeed = (isNotScopedIn ? this.#setting.getSensitivity() : this.#setting.getInScopeSensitivity() / scopeLevel)
            }
        }
    }

    #viewTeamIndex() {
        if (this.isZombieAlarm() && !this.playerMe.isAlive()) {
            const team = this.zombieAlarm?.respawning?.includes(this.playerMe.getId())
                ? 1
                : this.playerMe.getTeamIndex()
            return this.alivePlayers[team] > 0 ? team : 1 - team
        }
        return this.isInfection() && !this.playerMe.isAlive() ? 1 : this.playerMe.getTeamIndex()
    }

    getViewTeamPlayers() {
        if (this.isDeathmatch()) return [this.playerMe]

        const team = this.#viewTeamIndex()
        return this.players.filter((player) => player.getTeamIndex() === team)
    }

    getEnemyPlayers(viewer = this.playerMe) {
        if (this.isDeathmatch()) return this.players.filter((player) => player !== viewer)

        return this.players.filter((player) => player.isAttacker() !== viewer.isAttacker())
    }

    meIsAlive() {
        return this.playerMe.isAlive()
    }

    meIsSpectating() {
        return (!this.meIsAlive())
    }

    setDependency(pointer, setting, action) {
        this.#pointer = pointer
        this.#setting = setting
        this.#playerAction = action
        this.#shouldRenderInsideTick = setting.shouldMatchServerFps()
    }

    getPlayerMeRotation() {
        return Utils.threeRotationToServer(this.#pointer.getObject().rotation)
    }

    getPlayerSpectateRotation() {
        if (this.playerSpectate.getId() === this.playerMe.getId()) {
            return this.getPlayerMeRotation()
        }
        return [this.playerSpectate.data.look.horizontal, this.playerSpectate.data.look.vertical]
    }

    canCaptureMouse() {
        return this.#started && !this.#ended && !this.#pointer.isLocked && this.meIsAlive()
            && this.playerMe === this.playerSpectate && !this.#hud.blocksMouseCapture()
    }

    requestPointerUnLock() {
        if (!this.#pointer.isLocked) {
            return
        }
        this.#pointer.unlock()
    }

    #drawHudIfDue() {
        if (this.#started && this.#hudDebounceTicks <= 0) {
            this.#hudDebounceTicks = Utils.msToTick(40)
            this.#hud.updateHud(this.playerSpectate.data)
        }
    }

    renderFrame() {
        this.flushPendingState()
        if (this.#ended) return
        this.#drawHudIfDue()
        this.#world.render(this.#hasServerClock && this.#options ? this.#tick * this.#options.tickMs : undefined)
    }

    #render(ticks) {
        if (this.#started) this.#hudDebounceTicks -= ticks
        if (this.#shouldRenderInsideTick) {
            this.#drawHudIfDue()
            this.#world.render()
        }
    }
}
