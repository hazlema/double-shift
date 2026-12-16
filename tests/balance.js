import {Match,nearest,levels,summary,eye,direction,dist} from '../src/game.js'

// Scripted player uses normal movement, sight-lines, costs and weapon cooldowns.
function pilot(g,style) {
  const p=g.player
  if(!p.unit && !p.wait) {
    const rental=style==='runner'?'runner':p.pay>=60?'breaker':p.pay>=40?'sweeper':'runner'
    g.deploy(rental)
    if(p.pay>=50) g.upgrade(p.plating?'drive':'plating')
  }
  const a=p.unit
  if(!a || style==='idle') return {}
  const foe=g.teams[1]
  let target=nearest(g.entities,a,b=>b.team===1 && b.kind!=='harvester')
  if(a.kind==='breaker' && a.x>27) target=foe.clock
  const yaw=direction(a,target), d=dist(a,target)
  const pitch=Math.atan2(eye(target)-eye(a),d)
  const walk=Math.atan2(-a.z,40-a.x)
  return {yaw,pitch,forward:Math.cos(walk-yaw),right:Math.sin(walk-yaw),fire:d-target.radius<a.range}
}
export function play(level,seed,style='push',trace=false) {
  const g=new Match(level,seed)
  g.started=true
  let deaths=0, first=0
  while(g.winner===null) {
    g.step(pilot(g,style))
    for(const e of g.events) {
      if(e.type==='kill' && e.a.seat?.human) deaths++
      if(e.type==='hit' && e.a.kind==='clock' && !first) first=Math.floor(g.time)
      if(trace && e.type==='wave') console.log(Math.round(g.time),g.teams.map(t=>[Math.round(t.clock.hp),t.budget,t.pads.filter(p=>p.unit).length,t.scrap,t.lastWave,t.seats.map(s=>s.unit?.kind[0]??'-').join('')]))
    }
    g.events.length=0
  }
  return {level:levels[level],seed,style,time:Math.round(g.time),win:g.winner===0,first,deaths,...g.stats,...summary(g)}
}
if(import.meta.main) {
  const rows=[]
  for(const style of process.argv.slice(2).length?process.argv.slice(2):['push','runner','idle']) {
    for(const level of [0,1,2]) for(let seed=1;seed<=Number(process.env.N||4);seed++)
      rows.push(play(level,seed,style,process.env.TRACE))
  }
  console.table(rows)
}
