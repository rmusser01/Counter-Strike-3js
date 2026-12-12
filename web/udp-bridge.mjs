import {createSocket} from 'node:dgram'
import {WebSocket, WebSocketServer} from 'ws'

// Each browser needs its own UDP endpoint to keep its seat and inputs separate.
export function bridge(webPort, gamePort, bind = '127.0.0.1') {
    const server = new WebSocketServer({host:bind, port:webPort, maxPayload:960})
    server.on('connection', client => {
        const udp = createSocket('udp4')
        let closing = false
        udp.on('error', () => client.close(1011, 'Unable to reach game server'))
        udp.on('message', data => {
            if (client.readyState === WebSocket.OPEN) client.send(data.toString())
        })
        client.on('message',(data,binary) => {if (!binary) udp.send(data,gamePort,'127.0.0.1')})
        client.on('error', () => client.terminate())
        client.on('close', () => {
            if (closing) return
            closing = true
            udp.send('CLOSE',gamePort,'127.0.0.1', () => udp.close())
        })
    })
    return server
}
