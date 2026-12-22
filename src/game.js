// The simulation runs at a fixed rate. X runs along the deck, Y is up, Z across.
import * as map from './map.js'
import { base, flip, STEP, GRAVITY, VOID } from './map.js'
import { field, next, locate, nodes, clear, travel, PAD, DROP } from './nav.js'

export const DT = 1 / 60, WAVE = 45, SHIFT = 600, CLOCK = 2000
export const CAPTURE = 5
// A clock tower is shielded, and shoots whoever comes close from any side, until
// the other shift leads on relays. Then both switch off. Every shot in a row at
// the same machine hits harder, so nobody sneaks in ahead of their crew.
export const GUARD = { reach:16, period:.9, damage:40, heat:30, height:17 }
export const WARMUP = 90
// Outside the rampart guns, where Breakers wait for the shield to drop.
export const STAGE = 43
// The first shift to turn in this much salvage wins, clock or no clock. Relays
// earn by the second.
export const QUOTA = 3000, SALVAGE = { crew:15, harvester:50, relay:2 }
export const units = {
  runner:    { hp:100, speed:10.4, radius:.64, height:2.45, range:38, period:.15, damage:5, rent:0, bounty:25, share:5, leap:10, dash:27 },
  sweeper:   { hp:150, speed:8.2, radius:.91, height:2.15, range:30, period:1, damage:40, rent:40, bounty:25, share:5, leap:9.3, dash:23 },
  breaker:   { hp:300, speed:7.4, radius:1, height:3.05, range:9, period:.55, damage:32, rent:60, bounty:25, share:5, leap:8.6, dash:20 },
  minion:    { hp:40, speed:6.4, radius:.55, height:1.36, range:10, period:.5, damage:5, bounty:5, share:0 },
  turret:    { hp:220, speed:0, radius:1.6, height:2.85, range:30, period:.25, damage:6, bounty:30, share:10 },
  harvester: { hp:400, speed:7.4, radius:1.85, height:2.65, bounty:40, share:10 },
  clock:     { hp:CLOCK, speed:0, radius:7.2, height:22.8 },
}
export const routes = {
  safe: { budget:60, pay:10, load:19 },
  engine: { budget:210, pay:25, load:31 }
}
export const levels = ['Easy','Normal','Hard']
export const grades = ['D','C','B','A','S']
export const repairs = { repair:25, scrap:40, overcharge:75 }
export const boosts = { heal:75, pay:25, power:2, seconds:18 }
export const terminal = {...base.terminal,y:0,radius:1.25,height:2.9}
export const door = {...base.door,y:0}
export const clamp = (v,min,max) => Math.max(min,Math.min(max,v))
export const dist = (a,b) => Math.hypot(b.x-a.x,b.z-a.z)
// Distance that respects floors: a unit on the catwalk isn't beside one below.
export const apart = (a,b) => Math.hypot(b.x-a.x,((b.y??0)-(a.y??0))*1.5,b.z-a.z)
export const direction = (a,b) => Math.atan2(b.z-a.z,b.x-a.x)
export const eye = a => a.height * .82
export const stride = a => a.kind==='runner'?2.86:a.kind==='breaker'?2.9:2.6
export const haulValue = truck => truck?.phase ? routes[truck.route].budget : 0
export function nearest(list,pt,filter=()=>true) {
  let best=null, d=Infinity
  for (const a of list) if (a.hp>0 && filter(a)) {
    const r=apart(pt,a)
    if (r<d) { d=r; best=a }
  }
  return best
}
export function summary(g) {
  const win=g.winner===0, {kills,damage,hauls,turretKills,relays}=g.stats
  const field=kills>=10 || damage>=CLOCK/4, orders=hauls>=5 || turretKills>=5 || relays>=5
  return {win,field,orders,grade:grades[(win?2:0)+field+orders]}
}
// Ways around, from Day's side: through the yard, along the High Line, or
// down the pit and out by the haul road.
const flanks=[
  [{x:-46,z:25},{x:0,z:30},{x:46,z:25},{x:68,z:31},{x:88,z:20}],
  [{x:-35,y:8,z:48},{x:12,y:8,z:47},{x:56,y:8,z:48},{x:88,z:33}],
  [{x:-40,y:-6,z:-30},{x:24,y:-6,z:-32},{x:62,z:-34},{x:88,z:-20}],
]
const crews=[['You','Rivet','Gasket','Shim','Torque'],['Cinder','Hex','Sprocket','Vesper','Grist']]

function makeTeam(id,level) {
  const sign=id===0?1:-1
  const place=p=>({y:0,...flip(p,id)})
  return { id,level,sign,budget:150,scrap:0,open:false,next:'safe',override:false,escort:null,
    seats:crews[id].map((name,i)=>({
      name,team:id,i,pay:50,plating:false,drive:false,unit:null,wait:0,human:!id&&!i,kills:0,deaths:0
    })),
    pads:base.pads.map(p=>({...place(p),unit:null})),
    piles:{safe:place(base.piles.safe),engine:place({...base.piles.engine,y:-6})},
    roads:{safe:base.roads.safe.map(place),engine:base.roads.engine.map(place)},
    depot:place(base.depot), truckWait:0,reinforced:false,lastWave:false,invaded:false,
    attackUntil:0, truck:null, lastLoss:0
  }
}

export class Match {
  constructor(difficulty=1,seed=Math.random()*2**32) {
    this.seed=seed>>>0
    this.difficulty=difficulty
    this.teams=[makeTeam(0,Math.min(1,difficulty)),makeTeam(1,difficulty)]
    this.player=this.teams[0].seats[0]
    this.time=0
    this.ticks=0
    this.waveIn=0
    this.waveId=0
    this.entities=[]
    this.events=[]
    this.shells=[]
    this.nextId=1
    this.winner=null
    this.commanding=false
    this.started=false
    this.blooded=false
    this.stats={kills:0,damage:0,wrecks:0,denied:0,hauls:0,turretKills:0,relays:0,deaths:0,best:0}
    this.relays=map.relays.map((r,i)=>({...r,i,owner:null,control:0,contested:false}))
    this.pickups=map.pickups.map(p=>({...p,ready:p.kind==='overcharge'?30:0}))
    this.cover=[...map.pillars,terminal,{...terminal,x:-terminal.x}]
    for (const t of this.teams) {
      t.clock=this.add(t,'clock',base.clock.x*t.sign,0)
      this.cover.push(t.clock)
      // Night gambles on the exposed Engine pile for its first payday.
      if(t.id) t.next='engine'
      this.truckSpawn(t)
      // Each gate opens with its rampart guns up. Easy leaves Night's empty.
      if(!t.id || difficulty) for(const i of [0,1]) this.mount(t,i)
      if(t.id) Object.assign(t.truck,t.piles.engine,{phase:'load',yaw:2.6,leg:t.roads.engine.length-1})
    }
  }
  random() {
    this.seed=(Math.imul(this.seed,1664525)+1013904223)>>>0
    return this.seed/4294967296
  }
  event(type,data={}) { this.events.push({type,...data}) }
  add(team,kind,x,z,extra={}) {
    const spec=units[kind]
    const a={id:this.nextId++,team:team.id,kind,x,y:0,z,yaw:team.id?Math.PI:0,
      ...spec,max:spec.hp,wreckAt:-Infinity,hitAt:-10,shotAt:-10,cool:0,vx:0,vy:0,vz:0,walk:0,
      grounded:true,fly:null,burst:null,push:null,dashAt:0,shield:0,power:0,...extra}
    this.entities.push(a)
    return a
  }
  cost(kind,seat=this.player) { return seat.unit?.kind===kind?0:units[kind].rent }
  // Is this shift's clock open to attack? Never in the opening minute and a half.
  exposed(team) { return this.time>=SHIFT || this.time>=WARMUP && this.held(1-team)>this.held(team) }
  held(team) { return this.relays.filter(r=>r.owner===team).length }
  // Where a unit steps out. Relays only serve the shift that owns them.
  spot(seat,at=null) {
    const relay=this.relays[at]
    if(relay && relay.owner===seat.team) {
      const a=seat.i*2.3+(seat.team?.4:Math.PI-.4)
      const x=relay.x+Math.cos(a)*3.1,z=relay.z+Math.sin(a)*3.1
      return {x,z,y:map.floor(x,z,relay.y)}
    }
    return {y:0,...flip(base.spawns[seat.i],seat.team)}
  }
  deploy(kind,seat=this.player,at=null) {
    const cost=this.cost(kind,seat)
    if (seat.wait>0 || cost>seat.pay || this.winner!==null) return false
    this.started=true
    const old=seat.unit, team=this.teams[seat.team]
    const place=old && at===null?{x:old.x,y:old.y,z:old.z}:this.spot(seat,at)
    if (old?.kind===kind) {
      Object.assign(old,place,{safe:false,vx:0,vy:0,vz:0,fly:null,push:null})
      return true
    }
    seat.pay-=cost
    const fraction=old ? old.hp/old.max : 1
    if (old) old.hp=0
    const a=this.add(team,kind,place.x,place.z,{seat,y:place.y,shield:this.time+(old?.3:2)})
    if(old) {a.power=old.power;a.yaw=old.yaw}
    if(seat.plating) a.max=a.hp=Math.ceil(a.hp*1.25)
    if(seat.drive) a.speed*=1.22
    if(old) a.hp=a.max*fraction
    if(!seat.human) {
      const skill=team.level
      a.cool=.3+this.random()*.4
      a.speed*=[.82,1,1.04][skill]
      a.lane=[0,-4.5,4.5,-7,7][seat.i]+this.random()*1.4-.7
      a.strafe=this.random()*6
      // Two in five pushes go around instead of through the gate.
      if(kind!=='breaker' && this.random()<.42) a.trail=flanks[Math.floor(this.random()*flanks.length)].map(p=>({y:0,...flip(p,team.id)}))
    }
    seat.unit=a
    return true
  }
  shelter() {
    const a=this.player.unit
    if (a) {
      a.safe=true
      a.vx=a.vz=0
    }
  }
  upgrade(key,seat=this.player) {
    if (seat.pay<50 || seat[key] || !['plating','drive'].includes(key)) return false
    seat.pay-=50
    seat[key]=true
    const u=seat.unit
    if (u) {
      if (key==='plating') {
        const fraction=u.hp/u.max
        u.max=Math.ceil(u.max*1.25)
        u.hp=u.max*fraction
      } else u.speed*=1.22
    }
    return true
  }
  reinforce(t=this.teams[0]) {
    if (t.budget<100 || t.reinforced) return false
    t.budget-=100
    t.reinforced=true
    return true
  }
  build(i,t=this.teams[0],manual=true) {
    const pad=t.pads[i]
    if (!pad || t.budget<150 || pad.unit) return false
    t.budget-=150
    this.event('build',{a:this.mount(t,i,manual)})
    return true
  }
  mount(t,i,manual=false) {
    const pad=t.pads[i]
    return pad.unit=this.add(t,'turret',pad.x,pad.z,{pad,manual,cool:.45,y:pad.y})
  }
  order(route) {
    const t=this.teams[0]
    t.next=route
    t.override=true
    if(!t.truck?.phase && t.truck) t.truck.route=route
  }
  escort(target,t=this.teams[0]) {
    if(!target || target.team!==t.id || !['harvester','minion'].includes(target.kind)) return
    const bot=nearest(t.seats.map(s=>s.unit).filter(Boolean),target,a=>!a.seat.human)
    if(t.escort?.target===target || (target.wave && t.escort?.target.wave===target.wave)) {
      this.event('escort',{id:t.id,name:t.escort.seat.name,what:'cancel'})
      t.escort=null
    } else if(bot) {
      t.escort={target,seat:bot.seat}
      this.event('escort',{id:t.id,name:bot.seat.name,what:target.kind})
    } else if(!t.id) this.event('unavailable')
  }
  launch(t,x=-84) {
    t.lastWave=t.reinforced
    t.reinforced=false
    t.invaded=false
    for(let i=0;i<(t.lastWave?8:4);i++) {
      const lane=((i%4)-1.5)*1.82
      this.add(t,'minion',(x+Math.floor(i/4)*-2.4)*t.sign,lane,{lane,wave:this.waveId})
    }
  }
  wave() {
    this.waveId++
    this.waveIn=WAVE
    for(const t of this.teams) this.launch(t)
    this.event('wave')
  }
  truckSpawn(t) {
    t.truck=this.add(t,'harvester',t.depot.x,t.depot.z,{load:0,phase:null,route:t.next,delay:1.5,leg:0})
  }
  // Trucks follow their road point by point and never leave it.
  truckStep(t) {
    const a=t.truck
    if(!a) {
      t.truckWait-=DT
      if(t.truckWait<=0) this.truckSpawn(t)
      return
    }
    if (!a.phase) {
      if((a.delay-=DT)>0) return
      a.phase='out'
      a.route=t.next
      a.ordered=t.override
      a.leg=0
    }
    const road=t.roads[a.route], config=routes[a.route]
    if(a.phase==='load') {
      a.load=Math.min(1,a.load+DT/config.load)
      if(a.load===1) a.phase='home'
      return
    }
    const home=a.phase==='home'
    const target=road[a.leg+(home?-1:1)]
    if(target) {
      a.yaw=direction(a,target)
      const length=dist(a,target),step=Math.min(length,a.speed*DT)
      a.x+=Math.cos(a.yaw)*step
      a.z+=Math.sin(a.yaw)*step
      a.y=map.floor(a.x,a.z,a.y+1)
      a.walk+=step
      if(length<=a.speed*DT) a.leg+=home?-1:1
    } else if(home) {
      t.budget+=config.budget
      this.turnIn(t,config.budget)
      for (const s of t.seats) s.pay+=config.pay
      if(t.escort?.target===a) t.escort=null
      if(!t.id && a.ordered) this.stats.hauls++
      this.event('delivery',{id:t.id,route:a.route,...config})
      a.phase=null
      a.load=0
      a.delay=2
    } else a.phase='load'
  }
  // `source` is null when a unit falls without anyone's help.
  kill(a,source,fell=false) {
    const t=this.teams[a.team]
    this.event('kill',{a,source,fell})
    if(a.seat) {
      a.seat.wait=a.seat.human?5:6
      a.seat.unit=null
      a.seat.deaths++
      if(a.seat.human) {this.stats.deaths++;this.spree=0}
    } else if(a.kind==='turret') a.pad.unit=null
    else if(a.kind==='harvester') {
      t.lastLoss=haulValue(a)
      t.truck=null
      t.truckWait=15
      t.next='safe'
      t.override=false
    }
    if(t.escort?.target===a) {
      const next=a.wave && nearest(this.entities,a,b=>b.team===t.id && b.wave===a.wave)
      if(next) t.escort.target=next
      else t.escort=null
    }
    if(!source) return
    const other=this.teams[source.team]
    if(source.seat) this.turnIn(other,a.seat?SALVAGE.crew:SALVAGE[a.kind]||0)
    if(source.kind==='turret') {
      other.budget+=a.bounty
      if(!other.id && source.manual) this.stats.turretKills++
    } else if(source.seat) {
      if(a.seat) {
        source.seat.kills++
        if(source.seat.human) this.streak()
      }
      if(source.seat.human && a.kind==='harvester') {
        source.wreckAt=this.time
        this.stats.wrecks++
        this.stats.denied+=t.lastLoss
      }
      for(const s of other.seats) s.pay+=s===source.seat?a.bounty:a.share
    }
  }
  // Hauls and wrecks both count toward the quota.
  turnIn(t,amount) {
    const before=t.scrap/QUOTA
    t.scrap+=amount
    if(before<.75 && t.scrap/QUOTA>=.75) this.event('quota',{id:t.id})
  }
  streak() {
    this.stats.kills++
    this.multi=this.time-this.lastKill<4.5?this.multi+1:1
    this.lastKill=this.time
    this.spree=(this.spree||0)+1
    this.stats.best=Math.max(this.stats.best,this.spree)
    if(!this.blooded) this.event('streak',{key:'first'})
    else if(this.multi>1) this.event('streak',{key:'multi'+Math.min(this.multi,5)})
    else if([5,10,15].includes(this.spree)) this.event('streak',{key:'spree'+this.spree})
    this.blooded=true
  }
  hit(a,source,damage) {
    if(a.hp<=0 || a.safe || source.team===a.team || a.shield>this.time) return
    if(source.power>this.time) damage*=boosts.power
    if(a.kind==='harvester' && source.kind==='runner') damage*=3
    if(a.kind==='turret' || a.kind==='clock') {
      if(source.kind==='breaker') damage*=2
      if(source.kind==='sweeper') damage*=.5
      if(source.kind==='runner') damage*=.6
    }
    if(a.kind==='clock') {
      if(!this.exposed(a.team)) damage=0
      if(source.seat?.human) this.stats.damage+=Math.min(a.hp,damage)
      this.teams[a.team].attackUntil=this.time+3
    }
    if(a.kind==='harvester' && this.time-a.hitAt>2) this.event('alarm',{a})
    a.hitAt=this.time
    a.hitBy=source
    a.hp=Math.max(0,a.hp-damage)
    this.event('hit',{a,source,damage})
    // Sharper bots sidestep when they are being shot at.
    if(a.seat && !a.seat.human && a.hp>0) {
      const skill=this.teams[a.team].level
      if(skill && a.grounded && this.time>a.dashAt && this.random()<[0,.05,.13][skill]) {
        const yaw=direction(source,a)+(this.random()<.5?1.57:-1.57)
        this.dash(a,Math.cos(yaw),Math.sin(yaw))
      }
    }
    if(!a.hp && a.kind!=='clock') this.kill(a,source)
  }
  botRent(t,s) {
    const foe=this.teams[1-t.id]
    const wantBreaker=(t.reinforced || t.lastWave || foe.pads.some(p=>!p.unit)) &&
      !t.seats.some(m=>m.unit?.kind==='breaker')
    const kind=foe.lastWave && s.pay>=40?'sweeper':wantBreaker && s.pay>=60?'breaker':'runner'
    // Step out at the held relay closest to the enemy unless it is being fought over.
    const open=this.relays.filter(r=>r.owner===t.id && !r.contested)
    const at=open.length && this.random()<.6?open[Math.floor(this.random()*open.length)].i:null
    this.deploy(kind,s,at)
    if(t.level>0) {
      this.upgrade('plating',s)
      this.upgrade('drive',s)
    }
  }
  command(t) {
    if(!t.id && this.commanding) return
    const other=this.teams[1-t.id]
    const count=team=>team.active.filter(a=>(a.seat||a.wave) && a.x*team.sign>0).length
    if(!t.override && t.truck) {
      t.next=count(t)>count(other) || this.relays[0].owner===t.id || t.escort?.target===t.truck?'engine':'safe'
    }
    if(t.level===2 && t.truck?.phase && t.truck.route==='engine' && t.escort?.target!==t.truck) {
      this.escort(t.truck,t)
    }
    if(t.invaded && t.budget>=150) {
      const pad=t.pads.findIndex(p=>!p.unit)
      if(pad>=0) this.build(pad,t,false)
    }
    const reserve=t.pads.some(p=>!p.unit)?150:0
    if(t.budget>=100+reserve && !t.reinforced) {
      if(t.level || this.waveId%2===0) this.reinforce(t)
    }
  }
  assign(t) {
    const foe=this.teams[1-t.id],home=t.clock
    const underFire=t.attackUntil>this.time
    const threats=foe.active.filter(a=>(a.seat||a.wave) && dist(a,home)<(underFire?80:46))
    if(threats.length) t.invaded=true
    const bots=t.active.filter(a=>a.seat && !a.seat.human)
    const busy=new Set()
    const give=(a,job,goal)=>{a.job=job;a.goal=goal;busy.add(a)}
    const idle=()=>bots.filter(a=>!busy.has(a))
    // Everyone near a clock under fire helps. Otherwise send as many as came.
    if(threats.length) {
      const help=bots.slice().sort((a,b)=>dist(a,home)-dist(b,home))
      const need=underFire?Math.max(2,help.filter(a=>dist(a,home)<100).length):Math.min(2,Math.ceil(threats.length/3))
      for(const a of help.slice(0,need)) give(a,'defend',nearest(threats,a))
    }
    const guard=t.escort?.seat.unit
    if(guard && !busy.has(guard)) give(guard,'escort',t.escort.target)
    const truck=foe.truck
    // Give the pilot first crack at the opening truck before diverting a wingman.
    if((t.id || this.time>26) && t.level>0 && truck?.phase && truck.route==='engine') {
      const hunter=nearest(idle(),truck,b=>b.kind==='runner')
      if(hunter) give(hunter,'hunt',truck)
    }
    // Relays: hold on to a post already taken up, then send whoever is closest.
    let posts=[1,2,2][t.level]
    // With the shield down, taking a relay back is the best defence there is.
    if(t.level && this.exposed(t.id) && this.time<SHIFT) posts++
    const wanted=this.relays.filter(r=>r.owner!==t.id || r.contested)
    for(const a of idle()) if(posts && a.job==='relay' && wanted.includes(a.goal)) {
      give(a,'relay',a.goal)
      posts--
    }
    for(const r of wanted) if(posts && ![...busy].some(a=>a.goal===r)) {
      let best=null,d=Infinity
      for(const a of idle()) {
        const s=travel(a,r)+(a.kind==='breaker'?60:0)
        if(s<d) {d=s;best=a}
      }
      if(best) {give(best,'relay',r);posts--}
    }
    const wave=t.active.filter(a=>a.wave)
    for(const a of idle()) {
      a.job='push'
      a.goal=nearest(wave,a)
      while(a.trail?.length && (a.x-a.trail[0].x)*t.sign>-4) a.trail.shift()
    }
    // A short detour for repairs or power is worth it unless the clock is falling.
    for(const a of bots) {
      a.errand=null
      if(a.job==='defend' && underFire) continue
      const hurt=a.hp/a.max
      for(const p of this.pickups) {
        if(p.ready>this.time || p.kind==='repair' && hurt>.55) continue
        const reach=p.kind==='repair'?hurt<.35?55:30:p.kind==='overcharge'?36:14
        if(Math.hypot(p.x-a.x,p.z-a.z)<reach && travel(a,p)<reach) {a.errand=p;break}
      }
    }
  }
  move(a,x,z,pace=1) {
    const dx=x-a.x,dz=z-a.z
    const length=Math.hypot(dx,dz)
    if(length<.05) return
    if(!a.grounded) pace*=a.fly?.3:.85
    const factor=Math.min(a.speed*pace*DT/length,1)
    a.x+=dx*factor
    a.z+=dz*factor
  }
  jump(a) {
    if(!a.grounded || !a.leap) return
    a.vy=a.leap
    a.grounded=false
    this.event('jump',{a})
  }
  dash(a,dx,dz) {
    if(this.time<a.dashAt || !a.dash) return
    a.burst={x:dx*a.dash,z:dz*a.dash,until:this.time+.17}
    a.dashAt=this.time+1.4
    this.event('dash',{a})
  }
  shove(a,from,force,lift) {
    const d=dist(from,a)||1
    a.push={x:(a.x-from.x)/d*force,z:(a.z-from.z)/d*force}
    if(lift && a.seat) {a.vy=Math.max(a.vy,lift);a.grounded=false}
  }
  // Follow the shared route map toward a point. Returns the step being walked to.
  steer(a,goal,pace=1) {
    if(!a.grounded) {
      // Keep carrying toward the landing when stepping off a ledge.
      if(a.step && !a.fly) this.move(a,a.step.x,a.step.z,pace)
      return
    }
    if(this.time<a.jink) {
      this.move(a,a.x+a.side.x*5,a.z+a.side.z*5)
      return
    }
    const y=goal.y??0
    if(!a.step || this.ticks>=a.think || dist(a,a.step)<1) {
      a.think=this.ticks+9
      a.step=null
      const near=dist(a,goal)<16 && Math.abs(a.y-y)<4
      if(near && clear(a.x,a.z,a.y,goal.x,goal.z,y,.9)) a.step={x:goal.x,z:goal.z}
      else {
        const here=locate(a.x,a.z,a.y),there=locate(goal.x,goal.z,y)
        if(!here||!there) a.step={x:goal.x,z:goal.z}
        else {
          const f=field(there.id)
          let id=here.id
          // Cut corners as far ahead as the ground allows.
          for(let k=0;k<6;k++) {
            const l=next(id,f)
            if(!l || f[l.to]>=f[id]) break
            if(l.kind===PAD || l.kind===DROP) {
              if(k===0) a.step=l.kind===PAD?l.pad:{...nodes[l.to],drop:true}
              break
            }
            const n=nodes[l.to]
            if(k && !clear(a.x,a.z,a.y,n.x,n.z,n.y,.9)) break
            a.step=n
            id=l.to
          }
          a.step??=nodes[here.id]
        }
      }
    }
    a.drop=!!a.step.drop
    if(!a.mark || this.time-a.mark.time>.9) {
      if(a.mark && this.time-a.mark.time<1.2 && dist(a,a.mark)<.9 && dist(a,goal)>3) {
        // Wedged on something. Hop and slide off sideways.
        const yaw=direction(a,a.step)+(this.random()<.5?1.2:-1.2)
        a.side={x:Math.cos(yaw),z:Math.sin(yaw)}
        a.jink=this.time+.45
        this.jump(a)
      }
      a.mark={x:a.x,z:a.z,time:this.time}
    }
    this.move(a,a.step.x,a.step.z,pace)
    return a.step
  }
  // Aiming and hit detection share world-space vertical cylinders and the map.
  // Lengths are measured along the ground.
  aim(yaw,pitch,friendly=false,range=300) {
    const a=this.player.unit
    if(!a) return null
    const dx=Math.cos(yaw),dz=Math.sin(yaw),slope=Math.tan(pitch),h=a.y+eye(a)
    let closest=map.ray(a.x,h,a.z,dx,slope,dz,range),target=null
    const check=(b,block)=>{
      const x=b.x-a.x,z=b.z-a.z
      const along=x*dx+z*dz
      const off=x*dz-z*dx
      const r=b.radius+(block?0:.1)
      if(Math.abs(off)>r || along+r<0) return
      const half=Math.sqrt(r*r-off*off)
      let near=Math.max(0,along-half),far=along+half
      if(Math.abs(slope)>.0001) {
        const lo=(b.y-h)/slope,hi=(b.y+b.height-h)/slope
        near=Math.max(near,Math.min(lo,hi))
        far=Math.min(far,Math.max(lo,hi))
      } else if(h>b.y+b.height+.05 || h<b.y) return
      if(near>far || near>=closest) return
      closest=near
      target=block?null:b
    }
    for(const b of this.entities) {
      if(b.hp<=0 || b.safe || b===a || (friendly?b.team!==0:b.team!==1)) continue
      if(!friendly || b.wave || b.kind==='harvester') check(b,false)
    }
    for(const b of this.cover) if(b!==this.teams[1].clock) check(b,true)
    return {target,length:closest}
  }
  shoot(a,target,x,y,z) {
    a.cool+=a.period
    a.shotAt=this.time
    a.shield=0
    const from={x:a.x,y:a.y+eye(a),z:a.z}
    const to={x,y,z}
    if(a.kind==='sweeper') {
      const length=Math.hypot(dist(a,to),to.y-from.y)
      const span=.12+length/34
      this.shells.push({from,to,source:a,elapsed:0,span})
    } else if(target) this.hit(target,a,a.damage)
    this.event('shot',{a,from,to})
  }
  human(a,input) {
    const {yaw=0,pitch=0,forward=0,right=0,fire=false,jump=false,dash=false}=input
    a.yaw=yaw
    const dx=forward*Math.cos(yaw)-right*Math.sin(yaw)
    const dz=forward*Math.sin(yaw)+right*Math.cos(yaw)
    if(dx||dz) this.move(a,a.x+dx,a.z+dz)
    if(jump) this.jump(a)
    if(dash) {
      const length=Math.hypot(dx,dz)
      if(length) this.dash(a,dx/length,dz/length)
      else this.dash(a,Math.cos(yaw),Math.sin(yaw))
    }
    if(!fire || a.cool>0) return
    const h=a.y+eye(a)
    const {target,length}=this.aim(yaw,pitch,false,a.range)
    this.shoot(a,target,a.x+length*Math.cos(yaw),h+Math.tan(pitch)*length,a.z+length*Math.sin(yaw))
  }
  projectiles() {
    for(let i=this.shells.length-1;i>=0;i--) {
      const shell=this.shells[i]
      shell.elapsed+=DT
      if(shell.elapsed<shell.span) continue
      const {to,source}=shell
      this.shells.splice(i,1)
      this.event('blast',{to,source})
      const gap=b=>Math.hypot(Math.max(0,dist(b,to)-b.radius),Math.max(0,to.y-b.y-b.height,b.y-to.y))
      for(const b of this.teams[1-source.team].active) if(b.hp>0 && gap(b)<3.7) {
        this.hit(b,source,source.damage)
        if(b.hp>0 && b.speed && b.kind!=='harvester' && !(b.shield>this.time)) this.shove(b,to,b.wave?4:9,b.seat?5:0)
      }
      // A blast at your own feet throws you clear without hurting you.
      if(source.hp>0 && !source.safe && gap(source)<2.6) this.shove(source,to,9,13)
    }
  }
  botShoot(a,b,t) {
    a.yaw=direction(a,b)
    if(a.cool>0) return
    const d=dist(a,b)
    const mobile=b.seat || b.wave
    const lead=a.kind==='sweeper'?d/34*[.1,.5,.85][t.level]:0
    let x=b.x+b.vx*lead,z=b.z+b.vz*lead,y=b.y+Math.min(eye(b),2)
    let target=b
    if(a.seat && mobile) {
      const evade=Math.min(1,Math.abs(b.vz*Math.cos(a.yaw)-b.vx*Math.sin(a.yaw))/7)
      const chance=[.36,.58,.68][t.level] - evade*.25 + (d<7?.12:0) - Math.max(0,d-20)*.011 - (b.grounded?0:.12)
      if(this.random()>chance) {
        const miss=(this.random()<.5?-1:1)*(a.kind==='sweeper'?4.7:1.8)
        x-=Math.sin(a.yaw)*miss
        z+=Math.cos(a.yaw)*miss
        target=null
      }
    }
    this.shoot(a,target,x,y,z)
  }
  strike(t) {
    const a=t.clock
    a.cool=Math.max(0,a.cool-DT)
    if(a.cool>0 || a.hp<=0 || this.exposed(t.id)) return
    const target=nearest(this.teams[1-t.id].active,a,b=>(b.seat||b.wave) && !(b.shield>this.time) &&
      dist(a,b)-a.radius<GUARD.reach && this.sight(a,b))
    a.heat=target && target===a.mark?a.heat+1:0
    a.mark=target
    if(!target) return
    a.cool=GUARD.period
    a.shotAt=this.time
    const yaw=direction(a,target)
    this.hit(target,a,(GUARD.damage+GUARD.heat*a.heat)*[.6,1,1][t.level])
    this.event('strike',{a,target,from:{x:a.x+Math.cos(yaw)*a.radius,y:GUARD.height,z:a.z+Math.sin(yaw)*a.radius},
      to:{x:target.x,y:target.y+target.height*.6,z:target.z}})
  }
  // Walls, pillars and floors all hide a target.
  sight(a,b) {
    const from={x:a.x,y:a.y+eye(a),z:a.z},to={x:b.x,y:b.y+Math.min(b.height*.7,3),z:b.z}
    for(const o of this.cover) if(o!==b && o!==a && blocked(from,to,o)) return false
    return map.sees(from,to)
  }
  pick(a,enemies) {
    let target=null,best=Infinity
    const minion=a.kind==='minion',turret=a.kind==='turret',breaker=a.kind==='breaker'
    for(const b of enemies) {
      if(b.hp<=0 || ((minion || a.job==='push') && b.kind==='harvester')) continue
      const d=dist(a,b)-b.radius
      if(d>a.range || minion && Math.abs(b.y-a.y)>4) continue
      let priority=0
      if(minion) priority=b.wave?0:b.seat?1:b.kind==='turret'?2:3
      else if(!turret) {
        if(a.job==='hunt' && a.goal===b) priority=-2
        else if(a.job==='push' && ((b.kind==='clock' && d<18) || (breaker && b.kind==='turret'))) priority=-1
        else if(b.kind==='harvester') priority=3
        else if(b.seat || b.wave) priority=0
        else priority=1
      }
      const score=priority*70+d
      if(score<best && this.sight(a,b)) { target=b; best=score }
    }
    return target
  }
  bot(a,t,enemies) {
    // Looking around is the costly part, so units take turns at ten times a second.
    if(this.ticks%6===a.id%6 || a.target?.hp<=0 || a.target?.safe) a.target=this.pick(a,enemies)
    const target=a.target
    const breaker=a.kind==='breaker'
    if(target) this.botShoot(a,target,t)
    if(a.kind==='turret') return
    if(a.kind==='minion') {
      if(!target) {
        a.yaw=t.id?Math.PI:0
        this.move(a,106*t.sign,a.lane)
      }
      return
    }
    const goal=a.goal && (a.goal.hp===undefined || a.goal.hp>0)?a.goal:null
    let spot={x:(breaker?95:80)*t.sign,z:a.lane,y:0}
    if(a.errand) spot=a.errand
    else if(a.job==='relay' && goal) {
      if(apart(a,goal)<goal.radius*.7) {
        // Hold the ring and keep moving inside it.
        const s=this.time*.8+a.strafe
        this.move(a,goal.x+Math.cos(s)*3.6,goal.z+Math.sin(s)*3.6,.55)
        if(!target) a.yaw=s+1.6
        return
      }
      spot={x:goal.x+Math.cos(a.strafe)*2.6,z:goal.z+Math.sin(a.strafe)*2.6,y:goal.y}
    } else if(a.job==='defend' && goal) spot=goal
    else if(a.job==='hunt' && goal) {
      spot={x:goal.x-t.sign*9,z:goal.z+4,y:goal.y}
      if(target===goal) {this.drift(a,target,.5);return}
    } else if(a.job==='escort' && goal) spot={x:goal.x+t.sign*2.6,z:goal.z+(goal.z<-20?3.4:-2.6),y:goal.y}
    else if(a.trail?.length) spot=a.trail[0]
    else if(goal && (goal.x-a.x)*t.sign>-9) spot={x:goal.x+t.sign*(breaker?1:-1.25),z:a.lane,y:0}
    else if(!goal && this.waveIn<9 && a.x*t.sign<-40) spot={x:-64*t.sign,z:a.lane,y:0}
    if(breaker && a.job==='push' && !a.errand && !this.exposed(1-t.id) && spot.x*t.sign>STAGE) spot={x:STAGE*t.sign,z:a.lane,y:0}
    if(target) {
      const close=dist(a,target)-target.radius
      if(a.job==='push' && breaker && close>3 && (target.kind!=='clock' || this.exposed(1-t.id))) {
        if(target.kind==='clock') spot={x:95*t.sign,z:a.lane,y:0}
        else if(target.kind!=='turret' || target.y<1) spot=target
      } else if(!a.errand && close<a.range*.5 && (a.job==='push'||!goal||dist(a,goal)<6||target===goal)) {
        this.drift(a,target,breaker?.12:.42)
        return
      }
    }
    if(dist(a,spot)<.6 && Math.abs(a.y-(spot.y??0))<2) return
    const step=this.steer(a,spot)
    if(!target && step) a.yaw=direction(a,step)
  }
  // Circle a target while shooting at it.
  drift(a,target,pace) {
    const yaw=direction(a,target)+Math.PI/2,s=Math.sin(this.time*2.1+a.strafe)
    this.move(a,a.x+Math.cos(yaw)*s*4,a.z+Math.sin(yaw)*s*4,pace)
    if(this.teams[a.team].level===2 && a.grounded && this.random()<.006) this.jump(a)
  }
  advance(a,act) {
    a.cool=Math.max(-DT,a.cool-DT)
    const x=a.x,y=a.y,z=a.z
    if(a.fly) {a.x+=a.fly.vx*DT;a.z+=a.fly.vz*DT}
    act()
    if(!a.speed) return
    if(a.burst) {
      a.x+=a.burst.x*DT;a.z+=a.burst.z*DT
      if(this.time>=a.burst.until) a.burst=null
    }
    if(a.push) {
      a.x+=a.push.x*DT;a.z+=a.push.z*DT
      a.push.x*=.92;a.push.z*=.92
      if(Math.hypot(a.push.x,a.push.z)<.4) a.push=null
    }
    const belt=a.grounded && a.seat && map.belt(a)
    if(belt) a.x+=belt.vx*DT
    for(const b of this.cover) separate(a,b,1)
    for(const b of this.entities) {
      if(a===b || b.safe || b.hp<=0 || b.kind==='clock') continue
      separate(a,b,b.speed && b.kind!=='harvester'?.28:1)
    }
    map.collide(a)
    a.x=clamp(a.x,-map.bounds.x+a.radius,map.bounds.x-a.radius)
    a.z=clamp(a.z,-map.bounds.z+a.radius,map.bounds.z+1-a.radius)
    // Bots and crawlers won't step off a ledge unless their route says so.
    if(!a.seat?.human && !a.drop && !a.push && !a.fly) {
      const least=a.grounded?a.y-.8:VOID
      if(map.floor(a.x,a.z,a.y)<least) {
        if(map.floor(a.x,z,a.y)>=least) a.z=z
        else if(map.floor(x,a.z,a.y)>=least) a.x=x
        else {a.x=x;a.z=z;a.burst=null}
      }
    }
    this.vertical(a)
    a.vx=(a.x-x)/DT
    a.vz=(a.z-z)/DT
    if(a.grounded && Math.abs(a.y-y)<.8) a.walk+=Math.hypot(a.x-x,a.z-z)
    if(a.y<VOID && a.hp>0) this.fall(a)
  }
  vertical(a) {
    if(a.grounded) {
      const h=map.floor(a.x,a.z,a.y)
      if(h>=a.y-STEP-.1) {a.y=h;a.vy=0}
      else a.grounded=false
    }
    if(a.grounded) {
      if(a.seat) for(const p of map.pads)
        if(Math.abs(p.y-a.y)<.4 && Math.hypot(p.x-a.x,p.z-a.z)<1.5) {
          const {vx,vy,vz}=map.arc(p)
          Object.assign(a,{x:p.x,z:p.z,vy,fly:{vx,vz},grounded:false,burst:null,push:null,drop:false,step:null})
          this.event('pad',{a})
        }
      return
    }
    a.vy=Math.max(-36,a.vy-GRAVITY*DT)
    a.y+=a.vy*DT
    if(a.vy>0) {
      const lid=map.ceiling(a)
      if(a.y+a.height>lid) {a.y=lid-a.height;a.vy=0}
      return
    }
    const h=map.floor(a.x,a.z,a.y)
    if(a.y<=h) {
      this.event('land',{a,speed:-a.vy})
      Object.assign(a,{y:h,vy:0,grounded:true,fly:null,drop:false,step:null})
    }
  }
  fall(a) {
    const helped=a.hitBy && this.time-a.hitAt<6?a.hitBy:null
    a.hp=0
    this.kill(a,helped,true)
  }
  // Rings fill for whichever shift has more weight inside.
  capture() {
    for(const r of this.relays) {
      let day=0,night=0
      for(const t of this.teams) for(const a of t.active) {
        if(a.hp<=0 || !(a.seat||a.wave) || Math.abs(a.y-r.y)>2.6 || dist(a,r)>r.radius) continue
        if(a.team) night+=a.wave?.3:1
        else day+=a.wave?.3:1
      }
      r.contested=day>0 && night>0
      r.day=day;r.night=night
      const net=day-night
      if(net) {
        const rate=Math.sign(net)*(.5+.5*Math.min(Math.abs(net),2.5))
        const before=r.control
        r.control=clamp(before+rate*DT/CAPTURE,-1,1)
        if(before*r.control<=0 && before && r.owner!==null && (r.owner===0)===(net<0)) {
          this.event('relay',{r,id:r.owner,what:'lost'})
          r.owner=null
        }
        const id=net>0?0:1
        if(Math.abs(r.control)===1 && r.owner!==id) {
          r.owner=id
          this.event('relay',{r,id,what:'taken'})
          const p=this.player.unit
          for(const a of this.teams[id].active) if(a.seat && dist(a,r)<=r.radius && Math.abs(a.y-r.y)<2.6) a.seat.pay+=10
          if(!id && p && !p.safe && dist(p,r)<=r.radius && Math.abs(p.y-r.y)<2.6) this.stats.relays++
        }
      } else if(!day && !night) {
        // Left alone, a ring settles back to its owner.
        const rest=r.owner===null?0:r.owner?-1:1
        r.control+=clamp(rest-r.control,-DT/CAPTURE*.4,DT/CAPTURE*.4)
      }
    }
    // Every held relay turns in salvage each second.
    if(this.ticks%60===0) for(const r of this.relays) if(r.owner!==null) this.turnIn(this.teams[r.owner],SALVAGE.relay)
  }
  collect() {
    for(const p of this.pickups) {
      if(p.ready>this.time) continue
      for(const t of this.teams) for(const a of t.active) {
        if(!a.seat || a.hp<=0 || Math.abs(a.y-p.y)>1.6 || dist(a,p)>1.7) continue
        if(p.kind==='repair') {
          if(a.hp>=a.max) continue
          a.hp=Math.min(a.max,a.hp+boosts.heal)
        } else if(p.kind==='scrap') a.seat.pay+=boosts.pay
        else a.power=this.time+boosts.seconds
        p.ready=this.time+repairs[p.kind]
        this.event('pickup',{a,p})
        break
      }
    }
  }
  // Last tick's positions let the renderer blend between steps.
  remember() {
    for(const a of this.entities) {a.px=a.x;a.py=a.y;a.pz=a.z}
  }
  step(input={}) {
    if(this.winner!==null || !this.started) return
    this.time=++this.ticks*DT
    this.remember()
    this.waveIn-=DT
    // Rentals are chosen against the last visible wave. The opening purchase
    // can't preemptively counter a reinforcement neither team has seen yet.
    for(const t of this.teams) {
      for(const s of t.seats) {
        s.wait=Math.max(0,s.wait-DT)
        if(!s.human && !s.unit && !s.wait) this.botRent(t,s)
      }
    }
    if(this.waveIn<.00001) this.wave()
    for(const t of this.teams) {
      t.active=this.entities.filter(a=>a.team===t.id && a.hp>0 && !a.safe)
    }
    for(const t of this.teams) {
      if(this.ticks%20===1) {
        this.assign(t)
        this.command(t)
      }
      this.truckStep(t)
    }
    this.projectiles()
    // Alternate initiative so identical squads don't always favor the same side.
    for(let i=0;i<2;i++) {
      const t=this.teams[(this.ticks+i)%2], enemies=this.teams[1-t.id].active
      for(const a of t.active) {
        if(a.hp<=0 || !a.range) continue
        this.advance(a,()=>a.seat?.human?this.human(a,input):this.bot(a,t,enemies))
      }
    }
    for(const t of this.teams) this.strike(t)
    this.capture()
    for(const t of this.teams) {
      const open=this.exposed(t.id)
      if(open!==t.open) {t.open=open;this.event('shield',{id:t.id,open})}
    }
    this.collect()
    this.entities=this.entities.filter(a=>a.hp>0 || a.kind==='clock')
    if(this.ticks===SHIFT/DT) this.event('whistle')
    if(this.time>SHIFT) for(const t of this.teams) t.clock.hp=Math.max(0,t.clock.hp-5*DT)
    const [day,night]=this.teams
    const broken=day.clock.hp<.00001 || night.clock.hp<.00001,met=Math.max(day.scrap,night.scrap)>=QUOTA
    if(broken || met || this.time>=900) {
      const tied=met&&!broken || Math.abs(day.clock.hp-night.clock.hp)<.00001
      this.winner=tied?(night.scrap>day.scrap?1:0):Number(night.clock.hp>day.clock.hp)
      this.how=broken?this.time>SHIFT?'time':'clock':met?'quota':'time'
      this.event('end',{loser:this.teams[1-this.winner].clock})
    }
  }
}
function separate(a,b,strength) {
  const dx=a.x-b.x,dz=a.z-b.z,r=a.radius+b.radius
  if(Math.abs(dx)>=r || Math.abs(dz)>=r) return
  if(a.y>=b.y+b.height || a.y+a.height<=b.y) return
  const length=Math.hypot(dx,dz)
  if(length>=r) return
  const delta=(r-length)*strength
  a.x+=length?dx/length*delta:delta
  a.z+=length?dz/length*delta:0
}
function blocked(a,b,o) {
  if(Math.min(a.z,b.z)>o.z+o.radius || Math.max(a.z,b.z)<o.z-o.radius) return false
  if(Math.min(a.x,b.x)>o.x+o.radius || Math.max(a.x,b.x)<o.x-o.radius) return false
  const dx=b.x-a.x,dz=b.z-a.z
  const u=clamp(((o.x-a.x)*dx+(o.z-a.z)*dz)/(dx*dx+dz*dz||1),0,1)
  const y=a.y+(b.y-a.y)*u
  if(y>o.y+o.height || y<o.y) return false
  return (a.x+dx*u-o.x)**2+(a.z+dz*u-o.z)**2<o.radius**2
}
