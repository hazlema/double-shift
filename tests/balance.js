import {Match,nearest,levels,summary,dist,apart,CLOCK} from '../src/game.js'
import {objective,station} from '../src/objective.js'
import {drive} from './helpers.js'

// A scripted player with a wandering aim. It uses the same objectives, floor
// route, costs, sight lines and weapon cooldowns as a person at the keyboard.
export class Pilot {
  constructor(g,style='push') {
    this.g=g
    this.style=style
    this.plan=null
  }
  shop() {
    const {g,style}=this,p=g.player,a=p.unit
    const kind=style==='runner'?'runner':p.pay>=60?'breaker':'runner'
    // The forward relay is the closest one held to Night's gate.
    const at=g.relays.find(r=>r.owner===0 && !r.contested)?.i??null
    if(!a && !p.wait) g.deploy(kind,p,at)
    else if(a && a.kind==='runner' && kind!=='runner' && p.pay>=60 && ['buy','relay'].includes(station(g))) g.deploy(kind)
    if(p.unit && p.pay>=(style==='runner'?50:110)) g.upgrade(p.plating?'drive':'plating')
    const t=g.teams[0]
    if(style==='idle') return
    // Keep the rampart guns up first, then pay for bigger waves.
    const gap=t.pads.findIndex(q=>!q.unit)
    if(gap>=0 && gap<2) g.build(gap)
    else if(t.budget>=100) g.reinforce()
  }
  input() {
    const {g,style}=this,p=g.player
    if(g.ticks%10===0) this.shop()
    const a=p.unit
    if(!a||style==='idle') return {}
    if(g.ticks%10===0||!this.goal) {
      this.goal=objective(g).target
      const foes=g.entities.filter(b=>b.team===1 && b.hp>0 && !b.safe && dist(a,b)-b.radius<a.range+6 && g.sight(a,b))
      const clock=g.teams[1].clock
      this.target=a.kind==='breaker' && foes.includes(clock)&&dist(a,clock)-clock.radius<a.range?clock:nearest(foes,a)
    }
    const {goal}=this,target=this.target?.hp>0?this.target:null
    const input=drive(a,goal,target,g.ticks%140===0)
    // Hold the ring once inside it, and stop short of a clock.
    const held=!goal.kind && goal.radius===7 && apart(a,goal)<4 || goal.kind && dist(a,goal)-goal.radius<a.range*.8 && target===goal
    if(held) {
      input.forward=Math.sin(g.time*1.7)*.5
      input.right=Math.cos(g.time*2.3)
    }
    if(target) {
      const spread=.035+.6/(dist(a,target)+6)
      input.yaw+=Math.sin(g.time*2.9+g.time*g.time*.13)*spread
      input.fire=dist(a,target)-target.radius<a.range
      input.dash=a.hp/a.max<.5 && g.ticks%90===0
    }
    return input
  }
}
export function play(level,seed,style='push') {
  const g=new Match(level,seed),pilot=new Pilot(g,style)
  g.deploy('runner')
  let first=0,falls=0
  while(g.winner===null) {
    g.step(pilot.input())
    for(const e of g.events) {
      if(e.type==='kill' && e.fell) falls++
      if(e.type==='hit' && e.a.kind==='clock' && !first) first=Math.floor(g.time)
    }
    g.events.length=0
  }
  const [day,night]=g.teams
  return {level:levels[level],seed,style,time:Math.round(g.time),win:g.winner===0,day:Math.ceil(day.clock.hp),night:Math.ceil(night.clock.hp),first,falls,...g.stats,...summary(g)}
}
if(import.meta.main) {
  const rows=[],only=process.env.LEVEL
  for(const style of process.argv.slice(2).length?process.argv.slice(2):['push','runner','idle']) {
    for(const level of only?[Number(only)]:[0,1,2]) for(let seed=1;seed<=Number(process.env.N||4);seed++)
      rows.push(play(level,seed,style))
  }
  console.table(rows)
  console.log('Clock health at the start:',CLOCK)
}
