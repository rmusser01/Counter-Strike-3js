import {TeamVoice} from './TeamVoice.js'

const frameProtocols = ['frame-pacing-v2', 'frame-pacing']

export class WebSocketConnector {
    #game
    #socket
    #voice
    #inputTimer

    constructor(game) {
        this.#game = game
    }

    async reserveLobbyMap(url, paceFrames) {
        const protocols = ['lobby-map', 'team-voice']
        if (paceFrames) protocols.push(...frameProtocols)
        const socket = new WebSocket(url, protocols)
        socket.binaryType = 'arraybuffer'
        this.#socket = socket
        let timeout
        try {
            return await new Promise((resolve, reject) => {
                timeout = setTimeout(() => reject(new Error('The lobby did not assign a map.')), 15000)
                socket.onclose = (event) => reject(new Error(event.reason || 'The lobby connection closed.'))
                socket.onmessage = ({data}) => {
                    if (typeof data === 'string' && data.startsWith('MAP ')) resolve(data.slice(4))
                    else reject(new Error('Unexpected map assignment from the lobby.'))
                }
            })
        } finally {
            clearTimeout(timeout)
            socket.onmessage = socket.onclose = null
        }
    }

    close() {
        clearInterval(this.#inputTimer)
        this.#voice?.close()
        this.#voice = undefined
        const socket = this.#socket
        this.#socket = undefined
        if (!socket) return
        if (socket.readyState === WebSocket.OPEN) socket.send('CLOSE')
        if (socket.readyState < WebSocket.CLOSING) socket.close()
    }

    startInputClock(control, tickMs) {
        const socket = this.#socket
        if (!frameProtocols.includes(socket?.protocol)) return
        clearInterval(this.#inputTimer)
        let hadInput = false
        this.#inputTimer = setInterval(() => {
            if (socket.readyState !== WebSocket.OPEN) return
            const command = control.getTickAction()
            // A single empty sample releases held movement at the relay.
            if (command || (hadInput && socket.protocol === 'frame-pacing-v2')) socket.send(command)
            hadInput = Boolean(command)
        }, tickMs)
    }

    enableTeamVoice(hud, context, setting) {
        const socket = this.#socket
        if (socket.protocol !== 'team-voice' || this.#game.isDeathmatch()) return
        this.#voice = new TeamVoice(hud, this.#game, context, setting, (frame) => {
            if (socket.readyState === WebSocket.OPEN && socket.bufferedAmount < 4096) socket.send(frame)
        })
    }

    connect(url, login, control, onLobbyStatus) {
        const socket = this.#socket ?? new WebSocket(url)
        if (socket.readyState >= WebSocket.CLOSING) throw new Error('The lobby closed while loading the map. Join again.')
        this.#socket = socket
        socket.onclose = (event) => {
            if (this.#socket === socket) {
                clearInterval(this.#inputTimer)
                this.#game.end(event.reason || 'WebSocket connection to ' + url.host + ' closed')
            }
        }
        if (socket.readyState === WebSocket.OPEN) socket.send(login)
        else socket.onopen = () => socket.send(login)
        socket.onmessage = (event) => {
            if (this.#socket === socket) {
                if (typeof event.data !== 'string') {
                    this.#voice?.receive(event.data)
                    return
                }
                if (onLobbyStatus && event.data.startsWith('LOBBY ')) {
                    onLobbyStatus(event.data.slice(6))
                    return
                }
                // Older bridges use each reply to advance their receive loop.
                const paced = frameProtocols.includes(socket.protocol)
                const pose = this.#game.receiveState(event.data, paced ? null : control, (response) => {
                    if (!onLobbyStatus || response) socket.send(response)
                })
                if (pose && paced) {
                    requestAnimationFrame(() => {
                        if (this.#socket === socket && socket.readyState === WebSocket.OPEN) socket.send('POSE')
                    })
                }
                this.#voice?.syncTeam()
            }
        }
    }
}
