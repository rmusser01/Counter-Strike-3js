import * as THREE from 'three'
import {createLayoutScene, createLayoutRadar} from '../../www/assets/js/LayoutScene.js'
import {lightAlarmScene, setAlarmVision, wearMap} from '../../www/assets/js/AlarmEnvironment.js'
import {fatigueColors, fatigueLevel} from '../../www/assets/js/ZombieAlarmFatigue.js'
import {ZombieAlarmView} from '../../www/assets/js/ZombieAlarmView.js'
import {HostageRescueView} from '../../www/assets/js/HostageRescueView.js'
import {loadAlarmArt} from './AlarmArt.mjs'
import {alarmFigure, poseFigure, alarmHands, releaseFigure} from './AlarmModels.mjs'

const byId = id => document.getElementById(id)
const palette = new Map()
const cube = new THREE.BoxGeometry(1, 1, 1)
function box(parent, color, x, y, z, w, h, d) {
    if (!palette.has(color)) palette.set(color, new THREE.MeshStandardMaterial({color, roughness: 0.8}))
    const mesh = new THREE.Mesh(cube, palette.get(color))
    mesh.position.set(x, y, z)
    mesh.scale.set(w, h, d)
    parent.add(mesh)
    return mesh
}

function practiceFigure() {
    const actor = new THREE.Group()
    const coat = 0x247d79
    const skin = 0xc69672
    box(actor, coat, 0, 110, 0, 62, 75, 37).name = 'jacket'
    box(actor, skin, 0, 166, 0, 36, 39, 33)
    box(actor, 0x37494a, 0, 188, 0, 39, 10, 36)
    for (const side of [-1, 1]) {
        box(actor, 0x354445, side * 17, 40, 0, 24, 76, 29)
        box(actor, coat, side * 36, 123, -10, 17, 22, 43)
        box(actor, skin, side * 36, 123, -36, 15, 18, 20)
    }
    box(actor, 0x253236, 36, 134, -55, 10, 12, 30)
    return actor
}

function clock(seconds) {
    seconds = Math.max(0, Math.floor(seconds))
    return Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0')
}

export async function launch(layouts, createWorkerURL, shop) {
    const query = new URLSearchParams(location.search)
    const lobbyPath = location.protocol === 'file:' ? null : query.get('lobby')
    const gameMode = query.get('mode') ?? 'zombie-alarm-objective'
    const alarm = gameMode.startsWith('zombie-alarm')
    document.body.classList.toggle('alarm', alarm)
    const escape = gameMode === 'zombie-alarm-objective'
    const mapId = query.get('map') ?? (escape ? 'switchyard' : 'depot')
    if (!Object.hasOwn(layouts,mapId) && location.protocol !== 'file:' && /^[a-z][a-z0-9-]*$/.test(mapId)) {
        const response = await fetch('./resources/map/'+mapId+'.layout.json')
        if (response.ok) layouts[mapId] = await response.json()
    }
    const layout = layouts[mapId]
    if (!layout) throw new Error('Unknown map '+mapId)
    const stages = escape ? layout.zombieAlarm?.objectives ?? [] : []
    const map = byId('map'), role = byId('role')
    const modeSelect = byId('game-mode')
    modeSelect.value = gameMode
    const modeTitle = modeSelect.selectedOptions[0]?.text ?? gameMode
    byId('mode-label').textContent = modeTitle
    byId('cs-controls').hidden = alarm
    byId('alarm-controls').hidden = !alarm
    if (!alarm) role.replaceChildren(new Option('Defenders','defenders'),new Option('Attackers','attackers'))
    const supports = (m,id) => m === 'hostage' ? id === 'depot' : m !== 'zombie-alarm-objective' || !!layouts[id].zombieAlarm?.objectives?.length
    byId('title').textContent = layout.title
    document.title = layout.title + ' · '+modeTitle
    for (const [id, item] of Object.entries(layouts)) if (supports(gameMode,id)) map.add(new Option(item.title, id))
    map.value = mapId
    modeSelect.onchange = map.onchange = () => {
        const page = new URL(location.href)
        page.searchParams.set('mode',modeSelect.value)
        page.searchParams.set('map', supports(modeSelect.value,map.value) ? map.value : Object.keys(layouts).find(id => supports(modeSelect.value,id)))
        page.hash = role.value === 'carrier' ? 'carrier' : ''
        location.replace(page)
    }
    const renderer = new THREE.WebGLRenderer({antialias: true, powerPreference: 'high-performance'})
    renderer.setPixelRatio(Math.min(2, devicePixelRatio))
    byId('view').append(renderer.domElement)
    const scene = new THREE.Scene()
    scene.background = new THREE.Color(0xa4bdc0)
    scene.fog = new THREE.Fog(0xa4bdc0, 2600, 6100)
    const art = alarm ? await loadAlarmArt(JSON.parse(byId('alarm-art').textContent)) : null
    scene.add(createLayoutScene(layout, alarm, art?.surfaces))
    if (alarm) lightAlarmScene(scene)
    const camera = new THREE.PerspectiveCamera(72, 1, 2, 12000)
    camera.rotation.order = 'YXZ'
    scene.add(camera)
    const finish = alarm ? wearMap() : null
    const hands = alarm ? alarmHands(camera, finish, wearMap(true), art.models.arms) : null
    const gun = new THREE.Group()
    if (!alarm) {
        box(gun, 0x30383a, 0, 0, -6, 7, 8, 24)
        box(gun, 0x202a2b, 0, -7, 0, 6, 12, 9)
        box(gun, 0xc49a79, 0, -11, 6, 8, 8, 18)
        gun.position.set(17, -16, -37)
        gun.visible = false
        camera.add(gun)
    }

    const field = new ZombieAlarmView(scene, finish, art?.models)
    let hostages
    if (gameMode === 'hostage') {
        const [x,z,width,depth] = layout.buyZones.defenders
        hostages = new HostageRescueView(scene,[{x,y:0,z,width,depth}])
    }
    const marker = new THREE.Mesh(new THREE.OctahedronGeometry(25), new THREE.MeshBasicMaterial({color:0xffbf59}))
    marker.visible = false
    scene.add(marker)
    const radarBase = createLayoutRadar(layout, alarm)
    const radar = byId('radar').getContext('2d')
    byId('location').textContent = layout.title
    const figures = new Map()
    const props = new Map()
    function drawEquipment(frame) {
        const active = new Set()
        function prop(key,color,p,w,h,d) {
            active.add(key)
            let model = props.get(key)
            if (!model) {
                model = box(scene,color,0,0,0,w,h,d)
                props.set(key,model)
            }
            model.scale.set(w,h,d)
            model.position.set(p.x,(p.y ?? 0)+h/2,-p.z)
        }
        for (const drop of frame.drops ?? []) prop('drop'+drop.id,0x454139,drop,42,12,16)
        if (frame.bomb?.holder === null) prop('bomb',0xd99038,frame.bomb,32,18,30)
        for (const effect of frame.effects ?? []) {
            if (!effect.burst) prop('grenade'+effect.id,0x505341,effect,16,16,16)
            for (const c of effect.columns ?? []) {
                prop(effect.id+'/'+c.x+'/'+c.z,effect.itemId === 36 ? 0x80868a : 0xf18c36,c,48,c.height,48)
            }
        }
        for (const [key,model] of props) if (!active.has(key)) {
            scene.remove(model)
            props.delete(key)
        }
    }
    const spotGeometry = new THREE.OctahedronGeometry(22)
    const spotMaterial = new THREE.MeshBasicMaterial({color:0xff65c1, depthTest:false, depthWrite:false, fog:false})
    const glow = Object.fromEntries(Object.entries(fatigueColors).map(([level, color]) =>
        [level, new THREE.MeshBasicMaterial({color})]))
    function drawRadar(frame) {
        const span = alarm ? 132 : 192
        const scale = span / layout.size
        radar.save()
        if (alarm) {
            radar.fillStyle = '#101f14'
            radar.fillRect(0,0,192,192)
            radar.translate(30,30)
        }
        radar.drawImage(radarBase, 0, 0, span, span)
        if (alarm) {
            radar.strokeStyle = '#a9ff9140'
            radar.beginPath()
            radar.arc(66,66,56,0,Math.PI*2)
            radar.moveTo(-30,66)
            radar.lineTo(162,66)
            radar.moveTo(66,-30)
            radar.lineTo(66,162)
            radar.stroke()
        }
        function dot(p, color, radius) {
            radar.beginPath()
            radar.arc(p.x * scale, span - p.z * scale, radius, 0, 2 * Math.PI)
            radar.fillStyle = color
            radar.fill()
        }
        if (frame.objective) dot(frame.objective, '#ffbc5c', 5)
        const me = frame.players[playerId]
        for (const actor of frame.players) {
            if (actor.hp && (actor.id === playerId || gameMode !== 'deathmatch' && (actor.isAttacker ?? actor.zombie) === (me.isAttacker ?? me.zombie))) dot(actor, actor.id === playerId ? '#fff' : '#56d5ce', 3.4)
        }
        for (const spot of frame.spotted) dot(frame.players[spot.id], '#ff65c1', 4)
        const x = me.x * scale, y = span - me.z * scale
        radar.beginPath()
        radar.moveTo(x, y)
        radar.lineTo(x + Math.sin(yaw) * 10, y - Math.cos(yaw) * 10)
        radar.strokeStyle = '#fff'
        radar.stroke()
        radar.restore()
    }
    function sceneState(frame) {
        const me = frame.players[playerId]
        const hunting = mode === 'playing' && me.hp > 0 && me.zombie
        if (alarm) {
            setAlarmVision(scene, hunting)
            hud.classList.toggle('infected', hunting)
        }
        for (const [id, model] of figures) {
            if (!frame.players[id]) {
                if (alarm) releaseFigure(model)
                scene.remove(model)
                figures.delete(id)
            }
        }
        for (const actor of frame.players) {
            if (actor.id === playerId) continue
            let model = figures.get(actor.id)
            if (!model || model.userData.zombie !== actor.zombie || alarm && model.userData.carrier !== !!actor.carrier) {
                if (model && alarm) releaseFigure(model)
                if (model) scene.remove(model)
                model = alarm ? alarmFigure(actor, art.models) : practiceFigure()
                if (!actor.zombie) {
                    const mark = new THREE.Mesh(spotGeometry, spotMaterial)
                    mark.name = 'horde-spot'
                    mark.position.y = 224
                    mark.renderOrder = 10
                    model.add(mark)
                }
                model.userData.zombie = actor.zombie
                scene.add(model)
                figures.set(actor.id, model)
            }
            const level = hunting && actor.hp > 0 && !actor.zombie ? fatigueLevel(actor.stamina) : null
            if (alarm) poseFigure(model, actor, glow[level], frame.elapsed)
            model.position.set(actor.x, (actor.y ?? 0)+(actor.air ?? 0), -actor.z)
            model.scale.y = actor.crouch ? .7 : 1
            model.rotation.y = -actor.yaw
            model.visible = !!actor.hp
            if (!actor.zombie) {
                const opposing = !alarm && (gameMode === 'deathmatch' || me.isAttacker !== actor.isAttacker)
                if (opposing && !palette.has(0x974d45)) palette.set(0x974d45,new THREE.MeshStandardMaterial({color:0x974d45}))
                if (!alarm) model.getObjectByName('jacket').material = palette.get(opposing ? 0x974d45 : 0x247d79)
                model.getObjectByName('horde-spot').visible = hunting && frame.spotted.some(s => s.id === actor.id)
            }
        }
        const stage = stages[frame.stage]
        const objective = stage && {index: frame.stage, kind: stage.kind, position: {...frame.objective, y: 0},
            destination: {x: stage.position[0], y: 0, z: stage.position[1]}, carrierId: frame.holder, pickup: {...frame.objective, y: 0}}
        const supplies = frame.supplies.map(s => ({id:s.id,kind:s.kind === 'loose' ? 'ammo' : s.kind,ammoType:s.type,position:{y:0,...s}}))
        const furniture = frame.furniture.map(p => ({...p, position:[p.x, 0, p.z]}))
        field.update({objective, supplies}, frame.barricades ?? [], [], furniture, figures.get(frame.holder))
        hostages?.update(frame.hostages.map(h => ({...h,position:h})),playerId)
        if (!alarm) drawEquipment(frame)
        // Zombie-Alarm stations, dropped items and receivers have their own beacons.
        marker.visible = !!frame.objective && !alarm
        if (frame.objective) marker.position.set(frame.objective.x, (frame.objective.y ?? 0)+210, -frame.objective.z)
        drawRadar(frame)
    }

    let transport, playerId = 0
    let mode = lobbyPath ? 'waiting' : 'ready', yaw = 0, pitch = 0, firing = false, state = null
    let previousShot = 0, kick = 0, lastInput = ''
    const keys = new Set()
    const button = byId('play'), menu = byId('menu'), hud = byId('hud')
    function showRole() {
        const carrier = role.value === 'carrier'
        byId('survivor-controls').hidden = carrier
        if (mode !== 'ready') return
        if (!escape) {
            byId('brief').textContent = alarm ? 'Survive until time expires, or exhaust the horde’s reinforcements.' :
                gameMode === 'deathmatch' ? 'Score the most kills before time expires.' :
                gameMode === 'hostage' ? 'Defenders escort both hostages to extraction. Attackers guard them.' :
                'Attackers plant the graffiti bomb. Defenders protect the sites and defuse a planted bomb.'
            return
        }
        byId('brief').textContent = carrier
            ? 'Stop the survivors before extraction. Claw hits build feed. Press P to lunge, V to mark an aimed survivor, or V at full feed for Berserk.'
            : stages.map(s => s.label).join(' → ')
    }
    if (location.hash === '#carrier') role.value = 'carrier'
    role.onchange = showRole
    showRole()
    const actions = {KeyE:'use', KeyR:'reload', KeyU:'unload', KeyL:'drop5', KeyO:'drop1', KeyG:'dropCargo', KeyP:'panic', KeyV:'horde',
        Digit1:'slot1',Digit2:'slot2',Digit3:'slot3',Digit4:'slot4',Digit5:'slot5',Digit6:'slot6'}
    function input() {
        if (mode !== 'playing') return
        const controls = {yaw, pitch, forward: Number(keys.has('KeyW')) - Number(keys.has('KeyS')),
            right: Number(keys.has('KeyD')) - Number(keys.has('KeyA')), sprint: keys.has('ShiftLeft') || keys.has('ShiftRight'),
            fire: firing || keys.has('Enter'), use: keys.has('KeyE'),jump:keys.has('Space'),
            crouch:keys.has('ControlLeft') || keys.has('ControlRight'),walk:keys.has('ShiftLeft') || keys.has('ShiftRight')}
        const packed = JSON.stringify(controls)
        if (packed === lastInput) return
        lastInput = packed
        transport.send({kind:'input', input:controls})
    }
    function overlay(title, brief, action) {
        menu.hidden = false
        hud.hidden = true
        byId('mode-choice').hidden = byId('role-choice').hidden = byId('map-choice').hidden = !!lobbyPath || mode !== 'ended'
        byId('survivor-controls').hidden = state?.players[playerId]?.zombie ?? (role.value === 'carrier')
        byId('title').textContent = title
        byId('brief').textContent = brief
        button.textContent = action
        keys.clear()
        firing = false
        if (document.pointerLockElement) document.exitPointerLock()
    }
    function pause() {
        if (mode !== 'playing') return
        keys.clear()
        firing = false
        input()
        mode = 'paused'
        if (!lobbyPath) transport.send({kind:'pause'})
        overlay(lobbyPath ? 'Match menu' : 'Paused', lobbyPath ? 'The match continues while this menu is open.' : state?.objective?.label ?? layout.title, 'Resume round')
    }
    function unavailable(message) {
        if (mode === 'ended') return
        mode = 'error'
        overlay('Round unavailable', message, lobbyPath ? 'Join again' : 'Reload game')
        button.hidden = button.disabled = false
        button.onclick = () => location.reload()
    }
    function snapshot(data) {
        const me = data.players[playerId]
        if (lobbyPath && (!state || state.round !== data.round)) {
            yaw = me.yaw
            pitch = kick = previousShot = 0
            if (mode === 'waiting') showGame()
            lastInput = ''
            input()
        }
        state = data
        if (data.result && (!lobbyPath || data.round === data.rounds) && mode !== 'ended') {
            mode = 'ended'
            overlay(data.result, (escape ? data.stage + ' of ' + stages.length + ' objectives complete · ' : '') +
                clock(data.elapsed ?? (data.duration ?? 90) - data.remaining) + ' elapsed', lobbyPath ? 'Join again' : 'Play again')
            if (lobbyPath) button.onclick = () => location.reload()
        }
        if (me.shots !== previousShot) kick = 1
        previousShot = me.shots
        sceneState(data)
        const round = lobbyPath ? 'Round ' + data.round + '/' + data.rounds + ' · ' : ''
        byId('stage').textContent = round + (me.zombie ? 'Horde' : 'Survivors') + (escape ? ' / Objective ' + Math.min(stages.length, data.stage + 1) + ' of ' + stages.length : ' · Reinforcements '+data.reinforcements)
        if (data.holder !== null) byId('stage').textContent += ' · ' + (data.holder === me.id ? 'You have' : data.players[data.holder].name + ' has') + ' the ' + stages[data.stage].item.toLowerCase()
        byId('objective').textContent = escape ? (me.zombie ? 'Stop the survivors before extraction' : data.objective?.label ?? 'Extracted')
            : me.zombie ? 'Infect the survivors' : 'Survive until time expires'
        byId('clock').textContent = clock(data.remaining)
        if (alarm) {
            byId('vitals').textContent = me.hp ?? 0
            byId('vitals').classList.toggle('critical', me.hp <= 25)
            byId('condition').textContent = !me.hp ? 'Respawning as a zombie…' : me.turnSeconds ? 'Turning in ' + me.turnSeconds + 's' : ''
            byId('weapon').textContent = me.zombie ? (me.carrier ? 'Carrier' : 'Zombie') : me.reloadAt ? 'Reloading' : me.gun
            byId('ammo').textContent = me.zombie ? 'Claws' : me.gun === 'knife' ? 'Melee' : me.ammo + ' | ' + me.reserve
            byId('clock').classList.toggle('critical', data.remaining <= 10)
        } else {
            byId('weapon').textContent = me.gun.toUpperCase() + '   ' + me.ammo + ' / ' + me.reserve + (me.reloadAt ? ' · Reloading' : '')
        }
        byId('stamina').hidden = !me.hp || me.zombie
        byId('feed').hidden = !me.hp || !me.zombie
        byId('vision-tip').hidden = !me.hp || !me.zombie
        let hint = ''
        if (alarm && me.hp && !me.zombie) {
            const level = fatigueLevel(me.stamina)
            byId('stamina-meter').value = me.stamina
            byId('stamina-value').textContent = me.stamina + '%'
            byId('stamina-label').textContent = level ? 'Stamina · ' + level : 'Stamina'
            hint = me.panicActive ? 'Panic active' : me.panicCooldown ? 'Panic in ' + me.panicCooldown + 's' : 'P · Panic'
            if (level) hint = 'Walk or stop to recover · ' + hint
        } else if (alarm && me.hp) {
            byId('feed-meter').value = me.feed
            byId('feed-value').textContent = me.feed + ' / 100'
            if (me.berserkSeconds) hint = 'Berserk · ' + me.berserkSeconds + 's · Claw hits heal'
            else if (me.feed === 100) hint = 'V · Activate Berserk'
            else if (me.carrier && me.feed >= 25) hint = 'V · Mark an aimed survivor (25 feed)'
            else hint = 'Land claw hits to build feed'
            if (me.feed >= 25) hint += me.lungeCooldown ? ' · Lunge in ' + me.lungeCooldown + 's' : ' · P to lunge (25 feed)'
        }
        byId('ability-hint').textContent = hint
        byId('spot-status').textContent = data.spotted.map(s => data.players[s.id].name + ' marked · ' + s.seconds + 's').join(' / ')
        const meal = me.hp && me.meal
        byId('notice').textContent = data.result || (data.freezeSeconds ? 'Round starts in ' + data.freezeSeconds + 's' : '') || (meal ? (meal.marked ? 'Marked hit' : 'Claw hit') + ' · +' + meal.feed + ' feed'
            + (meal.health ? ' · +' + meal.health + ' HP' : '') : data.note)
        gun.visible = !alarm && mode === 'playing' && !!me.hp && !me.zombie
        if (!alarm) {
            byId('flash').style.opacity = String(Math.min(1,Math.max(0,me.blindUntil-data.elapsed)))
            byId('stage').textContent = round + (gameMode === 'deathmatch' ? 'Free-for-all' : me.isAttacker ? 'Attackers' : 'Defenders')
            byId('objective').textContent = data.objective?.label ?? (gameMode === 'deathmatch' ? 'Score the most kills' : 'Eliminate the opponents')
            byId('vitals').textContent = me.hp ? me.hp+' HP · '+me.armor+' armor'+(gameMode === 'deathmatch' ? '' : ' · $'+me.money) :
                gameMode === 'deathmatch' ? 'Respawning…' : 'Eliminated'
            byId('stamina').hidden = byId('feed').hidden = byId('vision-tip').hidden = true
            byId('ability-hint').textContent = data.bomb?.worker === me.id ? data.bomb.work+' · '+Math.floor(data.bomb.progress*100)+'%' :
                me.buyAllowed ? 'B · Buy equipment' : ''
            byId('standings').textContent = data.standings.map(s => data.players[s.id].name+'   '+s.kills+' K / '+s.deaths+' D').join('\n')
            const fov = 72/(1+me.scope)
            if (fov !== camera.fov) { camera.fov = fov; camera.updateProjectionMatrix() }
        }
    }
    async function capture() {
        if (document.pointerLockElement) return
        try {
            await document.body.requestPointerLock()
        } catch {
            byId('aim-help').hidden = false
        }
    }
    function showGame() {
        mode = 'playing'
        menu.hidden = true
        hud.hidden = false
        button.hidden = button.disabled = false
    }
    if (lobbyPath) {
        byId('mode-choice').hidden = byId('role-choice').hidden = byId('map-choice').hidden = true
        byId('leave').href = './?map=' + mapId + (lobbyPath.endsWith('/zombies') || lobbyPath.endsWith('/volunteer') ? '&role=carrier' : '')
        byId('leave').hidden = false
        byId('aim-help').hidden = false
        byId('mode-label').textContent = modeTitle
        byId('brief').textContent = 'Connecting to the lobby…'
        button.hidden = true
        const {connectObjective} = await import(new URL('./assets/js/ObjectiveConnection.js', location.href).href)
        transport = connectObjective(lobbyPath, mapId, hud, {
            status: message => {byId('brief').textContent = message},
            start: id => {playerId = id},
            snapshot,
            closed: unavailable,
        })
    } else {
        const workerURL = createWorkerURL()
        const worker = new Worker(workerURL)
        worker.onmessage = ({data}) => snapshot(data)
        worker.onerror = event => unavailable(event.message || 'The browser could not start the simulation worker.')
        transport = {
            send: message => worker.postMessage(message),
            close() {worker.terminate(); URL.revokeObjectURL(workerURL)},
        }
        button.disabled = false
    }
    button.onclick = () => {
        const resume = mode === 'paused'
        if (!resume) {
            yaw = layout.spawnRotations[['carrier','attackers'].includes(role.value) ? 'attackers' : 'defenders'] * Math.PI / 180
            pitch = kick = previousShot = 0
            state = null
        }
        showGame()
        lastInput = ''
        if (!lobbyPath) transport.send(resume ? {kind:'resume'} : {kind:'start', layout, mode:gameMode,map:mapId,role:role.value})
        input()
        capture()
        button.blur()
    }
    const store = byId('shop'), items = byId('shop-items')
    function closeShop() {
        store.hidden = true
        capture()
    }
    byId('close-shop').onclick = closeShop
    byId('purchase').onclick = () => transport.send({kind:'action',action:'buy:'+items.value})
    document.addEventListener('keydown', e => {
        if (mode !== 'playing') return
        if (!store.hidden) {
            if (e.code === 'Escape' || e.code === 'KeyB') closeShop()
            return
        }
        if (!alarm && e.code === 'Tab') { e.preventDefault(); byId('standings').hidden = false; return }
        if (!alarm && e.code === 'KeyB' && state?.players[playerId].buyAllowed) {
            keys.clear(); firing = false; input()
            const side = state.players[playerId].isAttacker ? 'attackers' : 'defenders'
            items.replaceChildren(...shop.filter(s => s.team === side || s.team === 'both').map(s => new Option(s.name+' · $'+s.price,s.buy)))
            store.hidden = false
            if (document.pointerLockElement) document.exitPointerLock()
            items.focus()
            return
        }
        if (e.code === 'Escape') {pause(); return}
        if (['Enter','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.code)) e.preventDefault()
        keys.add(e.code)
        input()
        if (!e.repeat && actions[e.code]) transport.send({kind:'action', action:actions[e.code]})
    })
    document.addEventListener('keyup', e => {if (e.code === 'Tab') byId('standings').hidden = true; keys.delete(e.code);input()})
    document.addEventListener('mousedown', e => {
        if (!alarm && mode === 'playing' && e.button === 2 && store.hidden) transport.send({kind:'action',action:'scope'})
        if (mode === 'playing' && e.button === 0 && (document.pointerLockElement || e.target === renderer.domElement)) {
            firing = true
            capture()
            input()
        }
    })
    renderer.domElement.addEventListener('contextmenu', e => e.preventDefault())
    window.addEventListener('mouseup', () => {firing = false;input()})
    const clampPitch = value => Math.max(-1.35, Math.min(1.35, value))
    document.addEventListener('mousemove', e => {
        const dragging = e.target === renderer.domElement && (e.buttons & 2) !== 0
        if (mode !== 'playing' || (!document.pointerLockElement && !dragging)) return
        yaw += e.movementX * 0.002
        pitch = clampPitch(pitch - e.movementY * 0.002)
        input()
    })
    document.addEventListener('pointerlockchange', () => {
        byId('aim-help').hidden = !!document.pointerLockElement
        if (!document.pointerLockElement && store.hidden) pause()
    })
    document.addEventListener('visibilitychange', () => {if (document.hidden) pause()})
    window.addEventListener('blur', pause)
    window.addEventListener('pagehide', () => {
        transport.close()
        field.dispose()
        hands?.dispose()
        if (alarm) {
            for (const model of figures.values()) releaseFigure(model)
            scene.background.dispose()
        }
        renderer.setAnimationLoop(null)
        renderer.dispose()
    }, {once:true})
    window.addEventListener('pageshow', e => {if (e.persisted) location.reload()})
    function resize() {
        renderer.setSize(innerWidth, innerHeight)
        camera.aspect = innerWidth / innerHeight
        camera.updateProjectionMatrix()
    }
    window.addEventListener('resize', resize)
    resize()
    if (alarm) {
        const [x,z] = layout.spawns.defenders[0]
        camera.position.set(x, 175, -z)
        camera.rotation.y = -layout.spawnRotations.defenders * Math.PI / 180 - .25
    } else {
        camera.position.set(layout.size * .74, layout.size * .73, layout.size * .33)
        camera.lookAt(layout.size / 2, 0, -layout.size / 2)
    }
    let last = performance.now()
    renderer.setAnimationLoop(now => {
        const dt = Math.min(0.1, (now - last) / 1000)
        last = now
        if (mode === 'playing' && state) {
            yaw += (Number(keys.has('ArrowRight')) - Number(keys.has('ArrowLeft'))) * dt * 1.9
            pitch = clampPitch(pitch + (Number(keys.has('ArrowUp')) - Number(keys.has('ArrowDown'))) * dt * 1.5)
            input()
            const me = state.players[playerId]
            const eyes = escape && layout.zombieAlarm?.objectives?.some(s => s.kind === 'deliver') ?
                145-45*(190-(me.headHeight ?? 190))/50 : (me.headHeight ?? 190)-10
            camera.position.set(me.x,(me.y ?? 0)+(me.air ?? 0)+(me.hp ? eyes : 48),-me.z)
            camera.rotation.set(pitch, -yaw, 0, 'YXZ')
            const moving = keys.has('KeyW') || keys.has('KeyA') || keys.has('KeyS') || keys.has('KeyD')
            hands?.update(me, kick, Math.sin(now * (moving ? .014 : .002)) * (moving ? .58 : .16))
            kick = Math.max(0, kick - (me.zombie ? 4 : 7) * dt)
            gun.position.z = -37 + kick * 6
            marker.rotation.y += dt
        }
        field.animateFurniture(now)
        renderer.render(scene, camera)
    })
}
