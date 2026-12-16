import test from 'node:test'
import assert from 'node:assert/strict'
import {Match, CLOCK, DT, direction, dist, terminal, routes, units} from '../src/game.js'
import {Training} from '../src/training.js'
import {objective, guidance} from '../src/objective.js'
import {machineSamples} from '../src/sound.js'

function tick(g,input={},n=1){
  for(let i=0;i<n;i++){
    g.step(input)
    g.events.length=0
  }
}
function cue(g,look) {
  return guidance(g,objective(g),g.aim(look.yaw,look.pitch).target,
    g.aim(look.yaw,look.pitch,false,g.player.unit.range).target)
}
function intercept(g) {
  const p=g.player.unit,truck=g.teams[1].truck
  const look={yaw:direction(p,truck),pitch:-.024}
  assert.equal(objective(g).target,truck)
  assert.match(cue(g,look),/closer/)
  tick(g,{...look,fire:true},20)
  assert.equal(truck.hp,units.harvester.hp)
  tick(g,{...look,forward:1},96)
  assert.match(cue(g,look),/Hold left/)
  tick(g,{...look,fire:true},245)
  assert.equal(truck.hp,0)
  assert.equal(g.stats.denied,routes.engine.budget)
  assert.equal(g.stats.wrecks,1)
  assert.equal(g.player.pay,90)
  assert.equal(g.winner,null)
}
function backToBase(g) {
  const p=g.player.unit
  assert.equal(objective(g).target,terminal)
  for(let j=0;j<4/DT && dist(p,terminal)>3;j++)
    tick(g,{yaw:direction(p,terminal),forward:1})
  assert.ok(p.hp>0 && dist(p,terminal)<3.45)
  assert.match(cue(g,{yaw:p.yaw,pitch:0}),/Press E/)
}

test('guided run uses the field controls, both wallets and a real clock hit to finish',()=>{
  const g=new Training(1)
  const [d,n]=g.teams
  tick(g,{},1000/DT)
  assert.equal(g.waveId,0)
  assert.equal(n.clock.hp,CLOCK)
  g.hit(n.clock,g.player.unit,5000)
  assert.equal(n.clock.hp,CLOCK)
  intercept(g)
  assert.equal(g.lesson,'salvage')
  tick(g,{},2/DT)
  assert.equal(g.enterTerminal(),false)
  backToBase(g)
  assert.ok(g.enterTerminal())
  assert.equal(g.deploy('breaker'),false)
  assert.ok(g.reinforce())
  assert.equal(d.budget,50)
  assert.equal(g.player.pay,90)
  assert.equal(g.deploy('runner'),false)
  assert.ok(g.deploy('breaker'))
  assert.equal(g.player.pay,30)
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

test('following the opening guidance works in live Easy matches even with a delayed start',()=>{
  for(let seed=1;seed<=12;seed++){
    const g=new Match(0,seed)
    g.deploy('runner')
    tick(g,{},3/DT)
    intercept(g)
    backToBase(g)
    g.shelter()
    assert.ok(g.deploy('breaker'))
    assert.equal(objective(g).target,g.teams[1].clock)
    assert.equal(g.teams[1].clock.hp,CLOCK)
  }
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
    for(const name of ['motor','step','relay','runner','sweeper','breaker','contact','wreck']){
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

test('the Breaker is prompted to hold at base until the next squad arrives',()=>{
  const g=new Match(0,2)
  g.player.pay=60
  g.deploy('breaker')
  tick(g)
  assert.equal(objective(g).hold,undefined)
  g.entities=g.entities.filter(u=>!u.wave || u.team===1)
  g.waveIn=6
  g.reinforce()
  assert.match(objective(g).detail,/Eight allies leave in 6 s/)
  g.waveIn=DT
  tick(g)
  assert.equal(objective(g).hold,undefined)
  assert.equal(objective(g).target,g.teams[1].clock)
})
