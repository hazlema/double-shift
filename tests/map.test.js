import test from 'node:test'
import assert from 'node:assert/strict'
import * as map from '../src/map.js'
import { nodes, links, locate, travel, trace, field } from '../src/nav.js'
import { Match, DT, terminal, door, dist, units } from '../src/game.js'
import { drive } from './helpers.js'

const at=(x,z,y=0,extra={})=>({x,y,z,radius:.64,height:2.45,...extra})

test('the map is the same for both shifts',()=>{
  const key=s=>[s.x0,s.x1,s.z0,s.z1,s.y0,s.y1,s.low,s.high].map(n=>n===undefined?'':(n+0).toFixed(3)).join()
  const all=new Set(map.solids.map(key))
  for(const s of map.solids) {
    const twin={...s,x0:-s.x1,x1:-s.x0,low:s.high,high:s.low}
    assert.ok(all.has(key(twin)),'no mirror for '+key(s))
  }
  for(const p of map.pickups) assert.ok(map.pickups.some(q=>q.kind===p.kind&&q.x===-p.x+0&&q.z===p.z&&q.y===p.y||p.x===0))
})
test('floors stack: the lane, the pit beside it, the catwalk and the drop between',()=>{
  assert.equal(map.floor(-50,0),0)
  assert.equal(map.floor(-50,-20),-6)
  assert.equal(map.floor(-50,48),8)
  assert.equal(map.floor(-50,48,1),0)
  assert.equal(map.floor(12,20),-Infinity)
  // Half way up the High Line ramp.
  assert.ok(Math.abs(map.floor(-51,38)-4)<.01)
})
test('walls push a unit out, low kerbs do not, and rays stop at both',()=>{
  const a=at(-74.4,20)
  assert.ok(map.collide(a))
  assert.ok(map.floor(a.x,a.z,0)===0 && Math.abs(a.x+74)>=.63)
  assert.equal(map.collide(at(-90,0)),false)
  assert.ok(Math.abs(map.ray(-90,2,20,1,0,0,100)-map.ray(90,2,20,-1,0,0,100))<1e-9)
  assert.equal(map.sees({x:-90,y:2,z:20},{x:-60,y:2,z:20}),false)
  assert.equal(map.sees({x:-90,y:2,z:0},{x:60,y:2,z:0}),true)
  // A ramp blocks sight below its slope and clears it above.
  assert.equal(map.sees({x:-70,y:1,z:38},{x:-41,y:1,z:38}),false)
  assert.equal(map.sees({x:-70,y:9.5,z:38},{x:-41,y:9.5,z:38}),true)
})
test('both crews can walk to everything that matters, and back',()=>{
  assert.ok(nodes.length>4000)
  const home=[{x:-90,y:0,z:0},{x:90,y:0,z:0}]
  const goals=[...map.relays,...map.pickups,terminal,door,...map.pads,{x:97,y:0,z:0},{x:-97,y:0,z:0}]
  for(const from of home) for(const to of goals) {
    assert.ok(Number.isFinite(travel(from,to)),`no way to ${to.name||to.kind||'a pad'} at ${to.x},${to.z}`)
    assert.ok(Number.isFinite(travel(to,from)),`no way back from ${to.x},${to.z}`)
  }
  const there=field(locate(90,0,0).id)
  assert.equal(nodes.filter(n=>!Number.isFinite(there[n.id])).length,0)
  assert.ok(links.every(l=>l.length))
})
test('floor arrows start beside the walker and end at the goal',()=>{
  const from={x:-90,y:0,z:0},points=trace(from,map.relays[2],400)
  assert.ok(dist(from,points[0])<5)
  for(let i=1;i<points.length;i++) assert.ok(dist(points[i-1],points[i])<9)
  assert.ok(points.at(-1).pad || dist(points.at(-1),map.relays[2])<5)
})
test('every jump pad lands where it says, on its own arc',()=>{
  for(const pad of map.pads) {
    const g=new Match(1,1)
    g.deploy('breaker');g.deploy('runner')
    const a=g.player.unit
    Object.assign(a,{x:pad.x,y:pad.y,z:pad.z,grounded:true})
    g.entities=[a];g.teams.forEach(t=>{t.active=[]})
    let time=0
    do {g.advance(a,()=>{});time+=DT} while(!a.grounded && time<6)
    assert.ok(time>.4 && dist(a,pad.to)<1.6 && Math.abs(a.y-pad.to.y)<.1,`pad ${pad.x},${pad.z} landed ${a.x.toFixed(1)},${a.y.toFixed(1)},${a.z.toFixed(1)}`)
  }
})
test('a person following the arrows reaches each relay on foot in every machine',()=>{
  for(const kind of ['runner','sweeper','breaker']) for(const relay of map.relays) {
    const g=new Match(0,3)
    g.player.pay=60
    g.deploy(kind)
    const a=g.player.unit
    g.entities=[a]
    let time=0
    while(time<60 && !(dist(a,relay)<relay.radius && Math.abs(a.y-relay.y)<1)) {
      g.advance(a,()=>g.human(a,drive(a,relay)))
      g.time=time+=DT
    }
    assert.ok(time<120/units[kind].speed+12,`${kind} to ${relay.name} took ${time.toFixed(1)} s at ${a.x.toFixed(1)},${a.y.toFixed(1)},${a.z.toFixed(1)}`)
  }
})
