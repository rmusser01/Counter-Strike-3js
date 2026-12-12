import assert from 'node:assert/strict'
import {register} from 'node:module'
import {test} from 'node:test'

const threeUrl = new URL('../../www/assets/threejs/three.min.js', import.meta.url)
const loader = `
    export function resolve(specifier, context, nextResolve) {
        return nextResolve(specifier === 'three' ? ${JSON.stringify(threeUrl.href)} : specifier, context)
    }
`
register('data:text/javascript,' + encodeURIComponent(loader))
const THREE = await import('three')
const {Game} = await import('../../www/assets/js/Game.js')
const {getZombieAlarmReadout} = await import('../../www/assets/js/Hud.js')
const {Action} = await import('../../www/assets/js/Enums.js')
const {Control} = await import('../../www/assets/js/Control.js')
const {PlayerAction} = await import('../../www/assets/js/PlayerAction.js')
const {Setting} = await import('../../www/assets/js/Setting.js')
const {ZombieAlarmView} = await import('../../www/assets/js/ZombieAlarmView.js')
const {Radar} = await import('../../www/assets/js/hud/Radar.js')

function player(id, zombie = false, health = 100) {
    const item = {id: 1, slot: 0}
    return {
        id, color: id, health, isAttacker: zombie, money: 0,
        item, slots: {0: item}, look: {horizontal: 0, vertical: 0},
        position: {x: 0, y: 0, z: 0}, sight: 160, scopeLevel: 0,
    }
}

function createGame() {
    const camera = new THREE.PerspectiveCamera()
    const pov = new THREE.Group()
    pov.name = 'pov-item'
    camera.add(pov)
    const figure = () => {
        const root = new THREE.Group()
        const sight = new THREE.Group()
        sight.name = 'sight'
        const figure = new THREE.Group()
        figure.name = 'figure'
        root.add(sight, figure)
        return root
    }
    const readouts = []
    const treatments = []
    const world = {
        createPlayerMe() {
            const root = figure()
            root.getObjectByName('sight').add(camera)
            return root
        },
        spawnPlayer(player) { player.set3DObject(figure()) },
        getCamera: () => camera,
        getModelForItem(item) {
            const model = new THREE.Group()
            model.name = `item-${item.id}`
            const pov = new THREE.Group()
            pov.name = 'pov'
            model.add(pov)
            return model
        },
        updateZombieAlarm(field, vision, barricades, spots) { treatments.push({field, vision, spots}) },
        showZombieClaws() {},
        updatePlayerOutfit(player, opponent, role, fatigue) { player.testFatigue = fatigue },
        updateCameraZoom(zoom) { camera.zoom = zoom },
        playSound() {},
    }
    const hud = {
        updateZombieAlarm(state, me, spectator) {
            readouts.push({state, playerId: me.getId(), viewId: spectator.getId()})
        },
        startWarmup() {},
        changeSpectatePlayer() {},
        setInfectionStatus() {},
        updateCrossHair() {},
        scopeBlur() {},
        equip() {},
    }
    const game = new Game(world, hud)
    game.updateOtherPlayersModels = () => {}
    game.setDependency({reset() {}}, {
        getBinds: () => ({}),
        getSensitivity: () => 1,
        getInScopeSensitivity: () => 0.5,
        shouldMatchServerFps: () => false,
    }, {resetStates() {}, isMoving: () => false})
    game.gameStart({playerId: 1, player: player(1), tickMs: 16, setting: {zombie_alarm_variant: 'objective'}})
    return {game, camera, pov, readouts, treatments}
}

test('pose updates reuse the current model sight and hand across snapshots', async t => {
    const {Player} = await import('../../www/assets/js/Player.js')
    const {game} = createGame()
    game.updateOtherPlayersModels = Game.prototype.updateOtherPlayersModels
    const data = player(2)
    const remote = new Player(data)
    remote.equip(data.item.slot)
    for (const height of [160, 100]) {
        const root = new THREE.Group(), sight = new THREE.Group(), hand = new THREE.Group()
        sight.name = 'sight'
        hand.name = 'hand'
        root.add(sight, hand)
        const lookup = t.mock.method(root, 'getObjectByName')
        remote.set3DObject(root)
        game.updatePlayerData(remote, data)
        const initial = lookup.mock.callCount()
        game.updatePlayerData(remote, {...data, sight: height})
        assert.equal(sight.position.y, height)
        assert.equal(lookup.mock.callCount(), initial, 'a second snapshot should reuse the bound nodes')
    }
})

test('Zombie-Alarm spectator returns to the player camera after a survivor turns', () => {
    const {game, camera, pov, readouts, treatments} = createGame()
    const snapshot = {variant: 'objective', carriers: [2], field: {objective: null, supplies: []}}
    const tick = (players, fields) => game.tick({players, events: [], zombieAlarm: {...snapshot, ...fields}})

    tick([player(1), player(2, true)], {turning: [{id: 1, ms: 2100}]})
    assert.equal(game.getTeamName(true), 'Zombies')
    assert.equal(readouts.at(-1).state.turning[0].ms, 2100)
    assert.equal(treatments.at(-1).vision, false)

    tick([player(1, false, 0), player(2, true)], {respawning: [1]})
    assert.equal(game.playerSpectate.getId(), 2)
    assert.equal(camera.parent, game.players[2].get3DObject().getObjectByName('sight'))
    assert.equal(treatments.at(-1).vision, true)

    tick([player(1, true), player(2, true)], {respawning: []})
    assert.equal(game.playerSpectate, game.playerMe)
    assert.equal(camera.parent, game.playerMe.get3DObject().getObjectByName('sight'))
    assert.equal(pov.visible, true)
    assert.equal(readouts.at(-1).viewId, 1)
})

test('Zombie-Alarm resets the first-person weapon and scope on a living conversion', () => {
    const {game, camera, pov} = createGame()
    const rifle = {id: 7, slot: 1}
    const scoped = {...player(1), slots: {1: rifle}, item: rifle, scopeLevel: 1}
    game.tick({players: [scoped], events: [], zombieAlarm: {variant: 'hardcore', turning: [{id: 1, ms: 500}]}})
    assert.equal(camera.zoom, 4)
    assert.equal(pov.visible, false)

    game.tick({players: [player(1, true)], events: [], zombieAlarm: {variant: 'hardcore', turning: [], carriers: [1]}})
    assert.equal(game.playerMe.isAlive(), true)
    assert.equal(game.getZombieAlarmRole(game.playerMe), 'Carrier')
    assert.equal(game.playerSpectate, game.playerMe)
    assert.equal(pov.visible, true)
    assert.equal(camera.zoom, 1)
})

test('Zombie-Alarm HUD shows incubation, real binds, and the allocated reserves', () => {
    const client = player(1)
    client.alarmAbility = {activeMs: 0, cooldownMs: 2001}
    const state = {
        reinforcements: 0,
        turning: [{id: 1, ms: 2100}],
        field: {
            objective: {index: 2, total: 3, label: 'Send distress call', kind: 'radio', position: {x: 0, y: 0, z: 90}},
            supplies: [],
        },
    }
    const display = getZombieAlarmReadout(state, client, 'Survivor', 'objective', {KeyU: Action.USE, KeyZ: Action.ALARM_ABILITY})
    assert.equal(display.reserves, '0')
    assert.equal(display.status, 'Turning in 3s')
    assert.equal(display.objective, '2 / 3  Send distress call')
    assert.match(display.hint, /hold U/i)
    assert.equal(display.ability, 'Panic sprint · Ready in 3s')
    assert.equal(getZombieAlarmReadout(state, {...client, alarmAbility: {activeMs: 0, cooldownMs: 0}}, 'Survivor', 'objective', {KeyZ: Action.ALARM_ABILITY}).ability, 'Z · Panic sprint (keep held weapon, drop spare guns)')
})

test('Zombie-Alarm HUD distinguishes queued and eliminated players', () => {
    assert.equal(getZombieAlarmReadout({respawning: [1]}, player(1, false, 0), 'Survivor', 'hardcore', {}).status, 'Respawning as a zombie')
    assert.equal(getZombieAlarmReadout({respawning: [1], reinforcements: null}, player(1, true, 0), 'Carrier', 'survival', {}).reserves, 'Unlimited')
    assert.equal(getZombieAlarmReadout({respawning: []}, player(1, true, 0), 'Zombie', 'hardcore', {}).status, 'Eliminated')
})

test('Zombie-Alarm formats the authoritative Hardcore clock after time is added', () => {
    const readout = (remainingMs) => getZombieAlarmReadout({remainingMs}, player(1), 'Survivor', 'hardcore', {})
    assert.equal(readout(3511).clock, '00:04')
    assert.equal(readout(13511).clock, '00:14')
    assert.equal(readout(0).clock, '00:00')
    assert.equal(readout(undefined).clock, '')
})

test('Zombie-Alarm field replaces completed stages and removes consumed supplies', () => {
    const scene = new THREE.Scene()
    const view = new ZombieAlarmView(scene)
    const position = {x: 26, y: 0, z: 321}
    const supplies = [{id: 3, kind: 'medkit', position}]
    view.update({objective: {index: 1, kind: 'power', position}, supplies})
    const power = scene.getObjectByName('zombie-alarm-power')
    assert.deepEqual(power.position.toArray(), [26, 0, -321])
    assert(scene.getObjectByName('zombie-alarm-medkit'))

    view.update({objective: {index: 2, kind: 'radio', position}, supplies: []})
    assert.equal(power.parent, null)
    assert.equal(scene.getObjectByName('zombie-alarm-medkit'), undefined)
    assert(scene.getObjectByName('zombie-alarm-radio'))
    view.dispose()
    assert.equal(scene.children.length, 0)
})

test('Zombie-Alarm shows boarding and tearing instructions and replaces barricade states', () => {
    const scene = new THREE.Scene()
    const view = new ZombieAlarmView(scene)
    const frame = {id: 7, state: 'open', width: 220, orientation: 'z', position: {x: 0, y: 0, z: 123}}
    view.update(null, [frame])
    const open = scene.getObjectByName('zombie-alarm-barricade-7-open')
    assert.equal(open.rotation.y, Math.PI / 2)
    const binds = {KeyE: Action.USE}
    assert.match(getZombieAlarmReadout({barricades: [frame]}, player(1), 'Survivor', 'survival', binds).hint, /press E to barricade/)

    const boarded = {...frame, state: 'boarded', tearMs: 950}
    view.update(null, [boarded])
    assert.equal(open.parent, null)
    assert(scene.getObjectByName('zombie-alarm-barricade-7-boarded'))
    assert.match(getZombieAlarmReadout({barricades: [boarded]}, player(1, true), 'Carrier', 'survival', binds).hint, /Hold E to tear it down · 1s/)

    view.update(null, [{...frame, state: 'broken'}])
    assert.equal(scene.getObjectByName('zombie-alarm-barricade-7-boarded'), undefined)
    assert(scene.getObjectByName('zombie-alarm-barricade-7-broken'))
    view.dispose()
})

test('Horde sends once after the current aim and preserves the old knife key outside Horde', () => {
    const setting = new Setting(JSON.stringify({bind: {KeyV: Action.EQUIP_KNIFE, KeyP: Action.ALARM_ABILITY}}))
    assert.equal(setting.getBinds().KeyV, Action.ALARM_HORDE)
    assert.equal(new Setting(JSON.stringify({bind: {KeyV: Action.RELOAD}})).getBinds().KeyV, Action.RELOAD)
    assert.deepEqual(new Setting(JSON.stringify({bind: {KeyU: Action.ALARM_HORDE, KeyV: Action.EQUIP_KNIFE}})).getBinds().KeyV, Action.EQUIP_KNIFE)

    const element = new EventTarget()
    element.ownerDocument = new EventTarget()
    element.ownerDocument.defaultView = new EventTarget()
    let canUseHorde = true
    const game = {
        isPlaying: () => true, meIsAlive: () => true, canUseAlarmHorde: () => canUseHorde,
        getPlayerMeRotation: () => [20, -5], buyList: [],
    }
    const action = new PlayerAction(game, {})
    const control = new Control(game, action)
    control.init(element, {isLocked: true}, setting, new AbortController().signal)
    const press = (repeat = false) => element.dispatchEvent(Object.assign(new Event('keydown'), {code: 'KeyV', repeat}))

    action.attack([0, 0])
    press()
    assert.equal(control.getTickAction(), 'look 20.00 -5.00|alarmHorde|attack')
    press(true)
    assert.equal(control.getTickAction(), '')
    canUseHorde = false
    press()
    assert.equal(control.getTickAction(), 'equip 0')
})

test('the Horde HUD shows feed, current key, ability costs, and live Berserk for zombies', () => {
    const binds = {KeyP: Action.ALARM_ABILITY, KeyU: Action.ALARM_HORDE}
    const readout = (role, feed, berserkMs = 0) => getZombieAlarmReadout({}, {
        ...player(1, role !== 'Survivor'), alarmAbility: {activeMs: 0, cooldownMs: 0, feed, berserkMs},
    }, role, 'hardcore', binds)

    assert.equal(readout('Carrier', 50).feed, 50)
    assert.match(readout('Carrier', 50).horde, /U.*Spot.*25 feed/)
    assert.match(readout('Carrier', 50).ability, /P.*Lunge.*25 feed/)
    assert.match(readout('Zombie', 10).ability, /needs 25 feed/)
    assert.match(readout('Zombie', 100).horde, /U.*Berserk/)
    assert.match(readout('Zombie', 0, 5120).horde, /Berserk.*6s/)
    assert.equal(readout('Survivor', 100).feed, null)
    const lastHit = getZombieAlarmReadout({}, {
        ...player(1, true), alarmAbility: {feed: 85, berserkMs: 2000, meal: {marked: true, feed: 50, health: 8}},
    }, 'Zombie', 'survival', binds)
    assert.equal(lastHit.status, 'Marked hit · +50 feed · +8 HP')
    assert.match(lastHit.horde, /Claw hits heal 15 HP/)
    assert.equal(readout('Survivor', 100).horde, '')
    assert.equal(readout('Carrier', undefined).ability, 'P · Lunge')
    assert.equal(readout('Carrier', undefined).horde, '')
})

test('Carrier spots originate only from live zombie view and expire with authoritative state', () => {
    const {game, treatments} = createGame()
    const mark = {id: 2, ms: 1500}
    const snapshot = (local, target = player(2), spotted = [mark]) => game.tick({
        players: [local, target], events: [], zombieAlarm: {variant: 'survival', spotted},
    })
    snapshot(player(1))
    assert.deepEqual(treatments.at(-1).spots, [])
    assert.equal(game.canUseAlarmHorde(), false)
    snapshot(player(1, true))
    assert.equal(treatments.at(-1).spots[0].id, 2)
    assert.equal(game.canUseAlarmHorde(), false)
    snapshot({...player(1, true), alarmAbility: {feed: 50}})
    assert.equal(game.canUseAlarmHorde(), true)
    snapshot(player(1, true), player(2), [])
    assert.deepEqual(treatments.at(-1).spots, [])
    snapshot(player(1, true, 0))
    assert.deepEqual(treatments.at(-1).spots, [])
    snapshot(player(1, true), player(2, false, 0))
    assert.deepEqual(treatments.at(-1).spots, [])
})

test('only living horde players see tired survivor outfits, independently of Carrier marks', () => {
    const {game, treatments} = createGame()
    function snapshot(local, stamina, health = 100) {
        const target = {...player(2, false, health), alarmAbility: {stamina}}
        game.tick({players: [local, target], events: [], zombieAlarm: {spotted: []}})
        assert.deepEqual(treatments.at(-1).spots, [])
        return game.players[2].testFatigue
    }
    assert.equal(snapshot(player(1), 20), null)
    assert.equal(snapshot(player(1, true), 59), 'tired')
    assert.equal(snapshot(player(1, true), 25), 'exhausted')
    assert.equal(snapshot(player(1, true), 60), null)
    assert.equal(snapshot(player(1, true), 15, 0), null)
    assert.equal(snapshot(player(1, true, 0), 15), null)
})

test('a spot diamond follows the target and renders through walls only during its mark', () => {
    const scene = new THREE.Scene()
    const camera = new THREE.PerspectiveCamera()
    const view = new ZombieAlarmView(scene)
    const spot = {id: 2, ms: 5000, position: new THREE.Vector3(20, 150, -300)}
    view.update(null, [], [spot])
    view.orientSpots(camera)
    const mark = scene.getObjectByName('zombie-alarm-spotted-2')
    assert.equal(mark.material.depthTest, false)
    assert.deepEqual(mark.position.toArray(), [20, 150, -300])
    view.update(null, [], [{...spot, ms: 0}])
    assert.equal(mark.parent, null)
    view.dispose()
})

test('furniture uses world extents, glides toward a push, and clears on reset', () => {
    const scene = new THREE.Scene()
    const view = new ZombieAlarmView(scene)
    const furniture = [
        {id: 1, kind: 'cabinet', position: [200, 0, 300], orientation: 'z', width: 90, depth: 160, height: 225},
        {id: 2, kind: 'table', position: [500, 0, 700], orientation: 'x', width: 212, depth: 104, height: 112},
        {id: 3, kind: 'sofa', position: [830, 0, 900], orientation: 'z', width: 106, depth: 230, height: 105},
    ]
    view.update(null, [], [], furniture)
    for (const prop of furniture) {
        const object = scene.getObjectByName(`zombie-alarm-furniture-${prop.id}`)
        const box = new THREE.Box3().setFromObject(object.getObjectByName('furniture-appearance'))
        const dimensions = box.getSize(new THREE.Vector3()).toArray().map(Math.round)
        assert.deepEqual(dimensions, [prop.width, prop.height, prop.depth])
        assert.deepEqual(object.position.toArray(), [prop.position[0], 0, -prop.position[2]])
    }
    const object = scene.getObjectByName('zombie-alarm-furniture-1')
    const appearance = object.getObjectByName('furniture-appearance')
    view.update(null, [], [], [{...furniture[0], position: [224, 0, 300]}, ...furniture.slice(1)])
    assert.equal(object.position.x, 224)
    assert.equal(appearance.position.x, -24)
    view.animateFurniture(performance.now() + 150)
    assert.equal(appearance.position.x, 0)
    view.update(null)
    assert.equal(object.parent, null)
    assert.equal(scene.getObjectByName('zombie-alarm-furniture-2'), undefined)
})

test('delivery renders the receiver and moves the case between the floor and its holder', () => {
    const scene = new THREE.Scene()
    const holder = new THREE.Group()
    scene.add(holder)
    const view = new ZombieAlarmView(scene)
    const pickup = {x: 90, y: 0, z: 108}
    const destination = {x: 360, y: 0, z: 450}
    const stage = {kind: 'deliver', index: 2, total: 3, item: 'signal fuse', label: 'Install the fuse', pickup, destination, position: pickup, carrierId: null}
    view.update({objective: stage})
    const payload = scene.getObjectByName('zombie-alarm-payload')
    const receiver = scene.getObjectByName('zombie-alarm-receiver')
    assert.deepEqual(payload.position.toArray(), [90, 0, -108])
    assert.deepEqual(receiver.position.toArray(), [360, 0, -450])
    view.update({objective: {...stage, position: destination, carrierId: 3}}, [], [], [], holder)
    assert.equal(payload.parent, holder)
    assert.equal(payload.getObjectByName('alarm-ground-ring').visible, false)
    assert.equal(receiver.parent, view.getRoot())
    view.update({objective: {...stage, pickup: {x: 103, y: 0, z: 240}, dropped: true}})
    assert.equal(payload.parent, view.getRoot())
    assert.equal(payload.getObjectByName('alarm-ground-ring').visible, true)
    assert.deepEqual(payload.position.toArray(), [103, 0, -240])
    view.update({objective: {...stage, carrierId: 3}}, [], [], [], holder)
    view.dispose()
    assert.equal(payload.parent, null)
})

test('delivery HUD distinguishes unclaimed, dropped, local, allied, and enemy cases', () => {
    const stage = {
        kind: 'deliver', index: 1, total: 3, item: 'medical cooler', label: 'Deliver the cooler',
        pickup: {x: 0, y: 0, z: 90}, destination: {x: 600, y: 0, z: 700}, position: {x: 0, y: 0, z: 90}, carrierId: null,
    }
    const binds = {KeyU: Action.USE, KeyH: Action.DROP}
    const readout = (fields, me = player(1)) => getZombieAlarmReadout({field: {objective: {...stage, ...fields}}}, me, me.isAttacker ? 'Zombie' : 'Survivor', 'objective', binds)
    assert.match(readout({}).hint, /U.*pick up/i)
    assert.match(readout({dropped: true}).delivery, /Dropped.*medical cooler/)
    assert.match(readout({carrierId: 1}).delivery, /Carrying.*medical cooler.*H to drop/)
    assert.match(readout({carrierId: 1}).hint, /receiver.*U.*deliver/i)
    assert.match(readout({carrierId: 2}).delivery, /Teammate carrying/)
    assert.match(readout({carrierId: 2}, player(1, true)).delivery, /A survivor is carrying/)
})

test('both factions see a push hint using the configured key during Survival', () => {
    const state = {furniture: [{id: 1, kind: 'table', position: [290, 0, 0], width: 212, depth: 104, height: 112}]}
    for (const isAttacker of [false, true]) {
        const hints = getZombieAlarmReadout(state, player(1, isAttacker), isAttacker ? 'Carrier' : 'Survivor', 'survival', {KeyU: Action.USE})
        assert.match(hints.hint, /worktable.*hold U to push/i)
    }
})

test('a Zombie-Alarm interaction sends the current aim before Use', () => {
    const game = {
        isZombieAlarm: () => true,
        getPlayerMeRotation: () => [42, -17],
        buyList: [],
    }
    const action = new PlayerAction(game, {})
    action.execute(Action.USE, true)
    assert.equal(action.getPlayerAction(game, new Setting()), 'look 42.00 -17.00|use')
})

test('survivors queue unloading and both drop quantities in order and see bot receipts', () => {
    const me = {...player(1), ammoType: 'light'}
    const game = {isZombieAlarm: () => true, playerMe: {data: me}, getPlayerMeRotation: () => [0, 0], buyList: []}
    const input = new PlayerAction(game, {})
    const settings = new Setting()
    for (const key of ['KeyU', 'KeyO', 'KeyL']) input.execute(settings.getBinds()[key], true)
    for (const rounds of [0, 1, 5]) {
        assert.deepEqual(input.getPlayerAction(game, settings).split('|').filter(command => command.startsWith('alarmAmmo')), ['alarmAmmo ' + rounds])
    }
    assert.doesNotMatch(input.getPlayerAction(game, settings), /alarmAmmo/)
    const field = {ammoPickup: {player: 3, bot: true, rounds: 5, ammoType: 'light'}}
    assert.equal(getZombieAlarmReadout({field}, me, 'Survivor', 'objective', {}).ammoHint, 'Bot 3 picked up 5 light rounds.')
})

test('field props and radar follow the selected pickup positions even when ids repeat', () => {
    const scene = new THREE.Scene()
    const view = new ZombieAlarmView(scene)
    const icons = new Map()
    const context = {
        resetTransform() {},
        clearRect() { icons.clear() }, save() {}, restore() {}, rect() {}, clip() {}, drawImage() {},
        translate() {},
        scale() {},
        beginPath() { this.path = [] },
        lineTo(x, z) { this.path.push([x, z]) },
        closePath() {},
        fill() {
            const [north, east, south, west] = this.path
            icons.set(this.fillStyle, [(east[0] + west[0]) / 2, (north[1] + south[1]) / 2])
        },
        stroke() {},
        fillRect(x, z, width, depth) { icons.set(this.fillStyle, [x + width / 2, z + depth / 2]) },
        moveTo(x, z) { this.path.push([x, z]) },
    }
    const radar = new Radar({width: 100, height: 100, getContext: () => context}, null, {radarImgBoundary: 1000}, {
        playerMe: {isAttacker: () => false},
    })
    const destination = {x: 550, y: 0, z: 620}
    const round = (pickup, supply) => {
        const field = {
            objective: {kind: 'deliver', index: 1, pickup, destination, position: pickup, carrierId: null},
            supplies: [{id: 1, kind: 'medkit', position: supply}],
        }
        view.update(field)
        radar.update([], 0, 0, null, null, field)
        assert.deepEqual(scene.getObjectByName('zombie-alarm-payload').position.toArray(), [pickup.x, 0, -pickup.z])
        assert.deepEqual(scene.getObjectByName('zombie-alarm-medkit').position.toArray(), [supply.x, 0, -supply.z])
        assert.deepEqual(icons.get('#ffc369'), [pickup.x, -pickup.z])
        assert.deepEqual(icons.get('#f7827a'), [supply.x, -supply.z])
        assert.deepEqual(icons.get('#66e1cd'), [destination.x, -destination.z])
    }
    round({x: 200, y: 0, z: 300}, {x: 280, y: 0, z: 350})
    round({x: 300, y: 0, z: 390}, {x: 380, y: 0, z: 450})
    view.update(null)
    assert.equal(scene.getObjectByName('zombie-alarm-medkit'), undefined)
    assert.equal(scene.getObjectByName('zombie-alarm-payload'), undefined)
    round({x: 410, y: 0, z: 480}, {x: 510, y: 0, z: 550})
    view.dispose()
})
