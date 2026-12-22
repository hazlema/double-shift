import test from 'node:test'
import assert from 'node:assert/strict'
import {Match, CLOCK, DT, WARMUP, direction, dist, terminal, routes, units} from '../src/game.js'
import {Training} from '../src/training.js'
import {objective, guidance, station} from '../src/objective.js'
import {machineSamples} from '../src/sound.js'
import {drive} from './helpers.js'

function tick(g,input={},n=1){
  for(let i=0;i<n;i++){
    g.step(input)
    g.events.length=0
  }
}
function cue(g,look={yaw:g.player.unit.yaw,pitch:0}) {
  return guidance(g,objective(g),g.aim(look.yaw,look.pitch)?.target,
    g.aim(look.yaw,look.pitch,false,g.player.unit.range)?.target)
}
// Follow the arrows until the condition holds.
function follow(g,done,seconds=40) {
  for(let i=0;i<seconds/DT && !done();i++) tick(g,drive(g.player.unit,objective(g).target))
  assert.ok(done(),'never got there')
}

test('guided run uses the field controls, both wallets and a real clock hit to finish',()=>{
  const g=new Training(1)
  const [d,n]=g.teams
  tick(g,{yaw:g.player.unit.yaw},1000/DT)
  assert.equal(g.waveId,0)
  assert.equal(n.clock.hp,CLOCK)
  g.hit(n.clock,g.player.unit,5000)
  assert.equal(n.clock.hp,CLOCK)
  // 1. The truck starts in sight and just out of range.
  const truck=n.truck,look={yaw:direction(g.player.unit,truck),pitch:-.024}
  assert.equal(objective(g).target,truck)
  assert.match(cue(g,look),/closer/)
  tick(g,{...look,fire:true},20)
  assert.equal(truck.hp,units.harvester.hp)
  for(let i=0;i<600 && !/Hold left/.test(cue(g,look));i++) tick(g,{...look,forward:1})
  assert.match(cue(g,look),/Hold left/)
  tick(g,{...look,fire:true},245)
  assert.equal(truck.hp,0)
  assert.equal(g.stats.denied,routes.engine.budget)
  assert.equal(g.stats.wrecks,1)
  assert.equal(g.player.pay,90)
  assert.equal(g.lesson,'salvage')
  tick(g,{},2/DT)
  // 2. Walk to the relay and hold it.
  assert.equal(g.lesson,'relay')
  assert.equal(g.enterTerminal(),false)
  follow(g,()=>dist(g.player.unit,g.relays[0])<6)
  assert.match(cue(g),/Hold the ring/)
  tick(g,{},6/DT)
  assert.equal(g.relays[0].owner,0)
  assert.equal(g.player.pay,100)
  // 3 and 4. Shop at the relay.
  assert.equal(g.lesson,'shop')
  follow(g,()=>/Press E/.test(cue(g)))
  assert.ok(g.enterTerminal())
  assert.equal(g.lessonStep,3)
  assert.equal(g.deploy('breaker'),false)
  assert.ok(g.reinforce())
  assert.equal(g.lessonStep,4)
  assert.equal(d.budget,50)
  assert.equal(g.deploy('runner'),false)
  assert.ok(g.deploy('breaker'))
  assert.equal(g.player.pay,40)
  // 5. The squad waits for the trainee.
  assert.equal(g.entities.filter(a=>a.wave).length,8)
  assert.equal(objective(g).target,n.clock)
  tick(g,{},20/DT)
  assert.equal(g.winner,null)
  tick(g,{forward:1,pitch:.034},5/DT)
  assert.match(cue(g,{yaw:0,pitch:.034}),/Hold left/)
  tick(g,{fire:true,pitch:.034},3/DT)
  assert.equal(g.winner,0)
  assert.equal(n.clock.hp,0)
  assert.equal(g.stats.damage,320)
})
test('falling in training puts you back on your feet',()=>{
  const g=new Training(1),a=g.player.unit
  Object.assign(a,{x:12,y:0,z:20,grounded:true})
  tick(g,{},4/DT)
  assert.equal(g.player.unit,a)
  assert.ok(a.hp===a.max && a.y===-6)
})
test('following the opening guidance works in live Easy matches even with a delayed start',()=>{
  let wrecked=0,taken=0
  for(let seed=1;seed<=8;seed++){
    const g=new Match(0,seed)
    g.deploy('runner')
    tick(g,{},3/DT)
    assert.equal(objective(g).target,g.teams[1].truck)
    while(g.time<75 && !(g.stats.wrecks && g.held(0))) {
      const a=g.player.unit
      if(!a) {g.deploy('runner');tick(g);continue}
      const {target}=objective(g)
      const near=target.max && dist(a,target)<a.range && g.sight(a,target)
      const input=drive(a,target,near?target:null)
      if(near) Object.assign(input,{forward:0,right:0,fire:true})
      if(target.name && dist(a,target)<4) Object.assign(input,{forward:0,right:0})
      tick(g,input)
    }
    wrecked+=g.stats.wrecks
    taken+=g.held(0)>0
  }
  assert.ok(wrecked>=5,wrecked+' trucks')
  assert.ok(taken>=6,taken+' matches with a relay')
})
test('guidance points at the closest place to shop once a Breaker is affordable',()=>{
  const g=new Match(1,3)
  g.deploy('runner')
  tick(g)
  g.teams[1].truck.phase=null
  g.player.pay=60
  assert.equal(objective(g).target,terminal)
  const a=g.player.unit
  Object.assign(a,{x:-6,y:0,z:0})
  assert.notEqual(objective(g).shop,true)
  g.relays[1].owner=0
  assert.equal(objective(g).target,g.relays[1])
  assert.equal(station(g),null)
  a.x=-3
  assert.equal(station(g),'relay')
  assert.match(cue(g),/Press E/)
  g.relays[1].owner=1
  assert.equal(station(g),null)
})
test('objectives stay on one relay until it is taken',()=>{
  const g=new Match(1,3)
  g.deploy('runner')
  tick(g)
  g.teams[1].truck.phase=null
  Object.assign(g.player.unit,{x:-14,y:0,z:6})
  const first=objective(g).target
  assert.equal(first,g.relays[1])
  Object.assign(g.player.unit,{x:-14,y:8,z:47})
  assert.equal(objective(g).target,first)
  first.owner=0
  assert.equal(objective(g).target,g.relays[2])
  // The clock is only worth a visit once its shield is down.
  g.relays[2].owner=0
  assert.equal(objective(g).target,g.relays[0])
  assert.match(objective(g).detail,/Shields hold for \d+ s more/)
  g.time=WARMUP
  assert.equal(objective(g).target,g.teams[1].clock)
  g.relays[0].owner=g.relays[1].owner=1
  g.relays[2].owner=null
  assert.ok(objective(g).relay)
})
test('Breakers are sent to the relays while the shield is up, and never into the tower',()=>{
  const g=new Match(1,3),n=g.teams[1]
  g.player.pay=60
  g.deploy('breaker')
  tick(g)
  assert.ok(objective(g).relay)
  // All three held before the shields may drop: nothing left but to wait.
  g.relays.forEach(r=>{r.owner=0;r.control=1})
  assert.equal(objective(g).target,n.clock)
  assert.match(objective(g).detail,/drops in \d+ s/)
  Object.assign(g.player.unit,{x:80,y:0,z:0})
  assert.match(cue(g),/Stay out of the tower/)
  g.time=WARMUP
  assert.match(objective(g).detail,/shield is down/)
  assert.doesNotMatch(cue(g),/Stay out/)
})
test('a truck wreck at the depot cannot deny a haul that was already paid',()=>{
  const g=new Match(1,1)
  g.deploy('runner')
  const t=g.teams[1]
  while(!t.scrap) g.truckStep(t)
  g.hit(t.truck,g.player.unit,500)
  assert.equal(g.stats.denied,0)
  assert.equal(t.scrap,routes.engine.budget)
  assert.equal(g.player.pay,90)
})
test('machine sounds are finite, normalized and free of clicks at buffer boundaries',()=>{
  for(const rate of [44100,48000]){
    const bank=machineSamples(rate)
    for(const name of ['motor','step','relay','runner','sweeper','breaker','contact','wreck','jump','land','strike','drop','raise']){
      const data=bank[name]
      let peak=0,power=0
      for(const x of data){
        peak=Math.max(peak,Math.abs(x))
        power+=x*x
      }
      assert.equal(peak,1)
      assert.ok(Math.sqrt(power/data.length)>.035)
      assert.equal(Math.abs(data[0])+Math.abs(data.at(-1)),0)
    }
  }
})
