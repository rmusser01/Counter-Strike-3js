import {readFile,writeFile} from 'node:fs/promises'
import {pathToFileURL} from 'node:url'
import {createMatch} from '../web/simulation/Match.mjs'
import {STEP} from '../web/simulation/SwitchyardMatch.mjs'
import {MatchProtocol} from '../web/match-protocol.mjs'

export async function readRecording(path) {
    const file = path instanceof URL ? path : pathToFileURL(path)
    const [input, meta] = await Promise.all([
        readFile(file, 'utf8'), readFile(new URL(file.href.replace(/\.bin$/, '.json')), 'utf8').then(JSON.parse),
    ])
    const frames = new Map()
    for (const line of input.trim().split(/\r?\n/)) {
        const match = /^(\d+)~(\d+)~(.*)$/.exec(line)
        if (!match) throw new Error('Invalid recorded control entry')
        const tick = Number(match[1]), player = Number(match[2])
        if (!frames.has(tick)) frames.set(tick, new Map())
        frames.get(tick).set(player,match[3])
    }
    return {meta,frames}
}

export function recordedLayout(meta) {
    const map = meta.map
    const xz = p => [p.x,p.z]
    const rect = p => [p.x,p.z,p.width,p.depth]
    // The unbounded fallback plane surrounds a recording. Clip it to the
    // playable area before indexing it, including single-plane test worlds.
    const planes = [...map.floors,...map.walls]
    const size = Math.max(1,...[...map.spawnAttackers,...map.spawnDefenders].flatMap(xz),
        ...planes.flatMap(({s,e}) => [...xz(s),...xz(e)].filter(n => n<99999)))
    const polygons = planes.map(({s,e,p}) => {
        const a = [s.x,s.y,s.z], c = [Math.min(size,e.x),e.y,Math.min(size,e.z)]
        return p === 'xz' ? [a,[c[0],a[1],a[2]],c,[a[0],a[1],c[2]]] :
            [a,[a[0],c[1],a[2]],c,[c[0],a[1],c[2]]]
    })
    const floorRegions = map.floors.map(({s,e}) => [s.x,s.z,e.x,e.z,s.y])
    return {size,polygons,boxes:[],floorRegions,spawns:{attackers:map.spawnAttackers.map(xz),defenders:map.spawnDefenders.map(xz)},
        spawnHeights:{attackers:map.spawnAttackers.map(p => p.y),defenders:map.spawnDefenders.map(p => p.y)},
        spawnRotations:{attackers:map.spawnRotationAttackers,defenders:map.spawnRotationDefenders},
        buyZones:{attackers:rect(map.buyAreaAttackers[0]),defenders:rect(map.buyAreaDefenders[0])},
        sites:(map.plantArea ?? []).map((p,i) => ({name:String(i+1),area:rect(p)}))}
}

// Keep the recording's clock, including short input edges that occur between two host ticks.
export function replayMatch({meta,frames}, observe = () => {}) {
    const layout = recordedLayout(meta)
    const players = Object.values(meta.players).map(p => ({name:'Player '+p.id,isAttacker:p.isAttacker,bot:false}))
    const options = {mode:'competitive',map:'recording',layout,players,settings:{...meta.properties,...meta.actionData}}
    const protocols = players.map((_,playerId) => new MatchProtocol({...options, playerId}))
    const scores = {attackers:0,defenders:0}, kills = []
    let round = 1, game = createMatch({...options,round}), resume = 0, lastSeq = 0
    const duration = meta.tickMs/1000
    const endTick = Math.max(...frames.keys()) + 1
    for (let tick=1;tick<=endTick;tick++) {
        if (game.result && tick*duration >= resume) {
            game = createMatch({...options,round:++round,previous:game})
            lastSeq = 0
        }
        const inputs = new Map()
        for (const [i,protocol] of protocols.entries()) {
            if (tick === 1) protocol.yaw = game.players[i].yaw
            const [control,...actions] = protocol.command(frames.get(tick)?.get(i+1) ?? '')
            if (!control) throw new Error('Unknown recorded command at tick '+tick)
            inputs.set(i,control.input)
            for (const packet of actions) game.action(game.players[i],packet.action,control.input)
        }
        // A single recorded attack is an edge even if its recorded tick spans
        // multiple modern simulation steps.
        for (let elapsed=0;elapsed<duration-1e-9;elapsed+=STEP) {
            const step = Math.min(STEP,duration-elapsed)
            if (game.result) continue
            game.step(inputs,step)
            for (const input of inputs.values()) input.fire=input.secondary=input.jump=false
            if (game.result) {
                scores[game.winner]++
                resume=tick*duration+(meta.properties.round_end_cool_down_sec ?? 0)
            }
            for (const e of game.events) if (e.seq>lastSeq && e.kind === 'kill') kills.push(e)
            lastSeq=game.eventId
        }
        observe({tick,game,round,scores,kills})
    }
    return {game,round,scores,kills}
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
    if (!process.argv[2]) throw new Error('Usage: node cli/replay.mjs recording.bin [demo.json]')
    const recording = await readRecording(process.argv[2])
    const {meta} = recording
    const demo = {floors:meta.map.floors, walls:meta.map.walls,
        player:{head:meta.actionData.playerHeadRadius,body:meta.actionData.playerBoundingRadius,height:meta.actionData.playerHeadHeightStand},states:{}}
    const wire = new MatchProtocol({playerId:0,mode:'competitive',map:'recording',settings:meta.properties})
    const record = ({tick,game,round,scores}) => {
        const state = Object.assign(game.snapshot(0), {round,rounds:meta.properties.max_rounds,freezeSeconds:0,scores})
        demo.states[tick] = JSON.parse(wire.snapshot({kind:'snapshot',state}))
    }
    const {round,scores,kills} = replayMatch(recording, process.argv[3] ? record : undefined)
    if (process.argv[3]) await writeFile(process.argv[3], JSON.stringify(demo), {flag:'wx'})
    console.log(JSON.stringify({round,scores,kills:kills.length}))
}
