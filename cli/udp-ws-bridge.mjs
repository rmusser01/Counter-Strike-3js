import {bridge} from '../web/udp-bridge.mjs'
const [webPort = '8081', gamePort = '8080'] = process.argv.slice(2)
const server = bridge(Number(webPort),Number(gamePort))
server.once('listening', () => console.log('WebSocket bridge listening at ws://127.0.0.1:' + webPort))
server.on('error', error => {console.error(error.message); process.exitCode = 1})
