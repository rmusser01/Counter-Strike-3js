import {Setting} from './Setting.js'
import {TeamVoice} from './TeamVoice.js'

// The portable file loads this module only when joined from the hosted lobby.
export function connectObjective(path, map, hud, {status, start, snapshot, closed}) {
    if (!/^\.\/play(?:\/[a-z][a-z0-9-]*)*$/.test(path)) {
        throw new Error('Unknown game lobby.')
    }
    const url = new URL(path, location.href)
    url.protocol = location.protocol === 'https:' ? 'wss:' : 'ws:'
    const socket = new WebSocket(url, 'objective-js')
    socket.binaryType = 'arraybuffer'
    let playerId, voice, context
    const timeout = setTimeout(() => {
        socket.close(1000, 'The lobby did not assign a map.')
    }, 15_000)
    function send(data) {
        if (socket.readyState === WebSocket.OPEN) socket.send(JSON.stringify(data))
    }
    function releaseVoice() {
        voice?.close()
        voice = null
        context?.close().catch(() => {})
        context = null
    }
    socket.onmessage = ({data}) => {
        if (typeof data !== 'string') {voice?.receive(data); return}
        if (data.startsWith('MAP ')) {
            if (data.slice(4) !== map) {
                socket.close(1000, 'The lobby assigned a different map. Rejoin from the menu.')
                return
            }
            clearTimeout(timeout)
            socket.send(map === 'default' ? 'login auto' : 'login-map ' + map + ' auto')
            return
        }
        if (data.startsWith('LOBBY ')) {status(data.slice(6)); return}
        const message = JSON.parse(data)
        if (message.kind === 'start') {
            playerId = message.playerId
            start(playerId)
            if (!/\/(?:solo|practice|attackers|defenders|deathmatch)(?:\/|$)/.test(path) && window.AudioContext) {
                context = new AudioContext()
                voice = new TeamVoice(hud, null, context, new Setting(localStorage.getItem('setting')), frame => {
                    if (socket.readyState === WebSocket.OPEN && socket.bufferedAmount < 4096) socket.send(frame)
                })
            }
        } else if (message.kind === 'snapshot') {
            const frame = message.state
            const me = frame.players[playerId]
            if (voice && me) {
                let teammates = 0
                for (const p of frame.players) {
                    if (p.id !== playerId && !p.bot && (p.isAttacker ?? p.zombie) === (me.isAttacker ?? me.zombie)) teammates |= 1 << p.id
                }
                voice.setTeam(me.isAttacker ?? me.zombie, teammates, id => frame.players[id].name)
            }
            snapshot(frame)
        }
    }
    socket.onclose = event => {
        clearTimeout(timeout)
        releaseVoice()
        closed(event.reason || 'The connection to the lobby closed.')
    }
    return {
        send,
        close() {
            clearTimeout(timeout)
            releaseVoice()
            socket.onclose = socket.onmessage = null
            if (socket.readyState < WebSocket.CLOSING) socket.close()
        },
    }
}
