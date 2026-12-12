import {createReadStream, readdirSync, readFileSync, statSync} from 'node:fs'
import {createServer} from 'node:http'
import {extname, join, resolve} from 'node:path'
import {fileURLToPath} from 'node:url'
import {WebSocket, WebSocketServer} from 'ws'
import {HostedMatch} from './hosted-match.mjs'
import {MatchProtocol, PacedSnapshots} from './match-protocol.mjs'
import {loadInstalledLayout} from '../cli/generateNavmesh.mjs'

const root = fileURLToPath(new URL('../', import.meta.url))
const webRoot = join(root, 'www')
const host = process.env.HOST || '127.0.0.1'
const port = readInt('PORT', 8000, 1, 65535)
const playerCount = readInt('PLAYERS', 3, 2, 20)
const legacyMap = process.env.GAME_MAP
const rotation = process.env.GAME_MAP_ROTATION?.split(',').map((map) => map.trim()) ?? (legacyMap ? [legacyMap] : ['default', 'depot'])
let mapIndex = 0
const hostageMap = 'depot'
const pinnedObjective = process.env.ZOMBIE_ALARM_OBJECTIVE_MAP
const objectiveIds = pinnedObjective ? [pinnedObjective] : ['relay', 'switchyard', 'infirmary']
const objectiveMap = objectiveIds[0]
const fixedDeathmatchMap = legacyMap && process.env.GAME_MAP_ROTATION === undefined ? 'depot' : undefined
const zombieAlarm = [
    {id: 'survival', title: 'Survival', description: 'Outlast the horde or exhaust its shared reinforcements.'},
    {id: 'objective', title: 'Objective', map: objectiveMap, description: objectiveMap === 'relay'
        ? 'Restore power, radio for help and reach the exit at Relay Station. The horde keeps returning.'
        : 'Complete the map’s objectives before time runs out. The horde keeps returning.'},
    {id: 'hardcore', title: 'Hardcore', description: 'Face a larger horde and a faster infection. Find a medkit before you turn.'},
]

for (const map of [...rotation, ...objectiveIds]) {
    if ((!/^[a-z][a-z0-9-]*$/.test(map) || !statSync(join(webRoot, 'resources', 'map', `${map}.layout.json`), {throwIfNoEntry: false})?.isFile())) {
        throw new Error(`Unknown map '${map}' in the lobby map configuration.`)
    }
}
const objectiveMaps = objectiveIds.map((id) => {
    const layout = JSON.parse(readFileSync(join(webRoot, 'resources', 'map', id + '.layout.json'), 'utf8'))
    if (!layout.zombieAlarm?.objectives?.length) throw new Error('The Zombie-Alarm Objective map needs an authored objective route.')
    return {id, title: layout.title || id, delivery: layout.zombieAlarm.objectives.some(stage => stage.kind === 'deliver'),
        mission: layout.zombieAlarm.objectives.map(({label}) => label).join(' → ')}
})

function readInt(name, fallback, min, max) {
    const value = Number(process.env[name] ?? fallback)
    if (!Number.isInteger(value) || value < min || value > max) {
        throw new Error(`${name} must be an integer between ${min} and ${max}.`)
    }
    return value
}

function loginRequest(map, code) {
    return map === 'default' ? `login ${code}` : `login-map ${map} ${code}`
}

const contentTypes = new Map([
    ['.html', 'text/html; charset=utf-8'], ['.js', 'text/javascript; charset=utf-8'],
    ['.css', 'text/css; charset=utf-8'], ['.json', 'application/json'], ['.wasm', 'application/wasm'],
    ['.glb', 'model/gltf-binary'], ['.png', 'image/png'], ['.jpg', 'image/jpeg'],
    ['.ico', 'image/x-icon'], ['.wav', 'audio/wav'], ['.mp3', 'audio/mpeg'],
    ['.ogg', 'audio/ogg'], ['.flac', 'audio/flac'], ['.ttf', 'font/ttf'],
    ['.hdr', 'application/octet-stream'],
])
const files = new Map([
    ['/', join(webRoot, 'index.html')],
    ['/index.html', join(webRoot, 'index.html')],
    ['/favicon.ico', join(webRoot, 'favicon.ico')],
    ['/map-maker.html', join(webRoot, 'map-maker.html')],
    ['/switchyard.html', join(webRoot, 'switchyard.html')],
    ...['demoPlayer', 'playerGenerator', 'mapGenerator'].map(name => ['/' + name + '.html', join(webRoot, name + '.html')]),
])
function indexFiles(dir, prefix) {
    for (const entry of readdirSync(dir, {withFileTypes: true})) {
        const path = join(dir, entry.name)
        const url = `${prefix}/${entry.name}`
        if (entry.isDirectory()) {
            indexFiles(path, url)
        } else if (entry.isFile() && contentTypes.has(extname(entry.name))) {
            files.set(url, path)
        }
    }
}
indexFiles(join(webRoot, 'assets'), '/assets')
indexFiles(join(webRoot, 'resources'), '/resources')

const server = createServer((request, response) => {
    if (request.method !== 'GET' && request.method !== 'HEAD') {
        response.writeHead(405, {Allow: 'GET, HEAD'}).end()
        return
    }

    let pathname
    try {
        pathname = decodeURIComponent(new URL(request.url, 'http://localhost').pathname)
    } catch {
        response.writeHead(400).end()
        return
    }
    if (pathname === '/api/lobby') {
        response.writeHead(200, {'Content-Type': 'application/json', 'Cache-Control': 'no-store'})
        const map = rotation[mapIndex]
        const lobby = {players: playerCount, zombieAlarm, objectiveMaps, carrierVolunteers: true, counterStrike: true, hostageMap, deathmatchMap: fixedDeathmatchMap ?? map}
        if (map !== 'default') lobby.map = map
        response.end(request.method === 'HEAD' ? undefined : JSON.stringify(lobby))
        return
    }

    const file = files.get(pathname)
    const stat = file && statSync(file, {throwIfNoEntry: false})
    if (!stat?.isFile()) {
        response.writeHead(404).end()
        return
    }

    response.writeHead(200, {
        'Content-Type': contentTypes.get(extname(file)),
        'Content-Length': stat.size,
        'Cache-Control': pathname.startsWith('/resources/') && !pathname.endsWith('.layout.json') ? 'public, max-age=3600' : 'no-cache',
        'X-Content-Type-Options': 'nosniff',
    })
    if (request.method === 'HEAD') {
        response.end()
        return
    }
    const stream = createReadStream(file)
    stream.on('error', () => response.destroy())
    response.on('close', () => stream.destroy())
    stream.pipe(response)
})

// Player controls and microphone frames each fit in a single bounded message.
const websockets = new WebSocketServer({
    noServer: true, maxPayload: 960,
    // Full rosters repeat player fields. Compress large snapshots and send short controls and voice frames immediately.
    perMessageDeflate: {
        serverNoContextTakeover: true, clientNoContextTakeover: true,
        threshold: 4096, zlibDeflateOptions: {level: 1},
    },
    handleProtocols(protocols, request) {
        const route = playRoutes.get(request.url)
        if (protocols.has('objective-js')) return 'objective-js'
        if (protocols.has('frame-pacing-v2') && route.soloCode) return 'frame-pacing-v2'
        if (protocols.has('frame-pacing') && route.soloCode) return 'frame-pacing'
        if (protocols.has('team-voice') && !route.soloCode) return 'team-voice'
        return protocols.has('lobby-map') ? 'lobby-map' : false
    },
})
const legacyClose = Buffer.from('CLOSE')
const poseAck = Buffer.from('POSE')
const directions = new Set(['forward', 'backward', 'left', 'right'])
const movementTimeoutMs = 500
const rescue = {mode: 'hostage', map: hostageMap, action: 'Hostage Rescue', config: process.env.HOSTAGE_CONFIG}
const practice = {mode: 'competitive', action: 'Competitive Practice', config: process.env.PRACTICE_CONFIG}
const playRoutes = new Map([
    ['/play/competitive', {mode: 'competitive', action: 'Competitive', config: process.env.COMPETITIVE_CONFIG}],
    ['/play/hostage', rescue],
    ['/play/deathmatch', {mode: 'deathmatch', map: fixedDeathmatchMap, action: 'Solo Deathmatch', soloCode: 'dcode', config: process.env.DEATHMATCH_CONFIG}],
])
for (const [side, soloCode] of [['attackers', 'acode'], ['defenders', 'dcode']]) {
    playRoutes.set('/play/practice/' + side, {...practice, soloCode})
    playRoutes.set('/play/hostage/' + side, {...rescue, action: 'Solo Hostage Rescue', soloCode})
}
for (const {id, title, map} of zombieAlarm) {
    const path = '/play/zombie-alarm/' + id
    const mode = id === 'survival' ? 'zombie-alarm' : 'zombie-alarm-' + id
    const route = {mode, map, action: 'Zombie-Alarm · ' + title, config: process.env.GAME_CONFIG}
    addAlarmRoutes(path, route)
    if (id === 'objective') {
        addAlarmRoutes(path + '/' + map, route)
        for (const mission of objectiveMaps.slice(1)) {
            addAlarmRoutes(path + '/' + mission.id, {mode, map: mission.id, action: mission.title, config: process.env.GAME_CONFIG})
        }
    }
}
function addAlarmRoutes(path, route) {
    playRoutes.set(path, route)
    playRoutes.set(path + '/volunteer', route)
    playRoutes.set(path + '/solo/survivors', {...route, soloCode: 'dcode'})
    playRoutes.set(path + '/solo/zombies', {...route, soloCode: 'acode'})
}
// Older browser clients join the same Survival queues.
playRoutes.set('/play', playRoutes.get('/play/zombie-alarm/survival'))
playRoutes.set('/play/solo', playRoutes.get('/play/zombie-alarm/survival/solo/survivors'))
const peers = new Set()
let match = null
let stopping = false

server.on('upgrade', (request, connection, head) => {
    const route = playRoutes.get(request.url)
    let allowedOrigin = true
    if (request.headers.origin !== undefined) {
        try {
            const origin = new URL(request.headers.origin)
            allowedOrigin = ['http:', 'https:'].includes(origin.protocol) && origin.host === request.headers.host
        } catch {
            allowedOrigin = false
        }
    }
    if (stopping || !route || !allowedOrigin) {
        connection.end('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n')
        return
    }
    const carrierVolunteer = request.url.endsWith('/volunteer')
    const loopback = /^(?:::ffff:)?127\.|^::1$/.test(connection.remoteAddress ?? '')
    websockets.handleUpgrade(request, connection, head, (socket) => websockets.emit('connection', socket, route, carrierVolunteer, loopback))
})

function sendStatus(peer, status) {
    if (peer.socket.readyState === WebSocket.OPEN) peer.socket.send(`LOBBY ${status}`)
}

function updateLobby() {
    if (match || stopping) return
    const ready = [...peers].filter((peer) => peer.ready && peer.socket.readyState === WebSocket.OPEN)
    const route = ready[0]?.route
    if (route?.soloCode || ready.length === playerCount) {
        startMatch(ready, route)
        return
    }
    ready.forEach((peer) => sendStatus(peer, `Waiting for players (${ready.length}/${playerCount})`))
}

function stopMatch(active, reason) {
    if (match !== active) return
    active.game?.stop()
    if (active.live && !active.route.map) mapIndex = (mapIndex + 1) % rotation.length
    match = null
    for (const peer of active.members) {
        peers.delete(peer)
        if (peer.socket.readyState === WebSocket.OPEN) peer.socket.close(1000, reason)
    }
}

function startMatch(members, route) {
    const {mode, action, soloCode, config} = route
    const map = members[0].map
    members.forEach(peer => sendStatus(peer, 'Starting ' + action + '...'))
    const active = {members, route, live: false}
    match = active
    try {
        const layout = loadInstalledLayout(map)
        const settings = config ? JSON.parse(readFileSync(resolve(root, config), 'utf8')) : {}
        active.game = new HostedMatch({mode, map, layout, members, playerCount, settings, soloCode})
        for (const peer of members) {
            if (peer.modern) continue
            const protocol = new MatchProtocol({playerId: peer.playerId, mode, map, settings: active.game.settings,
                playerCount: active.game.roster.length, layout})
            peer.sendMatch = message => {
                const frame = protocol.frame(message)
                if (frame) sendSnapshot(peer, peer.pacing ? peer.pacing.offer(frame) : frame)
            }
            peer.sampleInput = () => {
                const held = performance.now() < peer.movementExpires ? peer.movement : ''
                return protocol.command(peer.textCommands.shift() ?? held)
            }
        }
        active.game.start(error => {
            if (error) console.error('Match stopped:', error.message)
            stopMatch(active, error ? 'The game server stopped. Try again.' : 'Match finished. Join again to play.')
        })
        active.live = true
    } catch (error) {
        console.error('Could not start match:', error.message)
        stopMatch(active, 'The game server stopped. Try again.')
    }
}

function relayVoice(peer, frame) {
    const active = match
    // Two header bytes and 384 signed 16-bit samples (24 ms of mono audio).
    if (!peer.voice || peer.playerId == null || !active?.live || frame.length !== 770 || !active.members.includes(peer)) return
    const now = performance.now()
    if (peer.nextVoiceAt > now + 72) return
    peer.nextVoiceAt = Math.max(now, peer.nextVoiceAt ?? now) + 24
    const side = active.game.team(peer.playerId)
    if (side !== frame.readUInt16LE()) return
    for (const other of active.members) {
        if (other !== peer && other.voice && active.game.team(other.playerId) === side
            && other.socket.readyState === WebSocket.OPEN && other.socket.bufferedAmount < 32768) {
            // Each receiver's protocol determines the ID used in its roster.
            const audio = Buffer.from(frame)
            audio.writeUInt16LE(peer.playerId + (other.modern ? 0 : 1))
            other.socket.send(audio, {binary: true})
        }
    }
}

function sendSnapshot(peer, frame) {
    if (frame && peer.socket.readyState === WebSocket.OPEN) {
        peer.socket.send(JSON.stringify(frame), {compress: peer.compressSnapshots && peer.socket.bufferedAmount === 0})
    }
}

function queuePlayerInput(peer, data) {
    if (peer.socket.protocol === 'frame-pacing-v2') {
        const commands = data.length ? data.toString().split('|') : []
        const movement = commands.filter(command => directions.has(command))
        const held = movement.join('|')
        const changed = held !== peer.movement
        peer.movement = held
        peer.movementExpires = performance.now() + movementTimeoutMs
        // Keep taps and actions in order. The simulation can repeat directions between samples.
        if (movement.length === commands.length && (!changed || !held)) return
    }
    if (data.length && peer.textCommands.length < 8) peer.textCommands.push(data.toString())
}

websockets.on('connection', (socket, route, carrierVolunteer, loopback) => {
    socket.on('error', () => socket.terminate())
    const slots = route.soloCode ? 1 : playerCount
    if (match || peers.size >= slots || [...peers].some((peer) => peer.route !== route)) {
        const reason = route.soloCode ? 'Another lobby is open. Try again when it is free.' : 'This lobby is full. Try again after the match.'
        socket.close(1013, reason)
        return
    }
    const map = route.map ?? rotation[mapIndex]
    const paced = socket.protocol === 'frame-pacing' || socket.protocol === 'frame-pacing-v2'
    const modern = socket.protocol === 'objective-js'
    const peer = {
        socket, route, map, carrierVolunteer, modern, voice: socket.protocol === 'team-voice' || (socket.protocol === 'objective-js' && !route.soloCode),
        // Keep local poses and gameplay events out of the asynchronous compression queue.
        pacing: paced ? new PacedSnapshots() : null, compressSnapshots: !(paced && loopback),
        movement: '', movementExpires: 0,
        ready: false, missedPongs: 0, textCommands: [],
    }
    peers.add(peer)
    const loadingMap = socket.protocol === 'lobby-map' || socket.protocol === 'objective-js' || peer.voice || paced
    if (loadingMap) socket.send('MAP ' + map)
    const login = setTimeout(() => socket.close(1008, 'The lobby did not receive a join request.'), loadingMap ? 90000 : 5000)
    socket.on('pong', () => peer.missedPongs = 0)
    socket.on('message', (data, binary) => {
        peer.missedPongs = 0
        if (binary) {
            relayVoice(peer, data)
            return
        }
        if (!peer.ready) {
            clearTimeout(login)
            if (data.toString() !== loginRequest(map, 'auto')) {
                socket.close(1008, `Reload the page and use ${route.action} to join this lobby.`)
                return
            }
            peer.ready = true
            updateLobby()
        } else if (!match?.live || !match.members.includes(peer)) {
            return
        } else if (peer.modern) {
            match.game.command(peer, data)
        } else if (peer.pacing && data.equals(poseAck)) {
            sendSnapshot(peer, peer.pacing.acknowledge())
        } else if (!data.equals(legacyClose)) {
            queuePlayerInput(peer, data)
        }
    })
    socket.on('close', () => {
        clearTimeout(login)
        peers.delete(peer)
        if (match && match.members.includes(peer)) {
            stopMatch(match, match.live ? 'A player left the match.' : 'A player left while the match was getting ready.')
        }
        updateLobby()
    })
})

const heartbeat = setInterval(() => {
    for (const peer of peers) {
        if (peer.missedPongs >= 2) {
            peer.socket.terminate()
        } else if (peer.socket.readyState === WebSocket.OPEN) {
            peer.missedPongs++
            peer.socket.ping()
        }
    }
}, 25000)
heartbeat.unref()

function shutdown() {
    if (stopping) return
    stopping = true
    clearInterval(heartbeat)
    if (match) stopMatch(match, 'The web host shut down.')
    websockets.clients.forEach((socket) => socket.terminate())
    websockets.close()
    server.close()
}
process.once('SIGINT', shutdown)
process.once('SIGTERM', shutdown)
if (process.connected) process.once('disconnect', shutdown)
server.listen(port, host, () => {
    console.log(`Game lobby on http://${host}:${port}/ (${playerCount} players)`)
    if (process.connected) process.send('listening')
})
