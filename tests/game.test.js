import test from 'node:test'
import assert from 'node:assert/strict'
import { Match, DT, CLOCK, WAVE, SHIFT, dist, direction, eye, nearest, routes, summary, units } from '../src/game.js'
import { play } from './balance.js'

function fresh(){
  const g=new Match(1,1)
  g.deploy('runner')
  return g
}
function frames(g,n,input={}){
  for(let i=0;i<n;i++){g.step(input);g.events.length=0}
}

test('pre-deployment is free, purchases cannot double-spend either wallet',()=>{
  const g=new Match()
  frames(g,900)
  assert.equal(g.time,0)
  assert.equal(g.deploy('breaker'),false)
  assert.ok(g.reinforce())
  assert.equal(g.build(0),false)
  assert.ok(g.deploy('sweeper'))
  assert.equal(g.player.pay,10)
  assert.equal(g.upgrade('plating'),false)
  assert.equal(g.teams[0].budget,50)
  g.step()
  assert.equal(g.teams[0].active.filter(a=>a.wave).length,8)
  assert.equal(g.teams[1].active.filter(a=>a.wave).length,4)
  g.teams[0].budget=300
  assert.ok(g.reinforce())
  assert.equal(g.reinforce(),false)
  assert.equal(g.teams[0].budget,200)
  g.waveIn=.01
  g.step()
  assert.equal(g.waveIn,WAVE)
  assert.equal(g.entities.filter(a=>a.wave===2 && !a.team).length,8)
})
test('upgrades persist and a live switch preserves health percentage with no refund',()=>{
  const g=fresh(),p=g.player
  p.pay=250
  p.unit.hp=40
  g.shelter()
  assert.ok(g.upgrade('plating'))
  assert.ok(g.upgrade('drive'))
  assert.equal(g.upgrade('drive'),false)
  assert.ok(g.deploy('breaker'))
  assert.equal(p.unit.hp,150)
  assert.equal(p.unit.max,375)
  assert.ok(p.unit.speed>units.breaker.speed)
  assert.ok(g.deploy('sweeper'))
  assert.equal(p.pay,50)
  assert.equal(p.unit.hp/p.unit.max,.4)
  g.shelter()
  assert.ok(g.deploy('sweeper'))
  assert.equal(p.pay,50)
  g.hit(p.unit,g.teams[1].truck,999)
  assert.equal(p.wait,5)
  assert.equal(g.deploy('runner'),false)
  frames(g,301)
  assert.equal(p.unit,null)
  assert.ok(g.deploy('runner'))
  assert.equal(p.unit.hp,125)
})
test('delivery pays both wallets once and credits the route actually dispatched',()=>{
  const g=fresh(),t=g.teams[0]
  g.order('engine')
  for(let i=0;i<150;i++)g.truckStep(t)
  g.order('safe')
  assert.equal(t.truck.route,'engine')
  for(let i=0;i<60/DT;i++)g.truckStep(t)
  assert.equal(g.stats.hauls,1)
  assert.equal(t.budget,150+routes.engine.budget)
  assert.deepEqual(t.seats.map(s=>s.pay),[75,75,75])
  assert.equal(t.next,'safe')
  assert.equal(t.scrap,routes.engine.budget)
})
test('harvester wreck cancels the load and order, then respawns empty after 15 seconds',()=>{
  const g=fresh(),[d,n]=g.teams
  g.order('engine')
  for(let i=0;i<25/DT;i++)g.truckStep(d)
  assert.ok(d.truck.load>0)
  g.hit(d.truck,n.clock,999)
  assert.equal(d.next,'safe')
  assert.equal(d.override,false)
  assert.equal(d.scrap,0)
  for(let i=0;i<14/DT;i++)g.truckStep(d)
  assert.equal(d.truck,null)
  for(let i=0;i<62;i++)g.truckStep(d)
  assert.equal(d.truck.load,0)
  assert.equal(d.truck.hp,units.harvester.hp)
})
test('kill credit follows the killer, including rebuilt turrets and minions',()=>{
  const g=fresh(),[d,n]=g.teams
  g.hit(n.truck,g.player.unit,500)
  assert.deepEqual(d.seats.map(s=>s.pay),[90,60,60])
  assert.equal(g.stats.wrecks,1)
  const wave=g.add(n,'minion',0,0)
  g.hit(wave,g.player.unit,50)
  assert.deepEqual(d.seats.map(s=>s.pay),[95,60,60])
  g.build(1)
  const turret=d.pads[1].unit
  g.hit(g.add(n,'minion',0,0),turret,50)
  assert.equal(d.budget,5)
  assert.equal(g.stats.turretKills,1)
  const hostile=g.add(n,'minion',0,0)
  g.hit(turret,hostile,999)
  assert.equal(d.pads[1].unit,null)
  assert.equal(n.budget,150)
  d.budget=150
  assert.equal(g.build(1),true)
  assert.equal(d.budget,0)
})
test('a marked wave stays escorted until the last member falls or the order is cancelled',()=>{
  const g=fresh(),[d,n]=g.teams
  g.step()
  const squad=d.active.filter(a=>a.wave)
  g.escort(squad[0])
  assert.equal(d.escort.seat.name,'Rivet')
  g.hit(squad[0],n.clock,50)
  assert.ok(squad.includes(d.escort.target))
  g.escort(squad[2])
  assert.equal(d.escort,null)
  g.escort(d.truck)
  const bot=d.escort.seat.unit
  g.assign(d)
  assert.equal(bot.job,'escort')
  n.seats[0].unit.x=-29
  g.hit(d.clock,n.seats[0].unit,5)
  g.assign(d)
  assert.ok(d.seats.slice(1).every(s=>s.unit.job==='defend'))
  n.seats[0].unit.x=20
  g.assign(d)
  assert.equal(bot.job,'escort')
})
test('the human commander owns spending and haul routing while visiting',()=>{
  const g=fresh(),t=g.teams[0]
  g.commanding=true
  g.order('engine')
  g.shelter()
  t.budget=350
  g.step()
  assert.equal(t.budget,350)
  assert.equal(t.active.includes(g.player.unit),false)
  g.commanding=false
  frames(g,10)
  assert.equal(t.next,'engine')
  assert.equal(t.reinforced,true)
  assert.equal(t.budget,250)
})
test('Easy skips hunting and upgrades, Hard guards its Engine run, Day stays Normal',()=>{
  for(const level of [0,1,2]){
    const g=new Match(level,1)
    g.deploy('runner')
    g.step()
    const [d,n]=g.teams
    assert.equal(d.level,1)
    assert.equal(n.seats[0].plating,level!==0)
    d.truck.phase=n.truck.phase='out'
    d.truck.route=n.truck.route='engine'
    g.command(n)
    g.assign(n)
    assert.equal(!!n.escort,level===2)
    assert.equal(n.seats.filter(s=>s.unit.job==='hunt').length,level===0?0:1)
  }
})
test('Runner sights stop at cover and honor vertical aim, reach, and friendly filtering',()=>{
  const g=fresh(),a=g.player.unit
  a.x=-8
  a.z=-10
  const b=g.add(g.teams[1],'runner',7,-10)
  assert.equal(g.aim(0,0).target,null)
  a.z=b.z=0
  assert.equal(g.aim(0,0).target,b)
  assert.equal(g.aim(0,0,false,8).target,null)
  assert.equal(g.aim(0,1.15).target,null)
  const friendly=g.add(g.teams[0],'minion',-3,0,{wave:1})
  assert.equal(g.aim(0,-.17,true).target,friendly)
})
test('Sweeper splash has flight time, clears a group, spares allies, and halves structure damage',()=>{
  const g=new Match()
  g.deploy('sweeper')
  const [d,n]=g.teams
  const group=[g.add(n,'minion',0,-2),g.add(n,'minion',1,0)]
  const turret=g.add(n,'turret',2,2)
  const ally=g.add(d,'minion',0,0)
  d.active=[ally];n.active=[...group,turret]
  g.shoot(g.player.unit,group[0],0,1,0)
  g.projectiles()
  assert.equal(group[0].hp,40)
  while(g.shells.length) g.projectiles()
  assert.deepEqual(group.map(a=>a.hp),[0,0])
  assert.equal(ally.hp,40)
  assert.equal(turret.hp,units.turret.hp-20)
})
test('shift whistle, equal wind-down, scrap tie-break and grade thresholds',()=>{
  const g=fresh()
  g.ticks=SHIFT/DT-1
  g.step()
  assert.ok(g.events.some(e=>e.type==='whistle'))
  g.teams[1].scrap=100
  for(const t of g.teams)t.clock.hp=5
  frames(g,60)
  assert.equal(g.winner,1)
  assert.equal(summary(g).grade,'D')
  g.stats.damage=CLOCK/4
  g.stats.turretKills=5
  assert.equal(summary(g).grade,'B')
  g.winner=0
  assert.equal(summary(g).grade,'S')
  g.stats.turretKills=4
  assert.equal(summary(g).grade,'A')
})
// Isolate a single assault. Give the pilot only the 10 missing rental credits.
// No upgrades, aim assistance or changes to enemies, their spending or their wave.
function assault(seed,extra){
  const g=new Match(1,seed)
  g.player.pay=60
  g.deploy('breaker')
  if(extra)g.reinforce()
  const p=g.player.unit
  while(g.time<25 && p.hp>0) {
    const target=p.x>28?g.teams[1].clock:nearest(g.entities,p,a=>a.team===1&&a.kind!=='harvester')
    const yaw=direction(p,target)
    const path=direction(p,g.teams[1].clock)
    const d=dist(p,target)
    g.step({yaw,forward:Math.cos(path-yaw),right:Math.sin(path-yaw),
      pitch:Math.atan2(Math.min(2,eye(target))-eye(p),d),fire:d-target.radius<p.range})
  }
  return g.stats.damage
}
test('a Breaker pushing behind reinforcements takes at least a quarter off a defended clock',()=>{
  for(let seed=1;seed<=12;seed++){
    const extra=assault(seed,true)
    assert.ok(extra>=CLOCK/4)
    assert.ok(extra>assault(seed,false))
  }
})
test('Normal closes before overtime in most active matches and punishes going idle',()=>{
  const active=[1,2,3,4,5].map(seed=>play(1,seed))
  assert.ok(active.filter(r=>r.win && r.time<SHIFT).length>=3)
  assert.equal(play(1,1,'idle').win,false)
})
