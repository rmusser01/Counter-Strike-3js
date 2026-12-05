import assert from 'node:assert/strict'
import {test} from 'node:test'
import {readRecording,replayMatch} from '../../cli/replay.mjs'
import {fireHitscan,rememberPoses} from '../../web/simulation/Hitscan.mjs'
import {equipment} from '../../web/simulation/Equipment.mjs'

test('recorded ten-opponent rifle round reproduces headshots, economy, ammo and scoreboard', async () => {
    const recording = await readRecording(new URL('../simulation/data/requests/003.bin',import.meta.url))
    const {game,round,scores,kills} = replayMatch(recording, ({tick,game}) => {
        if (tick === 200) assert.deepEqual([game.players[0].gunId,game.players[0].ammo,game.players[0].reserve],[5,20,90])
    })
    assert.deepEqual(scores,{attackers:1,defenders:0})
    assert.equal(round,2)
    assert.equal(kills.length,10)
    assert.ok(kills.every(e => e.head))
    const [p,defender] = game.players
    assert.deepEqual([p.kills,p.deaths,p.damage,p.money,p.gunId,p.ammo,p.reserve],[10,0,1000,6250,5,30,90])
    assert.deepEqual([defender.kills,defender.deaths,defender.damage],[0,1,0])
})

test('recorded standing and crouched pistol shots win consecutive rounds', async () => {
    const {kills,round,scores} = replayMatch(await readRecording(new URL('../simulation/data/requests/004.bin',import.meta.url)))
    assert.equal(round,3)
    assert.deepEqual(scores,{attackers:2,defenders:0})
    assert.deepEqual(kills.map(e => e.head), [true,true])
})

function scenario() {
    const p = {id:0,x:300,y:0,z:40,yaw:0,pitch:0,gunId:5,hp:100,isAttacker:true,headHeight:190,deaths:0}
    const q = {...p,id:1,z:500,isAttacker:false}
    const hits = []
    const game = {settings:{backtrack_history_tick_count:2},players:[p,q],nav:{solids:[]},time:1,random:()=>.5,
        damage:(_p,q,damage,gun,head)=>hits.push({id:q.id,damage,head}),event(){}}
    return {game,p,q,hits,shoot:() => fireHitscan(game,p,equipment.get(5),false)}
}

test('historical target pose is hittable without moving a live player or reviving an old life', () => {
    const {game,p,q,hits,shoot} = scenario()
    rememberPoses(game)
    q.x+=300
    shoot()
    assert.deepEqual(hits,[{id:1,damage:143,head:true}])
    assert.equal(q.x,600)
    q.deaths++
    p.lastShotGun = null
    shoot()
    assert.equal(hits.length,1)
})

test('solid cover, overhead shots and grazing a cover edge use the actual 3-D ray', () => {
    const {game,p,hits,shoot} = scenario()
    const cover = [200,0,200,200,250,18]
    game.nav.solids.push(cover)
    shoot()
    assert.deepEqual(hits,[])
    p.lastShotGun = null
    cover[4] = 120
    shoot()
    assert.equal(hits[0].damage,143)
    p.lastShotGun = null
    cover[4] = 182
    shoot()
    assert.ok(hits[1].head && hits[1].damage < hits[0].damage)
})
