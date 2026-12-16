// The simulation runs at a fixed rate. Positions use X along the deck, Z across it.
export const DT = 1 / 60, WAVE = 45, SHIFT = 600, CLOCK = 1500
export const units = {
  runner:    { hp:100, speed:8.8, radius:.64, height:2.45, range:25, period:.15, damage:5, rent:0, bounty:25, share:5 },
  sweeper:   { hp:150, speed:5.8, radius:.91, height:2.15, range:21, period:1, damage:40, rent:40, bounty:25, share:5 },
  breaker:   { hp:300, speed:4.8, radius:1, height:3.05, range:8, period:.55, damage:32, rent:60, bounty:25, share:5 },
  minion:    { hp:40, speed:4.8, radius:.55, height:1.36, range:8, period:.5, damage:5, bounty:5, share:0 },
  turret:    { hp:220, speed:0, radius:1.6, height:2.85, range:18.5, period:.25, damage:6, bounty:30, share:10 },
  harvester: { hp:400, speed:4.8, radius:1.85, height:2.65, bounty:40, share:10 },
  clock:     { hp:CLOCK, speed:0, radius:3.6, height:11.4 },
}
export const routes = {
  safe: { budget:55, pay:10, load:25 },
  engine: { budget:210, pay:25, load:44 }
}
export const levels = ['Easy','Normal','Hard']
export const grades = ['D','C','B','A','S']
export const engine = {x:0,z:-10,radius:3.1,height:6}
export const terminal = {x:-36,z:5.6,radius:1.25,height:2.9}
export const door = {x:-36,z:0}
export const clamp = (v,min,max) => Math.max(min,Math.min(max,v))
export const dist = (a,b) => Math.hypot(b.x-a.x,b.z-a.z)
export const direction = (a,b) => Math.atan2(b.z-a.z,b.x-a.x)
export const eye = a => a.height * .82
export const stride = a => a.kind==='runner'?2.46:a.kind==='breaker'?2.12:1.94
export const haulValue = truck => truck?.phase ? routes[truck.route].budget : 0
export function nearest(list,pt,filter=()=>true) {
  let best=null, d=Infinity
  for (const a of list) if (a.hp>0 && filter(a)) {
    const r=(pt.x-a.x)**2+(pt.z-a.z)**2
    if (r<d) { d=r; best=a }
  }
  return best
}
export function summary(g) {
  const win=g.winner===0, {kills,damage,hauls,turretKills}=g.stats
  const field=kills>=10 || damage>=CLOCK/4, orders=hauls>=5 || turretKills>=5
  return {win,field,orders,grade:grades[(win?2:0)+field+orders]}
}

function makeTeam(id,level) {
  const sign=id===0?1:-1
  return { id,level,sign,budget:150,scrap:0,next:'safe',override:false,escort:null,
    seats:(id===0?['You','Rivet','Gasket']:['Cinder','Hex','Sprocket']).map((name,i)=>({
      name,team:id,i,pay:50,plating:false,drive:false,unit:null,wait:0,human:!id&&!i
    })),
    pads:[-6.8,6.8].map(z=>({x:-30*sign,z,unit:null})),
    piles:{safe:{x:-26*sign,z:-10},engine:{x:-3.4*sign,z:-5.4}},
    depot:{x:-36*sign,z:-11}, truckWait:0,reinforced:false,lastWave:false,invaded:false,
    attackUntil:0, truck:null, lastLoss:0
  }
}

export class Match {
  constructor(difficulty=1,seed=Math.random()*2**32) {
    this.seed=seed>>>0
    this.difficulty=difficulty
    this.teams=[makeTeam(0,1),makeTeam(1,difficulty)]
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
    this.cover=[engine,terminal,{...terminal,x:36}]
    for (const t of this.teams) {
      t.clock=this.add(t,'clock',-40*t.sign,0)
      this.cover.push(t.clock)
      // Night gambles on the exposed Engine pile for its first payday.
      if(t.id) t.next='engine'
      this.truckSpawn(t)
      if(t.id) Object.assign(t.truck,t.piles.engine,{phase:'load',yaw:2.1})
    }
  }
  random() {
    this.seed=(Math.imul(this.seed,1664525)+1013904223)>>>0
    return this.seed/4294967296
  }
  event(type,data={}) { this.events.push({type,...data}) }
  add(team,kind,x,z,extra={}) {
    const spec=units[kind]
    const a={id:this.nextId++,team:team.id,kind,x,z,yaw:team.id?Math.PI:0,
      ...spec,max:spec.hp,wreckAt:-Infinity,hitAt:-10,shotAt:-10,cool:0,vx:0,vz:0,walk:0,...extra}
    this.entities.push(a)
    return a
  }
  cost(kind,seat=this.player) { return seat.unit?.kind===kind?0:units[kind].rent }
  deploy(kind,seat=this.player) {
    const cost=this.cost(kind,seat)
    if (seat.wait>0 || cost>seat.pay || this.winner!==null) return false
    this.started=true
    const old=seat.unit, team=this.teams[seat.team]
    if (old?.kind===kind) {
      old.safe=false
      return true
    }
    seat.pay-=cost
    const fraction=old ? old.hp/old.max : 1
    if (old) old.hp=0
    const a=this.add(team,kind,old?.x??-34*team.sign,old?.z??[0,-4.2,4.2][seat.i],{seat})
    if(seat.plating) a.max=a.hp=Math.ceil(a.hp*1.25)
    if(seat.drive) a.speed*=1.22
    if(old) a.hp=a.max*fraction
    if(!seat.human) {
      const skill=team.level
      a.cool=.3+this.random()*.4
      a.speed*=[.82,1,1.08][skill]
      a.lane=[0,-3.5,3.5][seat.i]+this.random()*1.4-.7
      a.strafe=this.random()*6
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
    pad.unit=this.add(t,'turret',pad.x,pad.z,{pad,manual,cool:.45})
    this.event('build',{a:pad.unit})
    return true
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
  launch(t,x=-29) {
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
    t.truck=this.add(t,'harvester',t.depot.x,t.depot.z,{load:0,phase:null,route:t.next,delay:1.5})
  }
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
    }
    const pile=t.piles[a.route], config=routes[a.route]
    if(a.phase==='load') {
      a.load=Math.min(1,a.load+DT/config.load)
      if(a.load===1) a.phase='home'
      return
    }
    const home=a.phase==='home'
    const dest=home?t.depot:pile
    a.yaw=direction(a,dest)
    const length=dist(a,dest)
    if(length>a.speed*DT) {
      a.x+=Math.cos(a.yaw)*a.speed*DT
      a.z+=Math.sin(a.yaw)*a.speed*DT
      a.walk+=a.speed*DT
    } else if(home) {
      t.budget+=config.budget
      t.scrap+=config.budget
      for (const s of t.seats) s.pay+=config.pay
      if(t.escort?.target===a) t.escort=null
      if(!t.id && a.ordered) this.stats.hauls++
      this.event('delivery',{id:t.id,route:a.route,...config})
      a.phase=null
      a.load=0
      a.delay=2
    } else a.phase='load'
  }
  stats={kills:0,damage:0,wrecks:0,denied:0,hauls:0,turretKills:0}
  kill(a,source) {
    const t=this.teams[a.team], other=this.teams[source.team]
    this.event('kill',{a,source})
    if(a.seat) {
      a.seat.wait=a.seat.human?5:6
      a.seat.unit=null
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
    if(source.kind==='turret') {
      other.budget+=a.bounty
      if(!other.id && source.manual) this.stats.turretKills++
    } else if(source.seat) {
      if(source.seat.human) {
        if(a.seat) this.stats.kills++
        if(a.kind==='harvester') {
          source.wreckAt=this.time
          this.stats.wrecks++
          this.stats.denied+=t.lastLoss
        }
      }
      for(const s of other.seats) s.pay+=s===source.seat?a.bounty:a.share
    }
  }
  hit(a,source,damage) {
    if(a.hp<=0 || a.safe || source.team===a.team) return
    if(a.kind==='harvester' && source.kind==='runner') damage*=3
    if(a.kind==='turret' || a.kind==='clock') {
      if(source.kind==='breaker') damage*=2
      if(source.kind==='sweeper') damage*=.5
      if(source.kind==='runner') damage*=.6
    }
    if(a.kind==='clock') {
      if(source.seat?.human) this.stats.damage+=Math.min(a.hp,damage)
      this.teams[a.team].attackUntil=this.time+3
    }
    if(a.kind==='harvester' && this.time-a.hitAt>2) this.event('alarm',{a})
    a.hitAt=this.time
    a.hp=Math.max(0,a.hp-damage)
    this.event('hit',{a,source,damage})
    if(!a.hp && a.kind!=='clock') this.kill(a,source)
  }
  botRent(t,s) {
    const foe=this.teams[1-t.id]
    const wantBreaker=(t.reinforced || t.lastWave || foe.pads.some(p=>!p.unit)) &&
      !t.seats.some(m=>m.unit?.kind==='breaker')
    const kind=foe.lastWave && s.pay>=40?'sweeper':wantBreaker && s.pay>=60?'breaker':'runner'
    this.deploy(kind,s)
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
      t.next=count(t)>count(other) || t.escort?.target===t.truck?'engine':'safe'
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
    const foe=this.teams[1-t.id]
    const underFire=t.attackUntil>this.time
    const threats=foe.active.filter(a=>(a.seat||a.wave) && a.x*t.sign<(underFire?-8:-16))
    const threat=nearest(threats,t.clock)
    if(threat) t.invaded=true
    const bots=t.active.filter(a=>a.seat && !a.seat.human)
    const defender=threat && nearest(bots,threat)
    const truck=foe.truck
    // Give the pilot first crack at the opening truck before diverting a wingman.
    const hunter=(t.id || this.time>22) && t.level>0 && truck?.phase && truck.route==='engine' &&
      nearest(bots,truck,b=>b.kind==='runner' && b!==defender && b.seat!==t.escort?.seat)
    const wave=t.active.filter(a=>a.wave)
    for(const a of bots) {
      a.job='push'
      a.goal=null
      if(threat && (a===defender || underFire)) {
        a.job='defend'
        a.goal=threat
      } else if(t.escort?.seat===a.seat) {
        a.job='escort'
        a.goal=t.escort.target
      } else if(a===hunter) {
        a.job='hunt'
        a.goal=truck
      } else a.goal=nearest(wave,a)
    }
  }
  move(a,x,z,pace=1) {
    const dx=x-a.x,dz=z-a.z
    const length=Math.hypot(dx,dz)
    if(length<.05) return
    const factor=Math.min(a.speed*pace*DT/length,1)
    a.x+=dx*factor
    a.z+=dz*factor
  }
  // Aiming and hit detection share world-space vertical cylinders, including cover.
  aim(yaw,pitch,friendly=false,range=Infinity) {
    const a=this.player.unit
    if(!a) return null
    const dx=Math.cos(yaw),dz=Math.sin(yaw),slope=Math.tan(pitch),h=eye(a)
    let closest=range,target=null
    const check=(b,block)=>{
      const x=b.x-a.x,z=b.z-a.z
      const along=x*dx+z*dz
      const off=x*dz-z*dx
      const r=b.radius+(block?0:.1)
      if(Math.abs(off)>r || along+r<0) return
      const half=Math.sqrt(r*r-off*off)
      let near=Math.max(0,along-half),far=along+half
      if(Math.abs(slope)>.0001) {
        const lo=-h/slope,hi=(b.height-h)/slope
        near=Math.max(near,Math.min(lo,hi))
        far=Math.min(far,Math.max(lo,hi))
      } else if(h>b.height+.05) return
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
    const from={x:a.x,y:eye(a),z:a.z}
    const to={x,y,z}
    if(a.kind==='sweeper') {
      const length=dist(a,to)
      const span=.15+length/29
      this.shells.push({from,to,source:a,elapsed:0,span})
    } else if(target) this.hit(target,a,a.damage)
    this.event('shot',{a,from,to})
  }
  human(a,input) {
    const {yaw=0,pitch=0,forward=0,right=0,fire=false}=input
    a.yaw=yaw
    const dx=forward*Math.cos(yaw)-right*Math.sin(yaw)
    const dz=forward*Math.sin(yaw)+right*Math.cos(yaw)
    if(dx||dz) this.move(a,a.x+dx,a.z+dz)
    if(!fire || a.cool>0) return
    const ground=pitch<0?-eye(a)/Math.tan(pitch):Infinity
    const {target,length}=this.aim(yaw,pitch,false,a.range)
    const d=Math.min(length,ground)
    this.shoot(a,target,a.x+d*Math.cos(yaw),eye(a)+Math.tan(pitch)*d,a.z+d*Math.sin(yaw))
  }
  projectiles() {
    for(let i=this.shells.length-1;i>=0;i--) {
      const shell=this.shells[i]
      shell.elapsed+=DT
      if(shell.elapsed<shell.span) continue
      const {to,source}=shell
      this.shells.splice(i,1)
      this.event('blast',{to,source})
      for(const b of this.teams[1-source.team].active) {
        const horizontal=Math.max(0,dist(b,to)-b.radius)
        if(Math.hypot(horizontal,Math.max(0,to.y-b.height))<3.7) this.hit(b,source,source.damage)
      }
    }
  }
  botShoot(a,b,t) {
    a.yaw=direction(a,b)
    if(a.cool>0) return
    const d=dist(a,b)
    const mobile=b.seat || b.wave
    const lead=a.kind==='sweeper'?d/29*[.1,.5,.85][t.level]:0
    let x=b.x+b.vx*lead,z=b.z+b.vz*lead,y=Math.min(eye(b),2)
    let target=b
    if(a.seat && mobile) {
      const evade=Math.min(1,Math.abs(b.vz*Math.cos(a.yaw)-b.vx*Math.sin(a.yaw))/6)
      const chance=[.43,.65,.84][t.level] - evade*.25 + (d<6?.12:0)
      if(this.random()>chance) {
        const miss=(this.random()<.5?-1:1)*(a.kind==='sweeper'?4.7:1.8)
        x-=Math.sin(a.yaw)*miss
        z+=Math.cos(a.yaw)*miss
        target=null
      }
    }
    this.shoot(a,target,x,y,z)
  }
  bot(a,t,enemies) {
    let target=null,best=Infinity
    const minion=a.kind==='minion',turret=a.kind==='turret',breaker=a.kind==='breaker'
    for(const b of enemies) {
      if(b.hp<=0 || ((minion || a.job==='push') && b.kind==='harvester')) continue
      const d=dist(a,b)-b.radius
      if(d>a.range) continue
      let priority=0
      if(minion) priority=b.wave?0:b.seat?1:b.kind==='turret'?2:3
      else if(!turret) {
        if(a.job==='hunt' && a.goal===b) priority=-2
        else if(a.job==='push' && ((b.kind==='clock' && d<14) || (breaker && b.kind==='turret'))) priority=-1
        else if(b.kind==='harvester') priority=3
        else if(b.seat || b.wave) priority=0
        else priority=1
      }
      const score=priority*50+d
      if(score<best && !this.cover.some(o=>o!==b && blocked(a,b,o))) { target=b; best=score }
    }
    if(target) this.botShoot(a,target,t)
    if(turret) return
    if(!target) a.yaw=t.id?Math.PI:0
    if(minion) {
      if(!target) this.move(a,40*t.sign,a.lane)
      return
    }
    const goal=a.goal?.hp>0?a.goal:null
    let x=36*t.sign,z=a.lane
    if(a.job==='defend' && goal) {
      x=goal.x
      z=goal.z
    } else if(a.job==='hunt' && goal) {
      x=goal.x-t.sign*6
      z=goal.z+1
    } else if(a.job==='escort' && goal) {
      x=goal.x+t.sign*1.9
      z=goal.z+(goal.z<0?2.2:-2.2)
    } else if(goal && (goal.x-a.x)*t.sign>-7) {
      x=goal.x+t.sign*(breaker?1:-1.25)
    } else if(!goal && this.waveIn<7 && a.x*t.sign<-12) x=-23*t.sign
    if(target) {
      const close=dist(a,target)-target.radius
      if(a.job==='push' && breaker && close>3) {
        x=target.kind==='turret'?target.x:Math.max(a.x*t.sign,32)*t.sign
        z=target.kind==='turret'?target.z:a.lane
      } else if(close<a.range*.55 && (a.job==='push'||!goal||dist(a,goal)<5||target===goal)) {
        x=a.x
        z=clamp(a.z+Math.sin(this.time*2.7+a.strafe),-10,10)
        this.move(a,x,z,breaker?.12:.3)
        return
      }
    }
    if(!target && dist(a,{x,z})>.2) a.yaw=direction(a,{x,z})
    this.move(a,x,z)
  }
  advance(a,act) {
    a.cool=Math.max(-DT,a.cool-DT)
    const x=a.x,z=a.z
    act()
    if(!a.speed) return
    for(const b of this.cover) separate(a,b,1)
    for(const b of this.entities) {
      if(a===b || b.safe || b.hp<=0 || b.kind==='clock') continue
      separate(a,b,b.speed && b.kind!=='harvester'?.28:1)
    }
    a.x=clamp(a.x,-44+a.radius,44-a.radius)
    a.z=clamp(a.z,-12.8+a.radius,12.8-a.radius)
    a.vx=(a.x-x)/DT
    a.vz=(a.z-z)/DT
    a.walk+=dist(a,{x,z})
  }
  step(input={}) {
    if(this.winner!==null || !this.started) return
    this.time=++this.ticks*DT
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
      if(this.ticks%6===1) {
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
    this.entities=this.entities.filter(a=>a.hp>0 || a.kind==='clock')
    if(this.ticks===SHIFT/DT) this.event('whistle')
    if(this.time>SHIFT) for(const t of this.teams) t.clock.hp=Math.max(0,t.clock.hp-5*DT)
    const [day,night]=this.teams
    if(day.clock.hp<.00001 || night.clock.hp<.00001 || this.time>=900) {
      const tied=Math.abs(day.clock.hp-night.clock.hp)<.00001
      this.winner=tied?(night.scrap>day.scrap?1:0):Number(night.clock.hp>day.clock.hp)
      this.event('end',{loser:this.teams[1-this.winner].clock})
    }
  }
}
function separate(a,b,strength) {
  const dx=a.x-b.x,dz=a.z-b.z,r=a.radius+b.radius
  if(Math.abs(dx)>=r || Math.abs(dz)>=r) return
  const length=Math.hypot(dx,dz)
  if(length>=r) return
  const delta=(r-length)*strength
  a.x+=length?dx/length*delta:delta
  a.z+=length?dz/length*delta:0
}
function blocked(a,b,obstacle) {
  if(Math.min(a.z,b.z)>obstacle.z+obstacle.radius || Math.max(a.z,b.z)<obstacle.z-obstacle.radius) return false
  const dx=b.x-a.x,dz=b.z-a.z
  const u=clamp(((obstacle.x-a.x)*dx+(obstacle.z-a.z)*dz)/(dx*dx+dz*dz),0,1)
  return (a.x+dx*u-obstacle.x)**2+(a.z+dz*u-obstacle.z)**2<obstacle.radius**2
}
