import test from 'node:test'
import assert from 'node:assert/strict'
import { Match, DT, CLOCK, WAVE, SHIFT, WARMUP, QUOTA, SALVAGE, GUARD, CAPTURE, boosts, repairs, routes, summary, units } from '../src/game.js'
import { VOID } from '../src/map.js'
import { play } from './balance.js'

function fresh(level=1,seed=1){
  const g=new Match(level,seed)
  g.deploy('runner')
  return g
}
function frames(g,n,input={}){
  for(let i=0;i<n;i++){g.step(input);g.events.length=0}
}
// Leave only the named units on the deck, with nobody else thinking.
function alone(g,...units) {
  g.entities=units
  for(const t of g.teams) {
    t.active=units.filter(a=>a.team===t.id)
    t.seats.forEach(s=>{if(!units.includes(s.unit)) {s.unit=null;s.wait=1e6}})
    t.pads.forEach(p=>{p.unit=null})
    t.truck=null;t.truckWait=1e6
  }
  g.waveIn=1e6
}

test('pre-deployment is free, purchases cannot double-spend either wallet',()=>{
  const g=new Match()
  frames(g,900)
  assert.equal(g.time,0)
  assert.equal(g.deploy('breaker'),false)
  assert.ok(g.reinforce())
  assert.equal(g.build(2),false)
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
  p.unit.shield=0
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
  for(let i=0;i<100/DT && !t.scrap;i++)g.truckStep(t)
  assert.equal(g.stats.hauls,1)
  assert.equal(t.budget,150+routes.engine.budget)
  assert.deepEqual(t.seats.map(s=>s.pay),[75,75,75,75,75])
  assert.equal(t.next,'safe')
  assert.equal(t.scrap,routes.engine.budget)
})
test('trucks stay on their road, on the floor, for a whole Engine run',()=>{
  const g=fresh(),t=g.teams[0]
  g.order('engine')
  let low=0
  for(let i=0;i<100/DT && !t.scrap;i++) {
    g.truckStep(t)
    assert.ok(t.truck.y>-6.01 && t.truck.y<.01)
    low=Math.min(low,t.truck.y)
  }
  assert.equal(low,-6)
})
test('harvester wreck cancels the load and order, then respawns empty after 15 seconds',()=>{
  const g=fresh(),[d,n]=g.teams
  g.order('engine')
  for(let i=0;i<30/DT;i++)g.truckStep(d)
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
  assert.deepEqual(d.seats.map(s=>s.pay),[90,60,60,60,60])
  assert.equal(g.stats.wrecks,1)
  const wave=g.add(n,'minion',0,0)
  g.hit(wave,g.player.unit,50)
  assert.deepEqual(d.seats.map(s=>s.pay),[95,60,60,60,60])
  assert.equal(g.build(0),false)
  assert.ok(g.build(3))
  const turret=d.pads[3].unit
  g.hit(g.add(n,'minion',0,0),turret,50)
  assert.equal(d.budget,5)
  assert.equal(g.stats.turretKills,1)
  // Guns that came with the base earn budget, but no grade.
  g.hit(g.add(n,'minion',0,0),d.pads[0].unit,50)
  assert.equal(d.budget,10)
  assert.equal(g.stats.turretKills,1)
  g.hit(turret,g.add(n,'minion',0,0),999)
  assert.equal(d.pads[3].unit,null)
  assert.equal(n.budget,150)
  d.budget=150
  assert.equal(g.build(3),true)
  assert.equal(d.budget,0)
})
test('a marked wave stays escorted until the last member falls or the order is cancelled',()=>{
  const g=fresh(),[d,n]=g.teams
  g.step()
  const squad=d.active.filter(a=>a.wave)
  g.escort(squad[0])
  assert.ok(['Rivet','Gasket','Shim','Torque'].includes(d.escort.seat.name))
  g.hit(squad[0],n.clock,50)
  assert.ok(squad.includes(d.escort.target))
  g.escort(squad[2])
  assert.equal(d.escort,null)
  g.escort(d.truck)
  const bot=d.escort.seat.unit
  g.assign(d)
  assert.equal(bot.job,'escort')
  // An attack on the clock calls everyone near it home.
  Object.assign(n.seats[0].unit,{x:-88,z:0})
  d.clock.shield=0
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
  frames(g,25)
  assert.equal(t.next,'engine')
  assert.equal(t.reinforced,true)
  assert.equal(t.budget,250)
})
test('Easy skips hunting, upgrades and rampart guns, Hard guards its Engine run, Day never tops Normal',()=>{
  for(const level of [0,1,2]){
    const g=fresh(level)
    g.step()
    const [d,n]=g.teams
    assert.equal(d.level,level?1:0)
    assert.equal(n.seats[0].plating,level!==0)
    assert.equal(d.pads.filter(p=>p.unit).length,2)
    assert.equal(n.pads.filter(p=>p.unit).length,level?2:0)
    d.truck.phase=n.truck.phase='out'
    d.truck.route=n.truck.route='engine'
    g.command(n)
    g.assign(n)
    assert.equal(!!n.escort,level===2)
    assert.equal(n.seats.filter(s=>s.unit.job==='hunt').length,level===0?0:1)
  }
})
test('sights stop at walls, crates and posts, and honor vertical aim, reach and friendly filtering',()=>{
  const g=fresh(),a=g.player.unit
  const b=g.add(g.teams[1],'runner',-50,0)
  alone(g,a,b)
  Object.assign(a,{x:-66,y:0,z:0})
  assert.equal(g.aim(0,0).target,b)
  assert.equal(g.aim(0,0,false,8).target,null)
  assert.equal(g.aim(0,1.15).target,null)
  // The container at z -10 hides whoever stands behind it.
  a.z=b.z=-10
  assert.equal(g.aim(0,0).target,null)
  assert.equal(g.sight(a,b),false)
  // So does the relay post at Midspan.
  Object.assign(a,{x:-6,z:0});Object.assign(b,{x:6,z:0})
  assert.equal(g.aim(0,0).target,null)
  // A unit on the catwalk is out of a level shot, and in an angled one.
  Object.assign(a,{x:-50,z:20});Object.assign(b,{x:-50,y:8,z:47})
  assert.equal(g.aim(Math.PI/2,0).target,null)
  const friendly=g.add(g.teams[0],'minion',-61,0,{wave:1})
  Object.assign(a,{x:-66,z:0})
  assert.equal(g.aim(0,-.17,true).target,friendly)
})
test('Sweeper splash has flight time, clears a group, spares allies, and halves structure damage',()=>{
  const g=new Match()
  g.deploy('sweeper')
  const [d,n]=g.teams
  const group=[g.add(n,'minion',0,-2),g.add(n,'minion',1,0)]
  const turret=g.add(n,'turret',2,2)
  const ally=g.add(d,'minion',0,0)
  const above=g.add(n,'minion',0,0,{y:8})
  d.active=[ally];n.active=[...group,turret,above]
  g.shoot(g.player.unit,group[0],0,1,0)
  g.projectiles()
  assert.equal(group[0].hp,40)
  while(g.shells.length) g.projectiles()
  assert.deepEqual(group.map(a=>a.hp),[0,0])
  assert.equal(ally.hp,40)
  assert.equal(above.hp,40)
  assert.equal(turret.hp,units.turret.hp-20)
})
test('a blast at your own feet throws you without hurting',()=>{
  const g=new Match()
  g.deploy('sweeper')
  const a=g.player.unit
  alone(g,a)
  g.shoot(a,null,a.x-1,0,a.z)
  let peak=0
  for(let i=0;i<120;i++) {g.step();peak=Math.max(peak,a.y)}
  assert.ok(peak>2.5)
  assert.equal(a.hp,a.max)
  assert.ok(a.grounded)
})
test('jumping clears a kerb, dashing recharges, and leaving the ship is fatal',()=>{
  const g=fresh(),a=g.player.unit
  alone(g,a)
  const north={yaw:-Math.PI/2,forward:1}
  Object.assign(a,{x:-25,y:0,z:-12})
  frames(g,30,{...north,jump:true})
  assert.ok(a.z<-14)
  frames(g,120)
  assert.equal(a.y,-6)
  Object.assign(a,{x:-50,y:0,z:0})
  g.step({dash:true})
  const events=g.events.splice(0)
  assert.ok(events.some(e=>e.type==='dash'))
  frames(g,15)
  assert.ok(a.x>-47)
  g.step({dash:true})
  assert.ok(!g.events.some(e=>e.type==='dash'))
  // Through the break between the two halves.
  Object.assign(a,{x:12,y:0,z:20,grounded:true})
  const night=g.add(g.teams[1],'runner',60,0)
  g.hit(a,night,5)
  g.teams[1].active=[]
  for(let i=0;i<300 && a.hp>0;i++) g.step()
  assert.equal(a.hp,0)
  assert.ok(a.y<VOID)
  assert.equal(g.stats.deaths,1)
  const kill=g.events.find(e=>e.type==='kill')
  assert.equal(kill.source,night)
  assert.ok(kill.fell)
})
test('a relay fills for whoever stands in it, freezes while contested, and pays the crew',()=>{
  const g=fresh(),a=g.player.unit,r=g.relays[1]
  alone(g,a)
  Object.assign(a,{x:3,y:0,z:0})
  frames(g,Math.round((CAPTURE-.2)/DT))
  assert.equal(r.owner,null)
  const pay=g.player.pay
  frames(g,30)
  assert.equal(r.owner,0)
  assert.equal(g.held(0),1)
  assert.equal(g.player.pay,pay+10)
  assert.equal(g.stats.relays,1)
  // Standing under or over a ring does nothing.
  const low=g.add(g.teams[1],'runner',0,18,{y:-6,seat:g.teams[1].seats[0]})
  Object.assign(low,{x:0,z:3,safe:false})
  g.teams.forEach(t=>{t.active=[low].filter(u=>u.team===t.id)})
  for(let i=0;i<200;i++) g.capture()
  assert.equal(r.owner,0)
  // One of each: nobody makes progress.
  Object.assign(low,{y:0,z:4})
  g.teams[0].active=[a]
  const before=r.control
  for(let i=0;i<200;i++) g.capture()
  assert.equal(r.control,before)
  assert.ok(r.contested)
  g.teams[0].active=[]
  for(let i=0;i<12/DT;i++) g.capture()
  assert.equal(r.owner,1)
})
test('a clock is shielded until the other shift leads on relays, and never opens early',()=>{
  const g=fresh(),[d,n]=g.teams
  const shoot=()=>{const before=n.clock.hp;g.hit(n.clock,g.player.unit,100);return Math.round(before-n.clock.hp)}
  g.relays[0].owner=0
  g.time=WARMUP-1
  assert.equal(shoot(),0)
  assert.equal(g.stats.damage,0)
  g.time=WARMUP
  assert.ok(g.exposed(1) && !g.exposed(0))
  assert.equal(shoot(),60)
  g.relays[1].owner=1
  assert.ok(!g.exposed(1) && !g.exposed(0))
  assert.equal(shoot(),0)
  g.relays[2].owner=1
  assert.ok(!g.exposed(1) && g.exposed(0))
  g.time=SHIFT
  assert.ok(g.exposed(1) && g.exposed(0))
  assert.equal(d.clock.hp,CLOCK)
})
test('a shield calls out once each time it drops or comes back',()=>{
  const g=fresh(),calls=[]
  alone(g,g.player.unit)
  g.entities.push(...g.teams.map(t=>t.clock))
  const run=n=>{for(let i=0;i<n;i++) {g.step();calls.push(...g.events.splice(0).filter(e=>e.type==='shield').map(e=>[e.id,e.open]))}}
  g.relays[0].owner=0;g.relays[0].control=1
  run(30)
  assert.deepEqual(calls,[])
  g.ticks=WARMUP/DT-10
  run(60)
  assert.deepEqual(calls,[[1,true]])
  g.relays[1].owner=1;g.relays[1].control=-1
  run(60)
  assert.deepEqual(calls,[[1,true],[1,false]])
})
test('the clock tower hits harder with every shot, until its shield drops',()=>{
  const g=fresh(),me=g.player.unit,n=g.teams[1]
  alone(g,me)
  g.entities.push(n.clock)
  const edge=n.clock.x-n.clock.radius-GUARD.reach
  // Hold still at x for a while and list the damage taken from the tower.
  const stand=(x,seconds,more={})=>{
    const hits=[]
    for(let i=0;i<seconds/DT;i++) {
      Object.assign(me,{x,y:0,z:0,vx:0,vz:0,hp:me.max,shield:0,...more})
      g.strike(n);g.time+=DT
      hits.push(...g.events.splice(0).filter(e=>e.type==='hit' && e.source===n.clock).map(e=>e.damage))
    }
    return hits
  }
  assert.deepEqual(stand(edge-1,3),[])
  assert.deepEqual(stand(edge+1,3),[0,1,2,3].map(i=>GUARD.damage+GUARD.heat*i))
  // Backing out resets it. A fresh machine is safe for a moment.
  assert.deepEqual(stand(edge-1,1),[])
  assert.deepEqual(stand(edge+1,.5),[GUARD.damage])
  assert.deepEqual(stand(edge+1,2,{shield:Infinity}),[])
  g.time=WARMUP;g.relays[0].owner=0
  assert.deepEqual(stand(edge+1,3),[])
})
test('the clock tower cannot see through walls or shoot its own shift',()=>{
  const g=fresh(),n=g.teams[1],me=g.player.unit
  const friend=g.add(n,'runner',n.clock.x-12,0,{seat:n.seats[0]})
  alone(g,friend)
  g.entities.push(n.clock)
  for(let i=0;i<120;i++) g.strike(n)
  assert.equal(friend.hp,friend.max)
  alone(g,me)
  g.entities.push(n.clock)
  Object.assign(me,{x:n.clock.x-12,y:0,z:0,shield:0})
  g.sight=()=>false
  for(let i=0;i<120;i++) g.strike(n)
  assert.equal(me.hp,me.max)
})
test('relays, hauls and crew wrecks fill the quota, but the guns do not',()=>{
  const g=fresh(),[d,n]=g.teams,me=g.player.unit
  const gain=act=>{const before=d.scrap;act();return d.scrap-before}
  const foe=(kind,more)=>g.add(n,kind,0,0,more)
  assert.equal(gain(()=>g.hit(foe('runner',{seat:n.seats[0]}),me,999)),SALVAGE.crew)
  assert.equal(gain(()=>g.hit(n.truck,me,9999)),SALVAGE.harvester)
  assert.equal(gain(()=>g.hit(foe('minion',{wave:1}),me,999)),0)
  assert.equal(gain(()=>g.hit(foe('runner',{seat:n.seats[1]}),d.clock,999)),0)
  assert.equal(gain(()=>g.hit(foe('runner',{seat:n.seats[2]}),g.mount(d,0),999)),0)
  d.active=n.active=[]
  g.relays[0].owner=g.relays[1].owner=0
  assert.equal(gain(()=>{for(let i=0;i<10/DT;i++) {g.ticks++;g.capture()}}),2*10*SALVAGE.relay)
  assert.equal(n.scrap,0)
})
test('meeting the scrap quota ends the match, with one warning on the way',()=>{
  const g=fresh(),[d,n]=g.teams,calls=[]
  alone(g,g.player.unit)
  g.entities.push(d.clock,n.clock)
  g.turnIn(n,QUOTA*.75-1)
  g.turnIn(n,1)
  g.turnIn(n,1)
  calls.push(...g.events.splice(0).filter(e=>e.type==='quota'))
  assert.deepEqual(calls.map(e=>e.id),[1])
  frames(g,2)
  assert.equal(g.winner,null)
  // The clocks have no say in it.
  d.scrap=QUOTA;n.scrap=QUOTA-1;d.clock.hp=10
  g.step()
  assert.equal(g.winner,0)
  assert.equal(g.how,'quota')
  assert.equal(g.events.find(e=>e.type==='end').loser,n.clock)
})
test('breaking a clock beats any amount of scrap',()=>{
  const g=fresh(),[d,n]=g.teams
  g.time=WARMUP;g.ticks=WARMUP/DT
  g.relays[0].owner=0;g.relays[0].control=1
  n.scrap=QUOTA+500
  g.hit(n.clock,g.player.unit,1e6)
  g.step()
  assert.equal(g.winner,0)
  assert.equal(g.how,'clock')
})
test('you can step out at a relay you hold, and nowhere else',()=>{
  const g=fresh(),p=g.player
  g.relays[2].owner=1
  g.hit(p.unit,g.teams[1].truck,0)
  p.unit.shield=0
  g.hit(p.unit,g.teams[1].truck,999)
  p.wait=0
  assert.ok(g.deploy('runner',p,2))
  assert.ok(p.unit.x<-80)
  g.relays[2].owner=0
  assert.ok(g.deploy('runner',p,2))
  assert.ok(Math.abs(p.unit.x)<7 && p.unit.y===8)
})
test('pickups repair, pay and power up, then come back',()=>{
  const g=fresh(),a=g.player.unit
  const kit=g.pickups.find(p=>p.kind==='repair'),scrap=g.pickups.find(p=>p.kind==='scrap'),over=g.pickups.find(p=>p.kind==='overcharge')
  g.teams.forEach(t=>{t.active=t.id?[]:[a]})
  const go=p=>{Object.assign(a,{x:p.x,y:p.y,z:p.z});g.collect()}
  go(kit)
  assert.equal(kit.ready,0)
  a.hp=10
  go(kit)
  assert.equal(a.hp,10+boosts.heal)
  assert.equal(kit.ready,repairs.repair)
  a.hp=10
  go(kit)
  assert.equal(a.hp,10)
  const pay=g.player.pay
  go(scrap)
  assert.equal(g.player.pay,pay+boosts.pay)
  go(over)
  assert.equal(a.power,0)
  g.time=30
  go(over)
  assert.equal(a.power,30+boosts.seconds)
  const foe=g.add(g.teams[1],'breaker',0,0)
  g.hit(foe,a,10)
  assert.equal(foe.hp,units.breaker.hp-20)
})
test('streaks count rival crew only, and a wreck ends the run',()=>{
  const g=fresh(),me=g.player.unit,calls=[]
  const drop=()=>{
    const foe=g.add(g.teams[1],'runner',0,0,{seat:g.teams[1].seats[0]})
    g.hit(foe,me,999)
    calls.push(...g.events.splice(0).filter(e=>e.type==='streak').map(e=>e.key))
  }
  g.hit(g.add(g.teams[1],'minion',0,0,{wave:1}),me,99)
  for(let i=0;i<5;i++) {g.time+=i===3?20:1;drop()}
  assert.deepEqual(calls,['first','multi2','multi3','multi2'])
  assert.equal(g.stats.best,5)
  assert.equal(g.stats.kills,5)
  me.shield=0
  g.hit(me,g.teams[1].truck,999)
  assert.equal(g.spree,0)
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
test('the same seed plays out the same way',()=>{
  const run=()=>{
    const g=new Match(2,42)
    g.deploy('runner')
    frames(g,40/DT)
    return g.entities.map(a=>[a.kind,a.x,a.y,a.z,a.hp].join()).join('|')
  }
  assert.equal(run(),run())
})
test('bots use every route, keep their feet, and never walk off with nobody chasing them',()=>{
  const seen={lane:0,pit:0,yard:0,high:0},g=new Match(1,9)
  let falls=0
  g.player.human=false
  g.started=true
  while(g.winner===null && g.time<400) {
    g.step()
    falls+=g.events.splice(0).filter(e=>e.type==='kill' && e.fell && !e.source).length
    if(g.ticks%60===0) for(const a of g.entities) if(a.seat && Math.abs(a.x)<72)
      seen[a.y>6?'high':a.y<-3?'pit':a.z>14?'yard':'lane']++
  }
  const total=Object.values(seen).reduce((a,b)=>a+b)
  for(const [name,n] of Object.entries(seen)) assert.ok(n/total>.04,`${name} saw ${(n/total*100).toFixed(1)}%`)
  assert.ok(falls<=3,falls+' unforced falls')
})
test('Normal closes before overtime in most active matches and punishes going idle',()=>{
  const active=[1,2,3,5,6,7].map(seed=>play(1,seed))
  assert.ok(active.filter(r=>r.win).length>=3)
  assert.ok(active.filter(r=>r.time<SHIFT).length>=5)
  assert.equal(play(1,1,'idle').win,false)
})
test('playing the objectives beats rushing the clock from the side',()=>{
  const wins=style=>[1,2,3,4,5,6].filter(seed=>play(2,seed,style).win).length
  const rush=wins('rush'),push=wins('push')
  assert.ok(push>=rush+2,`${push} wins on objectives, ${rush} by rushing`)
})
test('every difficulty plays through to a result',()=>{
  for(const level of [0,2]) {
    const r=play(level,4)
    assert.ok(r.time>60 && r.time<=900)
  }
})
