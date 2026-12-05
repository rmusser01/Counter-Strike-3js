import {createSocket} from 'node:dgram'
const [code = 'acode', every = '40', port = '8080', map = 'default', pattern = 'random'] = process.argv.slice(2)
const socket = createSocket('udp4')
const commands = ['backward','crouch','forward','jump','left','right','run','stand','walk']
let tick = 0, left = false
socket.on('error', error => {console.error(error.message); socket.close(); process.exitCode = 1})
socket.on('message', buffer => {
    if (JSON.parse(buffer).events.some(e => e.code === 1)) {socket.close(); return}
    if (++tick % Math.max(1,Number(every)) !== 0) return
    if (pattern === 'strafe') {left = !left; socket.send(left ? 'left' : 'right'); return}
    const n = Math.floor(Math.random()*(commands.length+1))
    socket.send(commands[n] ?? 'look ' + Math.floor(Math.random()*360) + ' ' + Math.floor(Math.random()*91-45))
})
socket.connect(Number(port), '127.0.0.1', () => socket.send(map === 'default' ? 'login ' + code : 'login-map ' + map + ' ' + code))
