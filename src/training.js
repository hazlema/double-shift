import { Match, DT, direction, apart } from './game.js'
import { SHOP } from './objective.js'

// An untimed rehearsal using the live movement, hit tests, pay and purchases.
// No autonomous commander, hostile fire, respawns or persistent match records.
const steps=['intercept','relay','orders','rent','breach']
const start={x:-36,y:-6,z:-33}
export class Training extends Match {
  constructor(level) {
    super(level)
    this.lesson='intercept'
    const truck=this.teams[1].truck
    // Parked beside the pile, in plain view from the haul road.
    Object.assign(truck,{load:.85,z:-32})
    super.deploy('runner')
    this.restart()
    this.player.unit.yaw=direction(this.player.unit,truck)
  }
  // No shields in practice. The breach is about the Breaker.
  exposed() { return true }
  // Which of the five steps the banner shows.
  get lessonStep() {
    const key={salvage:'intercept',shop:'orders',orders:this.teams[0].reinforced?'rent':'orders'}[this.lesson]||this.lesson
    return steps.indexOf(key)+1
  }
  restart() {
    Object.assign(this.player.unit,this.lesson==='breach'?{x:60,y:0,z:0}:start,
      {vx:0,vy:0,vz:0,grounded:true,fly:null,burst:null,push:null})
  }
  // Practice has no deaths. A fall puts you back at the start of the step.
  fall(a) {
    if(a===this.player.unit) this.restart()
  }
  enterTerminal() {
    if(this.lesson!=='shop' || apart(this.player.unit,this.relays[0])>=SHOP) return false
    this.lesson='orders'
    this.shelter()
    return true
  }
  deploy(kind) {
    const [day,night]=this.teams
    if(this.lesson!=='orders' || !day.reinforced || kind!=='breaker') return false
    if(!super.deploy(kind)) return false
    this.lesson='breach'
    this.restart()
    this.player.unit.yaw=0
    this.player.unit.shield=0
    night.clock.hp=320
    this.waveId=1
    this.launch(day,68)
    return true
  }
  hit(a,source,damage) {
    if(this.lesson==='intercept' && a===this.teams[1].truck ||
       this.lesson==='breach' && a===this.teams[1].clock) super.hit(a,source,damage)
  }
  step(input={}) {
    if(this.winner!==null || this.lesson==='orders') return
    this.time=++this.ticks*DT
    this.remember()
    const p=this.player.unit,[day,night]=this.teams
    if(this.lesson==='salvage') {
      if(this.time>=this.returnAt) this.lesson='relay'
      return
    }
    this.advance(p,()=>this.human(p,input))
    if(this.lesson==='intercept' && !night.truck) {
      this.lesson='salvage'
      this.entities=this.entities.filter(a=>a.hp>0)
      p.vx=p.vz=0
      this.returnAt=this.time+1.8
    }
    if(this.lesson==='relay') {
      day.active=[p];night.active=[]
      this.capture()
      if(this.relays[0].owner===0) this.lesson='shop'
    }
    if(this.lesson==='breach') {
      // The squad holds the flanks. Only the trainee can finish the clock.
      for(const a of this.entities) if(a.wave)
        this.advance(a,()=>this.move(a,86+(a.lane>0?1:0),a.lane*2.4))
      if(!night.clock.hp) {
        this.winner=0
        this.event('end',{loser:night.clock})
      }
    }
  }
}
