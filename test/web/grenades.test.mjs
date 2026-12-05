import assert from 'node:assert/strict'
import test from 'node:test'
import {createMatch} from '../../web/simulation/Match.mjs'
import {smokeBetween,updateGrenades} from '../../web/simulation/Grenades.mjs'
import {grenadeEvents} from '../../web/grenade-protocol.mjs'
import {EventList,SoundType} from '../../www/assets/js/Enums.js'

const dt=1/30
function arena(boxes=[]) {
    const floor=[0,0,2500,2500]
    const layout={size:2500,boxes,spawns:{attackers:[[900,900]],defenders:[[2100,2100]]},
        spawnRotations:{attackers:0,defenders:180},buyZones:{attackers:floor,defenders:floor},sites:[{name:'A',area:floor}]}
    const players=[{name:'A',isAttacker:true,bot:false},{name:'D',isAttacker:false,bot:false}]
    return createMatch({mode:'competitive',map:'test',layout,players,duration:120,settings:{start_money:16000}})
}
function advance(game,seconds,step=()=>{}) {
    for(let i=0;i<Math.ceil(seconds/dt);i++) {
        game.time+=dt
        updateGrenades(game,dt)
        step()
    }
}
function toss(game,buy,angle=-Math.PI/2,secondary=true) {
    const p=game.players[0]
    assert.equal(game.buy(p,buy),true)
    p.pitch=angle
    p.ready=0
    game.shoot(p,secondary)
    return game.effects.at(-1)
}
test('grenade limits count individual flashes, the round purchase allowance, and the next round',()=>{
    const g=arena(),p=g.players[0]
    assert.ok(g.buy(p,2))
    assert.ok(g.buy(p,2))
    assert.equal(g.buy(p,2),false)
    assert.ok(g.buy(p,3))
    assert.ok(g.buy(p,5))
    assert.equal(g.buy(p,6),false)
    g.equip(p,7)
    g.shoot(p)
    assert.equal(p.inventory[7].quantity,1)
    assert.equal(g.buy(p,2),false)
    g.drop(p,7)
    assert.equal(g.drops.length,1)
    assert.ok(!p.inventory[7])
    const next=createMatch({mode:'competitive',map:'test',layout:g.layout,players:g.players,previous:g,round:2,settings:{start_money:16000}})
    assert.ok(next.buy(next.players[0],2))
})
test('primary, secondary, running, jumping, wall ricochet and airborne detonation use the match clock',()=>{
    const g=arena([[300,0,1100,1100,650,40,'wall']]),p=g.players[0]
    const fast=toss(g,2,.75,false)
    const slow=toss(g,5,.75,true)
    assert.ok(fast.velocity[2]>slow.velocity[2])
    Object.assign(p,{moving:true,air:65})
    const running=toss(g,6,.75,false)
    assert.ok(running.velocity[2]>fast.velocity[2] && running.y>fast.y)
    let bounced=false
    advance(g,1.23,()=>{bounced ||= fast.bounces>0 && fast.velocity[2]<0})
    assert.ok(bounced)
    assert.ok(fast.burst)
    assert.ok(fast.z<1100)
    const upward=arena()
    const high=toss(upward,5,Math.PI/2,false)
    advance(upward,1.23)
    assert.ok(high.burst && high.y>190)
})
test('five blast samples account for range, partial cover, full cover, armor and the thrower',()=>{
    function blast(wallHeight=0,armor=0,gap=105) {
        const g=arena(wallHeight ? [[850,0,960,100,wallHeight,10,'wall']] : [])
        const [p,target]=g.players
        Object.assign(target,{x:p.x,z:p.z+gap,armor})
        const e=toss(g,5)
        Object.assign(e,{x:p.x,y:16,z:p.z,velocity:[0,0,0],spawned:-1.2})
        advance(g,dt)
        assert.ok(p.hp<100)
        return 100-target.hp
    }
    const open=blast(), low=blast(50)
    assert.ok(open>low && low>0)
    assert.equal(blast(220),0)
    assert.ok(blast(0,100)<open)
    assert.ok(blast(0,0,330)<open)
    assert.equal(blast(0,0,410),0)
})
test('smoke expands under a ceiling and around corners, blinds bots, extinguishes fire, then fades once',()=>{
    const g=arena([[1000,0,650,30,250,430,'wall'],[710,220,710,280,20,300,'roof']])
    const [p,target]=g.players
    Object.assign(target,{x:890,z:935})
    const fire=toss(g,4)
    const smoke=toss(g,3)
    const history=new Map(),events=[]
    function record(){grenadeEvents(history,g.effects,events)}
    advance(g,2.5,record)
    assert.ok(fire.burst && smoke.burst)
    assert.ok(smoke.columns.length>15)
    const covered=smoke.columns.find(c=>c.x>710 && c.x<990 && c.z>710 && c.z<1010)
    assert.ok(covered.height<=220)
    assert.ok(smoke.columns.some(c=>c.x>1030),'smoke reaches around the end of the dividing wall')
    assert.ok(smokeBetween(g,[p.x,100,p.z-50],[p.x,100,p.z+50]))
    assert.ok(!smokeBetween(g,[p.x,450,p.z-50],[p.x,450,p.z+50]))
    assert.equal(fire.columns.length,0)
    const hp=target.hp
    advance(g,19,record)
    assert.equal(target.hp,hp)
    assert.equal(g.effects.length,0)
    assert.equal(events.filter(e=>e.code===EventList.GrillEvent).length,1)
    assert.equal(events.filter(e=>e.code===EventList.SmokeEvent).length,1)
    const sounds=events.filter(e=>e.code===EventList.SoundEvent).map(e=>e.data.type)
    assert.equal(sounds.filter(s=>s===SoundType.FLAME_SPAWN).length,sounds.filter(s=>s===SoundType.FLAME_EXTINGUISH).length)
    assert.equal(sounds.filter(s=>s===SoundType.SMOKE_FADE).length,1)
    assert.equal(history.size,0)
})
test('flash affects only players with the impact in view and a clear sight line',()=>{
    for (const [facing,wall,expected] of [[Math.PI,false,true],[0,false,false],[Math.PI,true,false]]) {
        const g=arena(wall ? [[855,0,965,90,250,15,'wall']] : [])
        Object.assign(g.players[1],{x:900,z:1050,yaw:facing,pitch:0})
        const flash=toss(g,2)
        Object.assign(flash,{x:900,y:135,z:900,velocity:[0,0,0],spawned:-1.2})
        advance(g,dt)
        assert.equal(flash.flashed.includes(1),expected)
        assert.equal(g.players[1].blindUntil>g.time,expected)
    }
})
