import assert from 'node:assert/strict'
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import {createRequire} from 'node:module'
import {createServer} from 'node:net'
import {fileURLToPath} from 'node:url'

const WsClient = createRequire(new URL('../../web/package.json', import.meta.url))('ws')

export function socketEvent(socket, type) {
    const signal = AbortSignal.timeout(4000)
    return new Promise((resolve, reject) => {
        signal.addEventListener('abort', () => reject(signal.reason), {once: true})
        socket.addEventListener(type, resolve, {once: true, signal})
        socket.addEventListener('error', () => reject(new Error('WebSocket failed for ' + socket.url)), {once: true, signal})
    })
}

export async function matchEvent(socket, pending) {
    assert.equal(socket.readyState, WebSocket.OPEN, 'Match socket closed before the expected event')
    const controller = new AbortController()
    try {
        return await Promise.race([
            pending,
            once(socket, 'close', {signal: controller.signal}).then(([event]) => {
                throw new Error(`Match closed before the expected event (${event.code}): ${event.reason}`)
            }),
        ])
    } finally {
        controller.abort()
    }
}

export async function openLobby(t, overrides = {}, cwd = fileURLToPath(new URL('../../', import.meta.url))) {
    const probe = createServer()
    probe.listen(0, '127.0.0.1')
    await once(probe, 'listening')
    const {port} = probe.address()
    await new Promise((resolve) => probe.close(resolve))

    const host = spawn(process.execPath, [...process.execArgv, 'web/server.mjs'], {
        cwd,
        env: {...process.env, HOST: '127.0.0.1', PORT: String(port), PLAYERS: '3', GAME_MAP: 'default', GAME_MAP_ROTATION: undefined, ...overrides},
        stdio: ['ignore', 'pipe', 'pipe', 'ipc'],
        windowsHide: true,
    })
    const sockets = []
    let output = ''
    const collect = chunk => { output = (output + chunk).slice(-2048) }
    host.stdout.on('data', collect)
    host.stderr.on('data', collect)
    const exited = once(host, 'exit')
    t.after(async () => {
        // A failed assertion can leave a client waiting in the upgrade or login handshake.
        // Always release the child, including when it failed before announcing readiness.
        const timeout = setTimeout(() => host.kill(), 4000)
        try {
            for (const socket of sockets) {
                if (socket.readyState < WebSocket.CLOSING) socket.close()
            }
            if (host.connected) host.disconnect()
            await exited
        } finally {
            clearTimeout(timeout)
        }
    })
    const signal = AbortSignal.any([t.signal, AbortSignal.timeout(30000)])
    const [status] = await Promise.race([
        once(host, 'message', {signal}),
        exited.then(([code]) => assert.fail('Web lobby exited with code ' + code + '\n' + output)),
    ])
    assert.equal(status, 'listening')

    const join = (path, protocol, options) => {
        const url = 'ws://127.0.0.1:' + port + path
        const socket = options ? new WsClient(url, protocol, options) : new WebSocket(url, protocol)
        sockets.push(socket)
        return socket
    }
    const ready = async (socket, login = 'login auto') => {
        await socketEvent(socket, 'open')
        const status = socketEvent(socket, 'message')
        socket.send(login)
        return (await status).data
    }

    return {join, ready, port}
}
