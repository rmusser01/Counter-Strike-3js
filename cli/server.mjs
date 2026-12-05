import {readFile} from 'node:fs/promises'
import {isIPv4} from 'node:net'
import {startDirectServer} from '../web/direct-server.mjs'
import {loadInstalledLayout} from './generateNavmesh.mjs'

const usage = 'node cli/server.mjs [players] [port] [--bots=N] [--bind=IPv4] [--mode=competitive|survival|deathmatch|hostage|infection|zombie-alarm|zombie-alarm-hardcore|zombie-alarm-objective] [--map=ID] [--config=rules.json] [--debug]'
try {
    const options = {}, positional = []
    for (const arg of process.argv.slice(2)) {
        if (arg === '--help') { console.log(usage); process.exit(0) }
        if (arg === '--debug') { options.debug = true; continue }
        if (!arg.startsWith('--')) { positional.push(arg); continue }
        const option = /^--(mode|map|bind|config|bots)=(.+)$/.exec(arg)
        if (!option) throw new Error('Unknown option ' + arg)
        options[option[1]] = option[2]
    }
    const [players = '1', port = '8080'] = positional
    const {mode = 'competitive', bind = '0.0.0.0', bots = '0'} = options
    if (!/^\d+$/.test(players) || +players < 1 || +players > 20 || !/^\d+$/.test(port) ||
        +port < 1 || +port > 65535 || !/^\d+$/.test(bots) || +bots >= +players || !isIPv4(bind) || positional.length > 2)
        throw new Error('Expected 1–20 seats, at least one human seat, an IPv4 bind address and a port between 1 and 65535.')
    if (!['competitive','survival','deathmatch','hostage','infection','zombie-alarm','zombie-alarm-hardcore','zombie-alarm-objective'].includes(mode))
        throw new Error('Unknown game mode ' + mode)
    if (+players < 2 && !['competitive','survival'].includes(mode)) throw new Error(mode + ' requires at least two players.')
    const map = options.map ?? (['deathmatch','hostage'].includes(mode) ? 'depot' : mode === 'zombie-alarm-objective' ? 'relay' : 'default')
    if (!/^[a-z][a-z0-9-]{0,47}$/.test(map)) throw new Error('Invalid map ID')
    const layout = loadInstalledLayout(map)
    const overrides = options.config ? JSON.parse(await readFile(options.config, 'utf8')) : {}
    if (!overrides || typeof overrides !== 'object' || Array.isArray(overrides)) throw new Error('Expected a match settings object.')
    const settings = {...(mode === 'competitive' && +bots ? {start_money:16000,max_rounds:6,freeze_time_sec:5} : {}),
        ...(options.debug ? {freeze_time_sec:0, half_time_freeze_sec:0, randomize_spawn_position:false} : {}), ...overrides}
    const host = await startDirectServer({bind, port:+port, playerCount:+players, bots:+bots, map, layout,
        mode: mode === 'infection' ? 'zombie-alarm' : mode, settings})
    console.log('Serving ' + mode + ' on ' + map + ' at ' + bind + ':' + host.port + ' (UDP and WebSocket)')
    process.send?.({port:host.port})
    const close = () => host.close()
    process.once('SIGTERM', close)
    process.once('SIGINT', close)
    if (process.send) process.once('disconnect', close)
} catch (error) {
    console.error(error.message + '\n' + usage)
    process.exitCode = 1
}
