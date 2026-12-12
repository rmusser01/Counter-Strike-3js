import {createSocket} from 'node:dgram'
import {createServer} from 'node:http'
import {once} from 'node:events'
import {WebSocket, WebSocketServer} from 'ws'
import {HostedMatch, matchSettings} from './hosted-match.mjs'
import {MatchProtocol} from './match-protocol.mjs'

// One authority serves both transports. UDP peers are identified by the bound
// endpoint just as WebSocket peers are identified by the accepted socket.
export async function startDirectServer({bind,port,playerCount,bots,map,layout,mode,settings}) {
    settings = matchSettings(mode,false,settings ?? {})
    const udp = createSocket('udp4')
    const http = createServer((_, res) => res.writeHead(200, {'Content-Type':'text/plain'}).end(mode + ' on ' + map + '\n'))
    const ws = new WebSocketServer({server:http, maxPayload:960})
    const peers = new Map()
    let match, warmup, stopping = false
    const failure = (reason, detail = {}) => JSON.stringify({players:[], events:[{code:1,data:{reason,...detail}}]})

    function finish(error) {
        clearTimeout(warmup)
        warmup = null
        match?.stop()
        match = null
        for (const peer of peers.values()) {
            if (error) peer.write(failure(9))
            peer.disconnect()
        }
        peers.clear()
        if (error) console.error(error.message)
    }
    function release(key) {
        if (!peers.delete(key)) return
        if (match) finish(new Error('A player disconnected.'))
        else if (!peers.size) {clearTimeout(warmup); warmup = null}
    }
    function receive(key, buffer, write, disconnect, buffered = () => 0) {
        if (stopping || buffer.length > 960) return
        const text = buffer.toString()
        if (text === 'CLOSE') {release(key); return}
        const peer = peers.get(key)
        if (peer) {
            if (match && !text.startsWith('login') && peer.pending.length < 32) peer.pending.push(text)
            return
        }
        const login = /^(?:login|login-map ([a-z][a-z0-9-]*)) (acode|dcode)$/.exec(text)
        if (!login || match) return
        if ((login[1] ?? 'default') !== map) {write(failure(8, {map})); disconnect(); return}
        const next = {map,teamCode:login[2],commands:[],pending:[],write,disconnect}
        next.socket = {readyState:WebSocket.OPEN, get bufferedAmount() {return buffered()}, close:() => release(key)}
        next.sendMatch = packet => {
            const wire = next.protocol.snapshot(packet)
            if (wire) write(wire)
        }
        next.sampleInput = () => next.protocol.command(next.pending.shift() ?? '')
        peers.set(key, next)
        if (peers.size !== playerCount-bots) {
            warmup ??= setTimeout(() => {
                for (const p of peers.values()) p.write(failure(1))
                finish()
            }, 60_000)
            return
        }
        clearTimeout(warmup)
        warmup = null
        const members = [...peers.values()]
        try {
            match = new HostedMatch({mode,map,layout,members,playerCount,settings,soloCode:null,direct:true})
            members.forEach((p,playerId) => {
                p.protocol = new MatchProtocol({mode,map,layout,settings:match.settings,playerCount,playerId})
            })
            match.start(finish)
        } catch (error) {finish(error)}
    }

    udp.on('message', (data, sender) => {
        const key = sender.address + ':' + sender.port
        receive(key,data,s => {
            if (Buffer.byteLength(s) <= 65507) udp.send(s,sender.port,sender.address)
        },() => {})
    })
    ws.on('connection', socket => {
        socket.on('error', () => release(socket))
        socket.on('close', () => release(socket))
        socket.on('message', (data,binary) => {
            if (!binary) receive(socket,data,s => {
                if (socket.readyState === WebSocket.OPEN) socket.send(s)
            },() => socket.close(),() => socket.bufferedAmount)
        })
    })
    async function close() {
        if (stopping) return
        stopping = true
        finish()
        for (const socket of ws.clients) socket.terminate()
        ws.close()
        http.close()
        try {udp.close()} catch (e) {if (e.code !== 'ERR_SOCKET_DGRAM_NOT_RUNNING') throw e}
    }
    try {
        const ready = once(http, 'listening')
        http.listen(port,bind)
        await ready
        const actualPort = http.address().port
        const udpReady = once(udp, 'listening')
        udp.bind(actualPort,bind)
        await udpReady
        return {port:actualPort, close}
    } catch (error) {
        await close()
        throw error
    }
}
