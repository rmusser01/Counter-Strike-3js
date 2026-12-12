import assert from 'node:assert/strict'
import {test} from 'node:test'
import {createHash} from 'node:crypto'
import {readRecording,replayMatch} from '../../cli/replay.mjs'
import {YardNavigation} from '../../web/simulation/YardNavigation.mjs'

const DT = 1/30
const actor = (x,z,y=0) => ({x,y,z,hp:100})
function advance(nav,player,input={},dx=0,dz=0,players=[player],seconds=DT) {
    nav.movement.update(player,input,seconds,players)
    nav.move(player,dx,dz)
}

test('jumping reaches a crate, low roofs limit jumps, and crouched players must clear the roof before standing', () => {
    const nav = new YardNavigation({size:1600,boxes:[[350,0,100,180,145,300,'crate'],[80,145,600,700,12,220,'concrete']]})
    const p = actor(270,210)
    for (let i=0;i<30;i++) advance(nav,p,{},4)
    assert.ok(p.x < 350 && !p.air)
    for (let i=0;i<34;i++) advance(nav,p,{jump:i===0},5)
    assert.equal(p.y,145)
    assert.equal(p.air,0)
    while (p.x<620) advance(nav,p,{},9)
    for(let i=0;i<25;i++) advance(nav,p)
    assert.equal(p.y+p.air,0)
    Object.assign(p,{x:290,z:545})
    for(let i=0;i<15;i++) advance(nav,p,{},0,5)
    assert.ok(p.z<600)
    for(let i=0;i<35;i++) advance(nav,p,{crouch:true},0,5)
    assert.ok(p.z>650)
    for(let i=0;i<15;i++) advance(nav,p,{jump:i===0})
    assert.ok(p.crouch && p.headHeight<145 && p.air<5)
    for(let i=0;i<55;i++) advance(nav,p,{},0,5)
    assert.equal(p.headHeight,190)
    assert.ok(!p.crouch)
})

test('living bodies block movement and support another player until the supporter moves away', () => {
    const nav = new YardNavigation({size:1200,boxes:[]})
    const p = actor(300,260), supporter = actor(300,350)
    const bodies = [p,supporter]
    for(let i=0;i<30;i++) advance(nav,p,{},0,5,bodies)
    assert.ok(supporter.z-p.z>=52)
    Object.assign(p,{x:300,z:350,y:250})
    for(let i=0;i<10;i++) advance(nav,p,{},0,0,bodies)
    assert.equal(p.y,191)
    assert.equal(p.air,0)
    supporter.x+=200
    for(let i=0;i<10;i++) advance(nav,p,{},0,0,bodies)
    assert.equal(p.y+p.air,0)
    supporter.hp=0
    for(let i=0;i<30;i++) advance(nav,p,{},8,0,bodies)
    assert.ok(p.x>supporter.x)
})

for (const name of ['002','005']) {
    test('recorded movement '+name+' stays inside its authored walls and obstacles on every tick', async () => {
        const recording = await readRecording(new URL('../simulation/data/requests/'+name+'.bin',import.meta.url))
        const path = []
        replayMatch(recording,({tick,game}) => {
            const {x,y,z,air} = game.players[0]
            const feet = y+air
            path.push([x,feet,z])
            assert.ok(z <= (name==='002' ? 2435 : 2515), 'wall crossed at tick '+tick)
            if (name==='002' && feet<140) assert.ok(x+44<1200 || x-44>1280 || z+44<2400, 'crate penetration at tick '+tick)
        })
        if (name==='002') {
            assert.deepEqual(path.at(-1),[1099,0,2435])
            // Digest of all 351 positions independently collected from the original simulation.
            assert.equal(createHash('sha256').update(JSON.stringify(path)).digest('hex'),
                '33575a23655af1569dc65cdedb6e7d7a5e52189e5a365463f1232b95f6afec5b')
        } else {
            assert.deepEqual(path.at(-1),[3109,0,2515])
            assert.equal(Math.max(...path.map(p=>p[2])),2515)
            assert.equal(Math.max(...path.map(p=>p[1])),140)
            assert.equal(createHash('sha256').update(JSON.stringify(path)).digest('hex'),
                '068655cf3bcf480ffd4d0e6881fb9177d9f6893e2d1b15be77326759dd70b68c')
        }
    })
}
