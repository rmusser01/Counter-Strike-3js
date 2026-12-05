import {createSocket} from 'node:dgram'
import {createInterface} from 'node:readline'

// Run interactively or use the optional repeating command for a test player.
const [code = 'dcode', port = '8080', repeat, map = 'default'] = process.argv.slice(2)
const socket = createSocket('udp4')
const login = map === 'default' ? 'login ' + code : 'login-map ' + map + ' ' + code
socket.on('error', error => {console.error(error.message); socket.close(); process.exitCode = 1})
socket.connect(Number(port), '127.0.0.1', () => {
    socket.send(login)
    if (repeat === 'afk') {setTimeout(() => socket.close(), 1000); return}
    let lines
    if (!repeat) {
        lines = createInterface({input:process.stdin,output:process.stdout})
        lines.on('line', line => {if (line.trim()) socket.send(line.trim())})
        lines.on('close', () => socket.send('CLOSE', () => socket.close()))
    }
    socket.on('message', data => {
        const state = JSON.parse(data)
        if (!repeat) console.log(data.toString())
        if (state.events.some(e => e.code === 1)) {if (lines) lines.close(); else socket.close()}
        else if (repeat) socket.send(repeat)
    })
})
