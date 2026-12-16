import { Match, DT, direction, dist, terminal } from './game.js'

// An untimed rehearsal using the live movement, hit tests, pay and purchases.
// No autonomous commander, hostile fire, respawns or persistent match records.
export class Training extends Match {
  constructor(level) {
    super(level)
    this.lesson='intercept'
    const truck=this.teams[1].truck
    truck.load=.85
    super.deploy('runner')
    this.player.unit.yaw=direction(this.player.unit,truck)
  }
  enterTerminal() {
    if(this.lesson!=='return' || dist(this.player.unit,terminal)>=3.45) return false
    this.lesson='orders'
    this.shelter()
    return true
  }
  deploy(kind) {
    const [day,night]=this.teams
    if(this.lesson!=='orders' || !day.reinforced || kind!=='breaker') return false
    if(!super.deploy(kind)) return false
    this.lesson='breach'
    Object.assign(this.player.unit,{x:8,z:0,yaw:0})
    night.clock.hp=320
    this.waveId=1
    this.launch(day,14)
    return true
  }
  hit(a,source,damage) {
    if(this.lesson==='intercept' && a===this.teams[1].truck ||
       this.lesson==='breach' && a===this.teams[1].clock) super.hit(a,source,damage)
  }
  step(input={}) {
    if(this.winner!==null || this.lesson==='orders') return
    this.time=++this.ticks*DT
    const p=this.player.unit,night=this.teams[1]
    if(this.lesson==='salvage') {
      if(this.time>=this.returnAt) this.lesson='return'
      return
    }
    this.advance(p,()=>this.human(p,input))
    if(this.lesson==='intercept' && !night.truck) {
      this.lesson='salvage'
      this.entities=this.entities.filter(a=>a.hp>0)
      p.vx=p.vz=0
      this.returnAt=this.time+1.8
    }
    if(this.lesson==='breach') {
      // The squad holds the flanks. Only the trainee can finish the clock.
      for(const a of this.entities) if(a.wave)
        this.advance(a,()=>this.move(a,33+(a.lane>0?1:0),a.lane*1.9))
      if(!night.clock.hp) {
        this.winner=0
        this.event('end',{loser:night.clock})
      }
    }
  }
}
