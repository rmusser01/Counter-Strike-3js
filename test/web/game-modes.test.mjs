import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'
import {portableWorker} from '../../web/build-solo.mjs'
import {createMatch} from '../../web/simulation/Match.mjs'
import {equipment,shop} from '../../web/simulation/Equipment.mjs'
import {STEP} from '../../web/simulation/SwitchyardMatch.mjs'

const layout = map => JSON.parse(readFileSync(new URL('../../www/resources/map/'+map+'.layout.json',import.meta.url)))
const actor = (isAttacker,bot = false) => ({name:bot ? 'Bot' : 'Player',isAttacker,bot,zombie:isAttacker})
function match(mode,players = [actor(true),actor(false)],settings = {},map = mode.endsWith('objective') ? 'relay' : 'depot') {
    return createMatch({mode,map,layout:layout(map),players,settings:{randomize_spawn_position:false,...settings}})
}
function run(game,seconds,input = {}) {
    for (let i=0;i<Math.ceil(seconds/STEP) && !game.result;i++) game.step(input)
}
const standAt = (p,x,z) => Object.assign(p,{x,z,y:0})

test('planting survives the round deadline and the last attacker, and uninterrupted defusing wins',() => {
    const game = match('competitive',undefined,{round_time_ms:300,bomb_plant_time_ms:150,bomb_defuse_time_ms:180,bomb_explode_time_ms:1600})
    const [attacker,defender] = game.players
    standAt(attacker,1650,4140)
    run(game,.24,{use:true})
    assert.ok(game.bomb.planted)
    game.damage(defender,attacker,120,4)
    run(game,.45)
    assert.equal(game.result,null)
    standAt(defender,game.bomb.x,game.bomb.z)
    run(game,.08,new Map([[1,{use:true}]]))
    run(game,.14)
    assert.equal(game.bomb.worker,null)
    run(game,.24,new Map([[1,{use:true}]]))
    assert.equal(game.reason,2)
    assert.equal(game.winner,'defenders')
})

test('a solo attacking bot follows the depot approaches, plants, and wins on explosion',() => {
    const game = match('competitive',[actor(false),actor(true,true)])
    run(game,160)
    assert.equal(game.reason,3)
    assert.ok(game.events.some(e => e.kind === 'plant'))
})

test('the bomb carrier chooses a reachable part of a custom site when its center is obstructed',() => {
    const arena = layout('depot')
    arena.sites = [{name:'X',area:[2200,1400,2000,800]}]
    arena.boxes = [[3000,0,1600,400,400,400,'wall']]
    const game = createMatch({mode:'competitive',layout:arena,map:'custom',players:[actor(true,true),actor(false)],
        duration:20,settings:{randomize_spawn_position:false,bomb_plant_time_ms:300,bomb_explode_time_ms:1000}})
    run(game,21)
    assert.equal(game.reason,3)
})

test('a defender bot escorts both Freight Depot hostages and a guard bot holds one until timeout',() => {
    const rescue = match('hostage',[actor(true),actor(false,true)])
    run(rescue,116)
    assert.deepEqual(rescue.hostages.map(h => h.rescued),[true,true])
    assert.equal(rescue.reason,4)
    const guard = match('hostage',[actor(false),actor(true,true)],{round_time_ms:15000})
    run(guard,16)
    assert.equal(guard.winner,'attackers')
    const p = guard.players[1]
    assert.ok(guard.hostages.some(h => Math.hypot(p.x-h.x,p.z-h.z)<360))
})

test('a hostage follows one defender until their death and the next defender can extract them',() => {
    const game = match('hostage',[actor(true),actor(false),actor(false)])
    const [attacker,escort,second] = game.players
    const [h] = game.hostages
    standAt(escort,h.x,h.z)
    game.action(escort,'use')
    game.action(escort,'use')
    assert.deepEqual(game.hostages.map(h => h.escortId),[1,null])
    game.damage(attacker,escort,100,2)
    game.step()
    assert.equal(h.escortId,null)
    standAt(second,h.x,h.z)
    game.action(second,'use')
    standAt(second,3000,5200)
    game.step()
    assert.equal(h.rescued,true)
})

test('Deathmatch awards same-team kills, respawns with a rifle, and reports tied leaders',() => {
    const game = match('deathmatch',[actor(true),actor(true),actor(false)],{deathmatch_respawn_ms:300,round_time_ms:1000})
    const [shooter,victim] = game.players
    const old = {x:victim.x,z:victim.z}
    standAt(shooter,old.x,old.z-120)
    victim.hp = 1
    game.step({yaw:0,fire:true})
    assert.equal(victim.hp,0)
    assert.equal(shooter.kills,1)
    run(game,.2)
    assert.equal(victim.hp,0)
    run(game,.2)
    assert.deepEqual([victim.hp,victim.slot,victim.gunId,victim.ammo,victim.deaths],[100,1,5,30,1])
    assert.ok(Math.hypot(victim.x-shooter.x,victim.z-shooter.z)>120)
    game.damage(game.players[2],victim,100,6)
    run(game,1)
    assert.deepEqual(game.winnerIds,[0,2])
    assert.equal(game.drops.length,0)
})

test('all catalog firearms use team restrictions, prices, equip slots, capacity, and scope levels',() => {
    const game = match('competitive',undefined,{start_money:16000})
    const firearms = shop.filter(gun => gun.magazine)
    assert.equal(firearms.filter(item => item.family !== 'stun').length,34)
    for (const gun of firearms) {
        const p = game.players[gun.team === 'defenders' ? 1 : 0]
        if (gun.team !== 'both') assert.equal(game.buy(game.players[1-p.id],gun.buy),false,gun.name)
        p.money = 16000
        delete p.inventory[gun.slot]
        assert.ok(game.buy(p,gun.buy),gun.name)
        assert.deepEqual([p.gunId,p.slot,p.ammo,p.money],[gun.id,gun.slot,gun.magazine,16000-gun.price])
        game.action(p,'scope')
        assert.equal(p.scope,gun.zoom ? 1 : 0)
    }
    const p = game.players[0]
    standAt(p,1750,1500)
    assert.equal(game.buy(p,1),false)
    assert.ok(equipment.has(51))
})

test('round resets carry earned cash and surviving weapons until halftime',() => {
    const players = [actor(true),actor(false)]
    const options = {mode:'competitive',map:'depot',layout:layout('depot'),players,settings:{randomize_spawn_position:false,start_money:8000}}
    const previous = createMatch(options)
    const [p,q] = previous.players
    previous.buy(p,1)
    previous.buy(q,14)
    previous.damage(p,q,100,5)
    previous.step()
    const next = createMatch({...options,round:2,previous})
    assert.equal(next.players[0].money,p.money)
    assert.equal(next.players[0].inventory[1].id,5)
    assert.equal(next.players[1].kit,false)
    const half = createMatch({...options,round:3,previous:next,halftime:true})
    assert.equal(half.players[0].money,8000)
    assert.equal(half.players[0].inventory[1],undefined)
})

test('Relay bots complete all three stations; a boarded opening blocks movement until the horde finishes tearing',() => {
    const game = match('zombie-alarm-objective',[actor(true),actor(false,true)])
    run(game,181)
    assert.equal(game.winner,'defenders')
    assert.equal(game.stage,3)
    const relay = match('zombie-alarm-objective')
    const [zombie,survivor] = relay.players
    const [door] = relay.barricades
    standAt(survivor,door.x,door.z-90)
    assert.ok(relay.useBarricade(survivor))
    assert.equal(door.state,'boarded')
    assert.equal(relay.nav.clear(survivor,{x:door.x,z:door.z+150}),false)
    standAt(zombie,door.x,door.z+120)
    assert.ok(relay.useBarricade(zombie))
    run(relay,1)
    assert.equal(door.state,'boarded')
    run(relay,.6)
    assert.equal(door.state,'broken')
    assert.ok(relay.nav.clear(survivor,zombie))
})

test('Hardcore medkits cure incubation, conversion creates another Carrier and adds ten seconds once',() => {
    const game = match('zombie-alarm-hardcore',[actor(true),actor(false),actor(false)],{round_time_ms:10000})
    const [carrier,survivor] = game.players
    game.strike(carrier,survivor)
    assert.equal(game.snapshot().players[1].turnSeconds,6)
    const kit = game.supplies.find(s => s.kind === 'medkit')
    standAt(survivor,kit.x,kit.z)
    assert.ok(game.take(survivor,kit))
    assert.equal(survivor.turnAt,0)
    run(game,1)
    game.strike(carrier,survivor)
    run(game,6.1)
    assert.ok(survivor.zombie && game.carriers.has(survivor.id))
    assert.equal(game.duration,20)
    run(game,3)
    assert.equal(game.duration,20)
})

test('survival reserves the last reinforcement and waits for its respawn before declaring an elimination',() => {
    const game = match('zombie-alarm',undefined,{infection_respawn_ms:150})
    const [zombie,survivor] = game.players
    zombie.hp = 1
    game.strike(survivor,zombie)
    assert.equal(game.reinforcements,0)
    run(game,.2)
    assert.equal(zombie.hp,0)
    assert.equal(game.result,null)
    run(game,.2)
    assert.ok(zombie.hp)
    zombie.hp = 1
    game.strike(survivor,zombie)
    game.step()
    assert.equal(game.winner,'defenders')
})

test('a custom route resets each delivery to its own authored pickup',() => {
    const map = layout('relay')
    const delivery = (pickup,position) => ({kind:'deliver',item:'Radio',label:'Install radio',position,pickup})
    map.zombieAlarm.objectives = [delivery([620,560],[920,560]),delivery([1220,560],[1520,560])]
    const g = createMatch({mode:'zombie-alarm-objective',map:'custom',layout:map,players:[actor(false),actor(true)]})
    const p = g.players[0]
    for (const x of [620,920,1220,1520]) {
        assert.equal(g.objective().x,x)
        standAt(p,x,560)
        assert.ok(g.useObjective(p))
    }
    assert.equal(g.winner,'defenders')
})

test('the standalone worker starts, accepts controls, pauses and restarts every mode',async () => {
    const self = {}
    let tick,state
    runInNewContext(await portableWorker(),{self,structuredClone,
        postMessage:s => {state=structuredClone(s)},setInterval:fn => {tick=fn;return 1},clearInterval:() => {tick=null}})
    const send = msg => self.onmessage({data:msg})
    const all = ['default','depot','relay','switchyard','infirmary']
    const scenarios = {competitive:all,hostage:['depot'],deathmatch:all,'zombie-alarm':all,
        'zombie-alarm-hardcore':all,'zombie-alarm-objective':['relay','switchyard','infirmary']}
    for (const [mode,maps] of Object.entries(scenarios)) {
        for (const map of maps) {
            send({kind:'start',mode,map,layout:layout(map),role:'defenders'})
            assert.ok(state.players.length>=3)
            assert.ok(state.players[0].hp,mode+'/'+map)
            send({kind:'input',input:{yaw:.7,pitch:.25,forward:1}})
            tick()
            assert.equal(state.players[0].yaw,.7)
            assert.equal(state.players[0].pitch,.25)
            send({kind:'pause'})
            assert.equal(tick,null)
        }
    }
})

test('native infection retains the sidearm with a primary, lets survivors share one magazine and drop their spare on Panic',() => {
    const g = match('zombie-alarm',[actor(true),actor(false),actor(false)])
    const [,giver,receiver] = g.players
    const cache = g.supplies.find(s => s.kind === 'smg')
    standAt(giver,cache.x,cache.z)
    assert.ok(g.take(giver,cache))
    assert.deepEqual(Object.keys(g.snapshot(1).players[1].inventory),['0','1','2'])
    g.action(giver,'equip:2')
    standAt(giver,3000,5100)
    standAt(receiver,3000,5250)
    g.action(giver,'use',{yaw:0})
    assert.equal(giver.reserve,0)
    assert.equal(receiver.reserve,24)
    g.action(giver,'panic')
    assert.deepEqual(Object.keys(g.snapshot(1).players[1].inventory),['0','2'])
    assert.ok(g.supplies.some(s => s.kind === 'smg' && s.ammo === 24 && s.reserve === 24))
})

test('the last survivor converts before a native infection round ends even when the original deadline has passed',() => {
    const g = match('zombie-alarm',undefined,{infection_respawn_ms:300,round_time_ms:100})
    const [zombie,human] = g.players
    human.hp = 1
    g.strike(zombie,human)
    run(g,.2)
    assert.equal(g.result,null)
    run(g,.2)
    assert.equal(g.winner,'attackers')
    assert.equal(human.zombie,true)
    assert.equal(human.hp,100)
})
