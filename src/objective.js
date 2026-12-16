import {dist, direction, terminal, routes, haulValue, units} from './game.js'

// One primary waypoint. Keep the same choices and ranges in training and live play.
export function objective(g) {
  const a=g.player.unit,[day,night]=g.teams,truck=night.truck
  if(g.lesson==='salvage') return {title:'Haul stopped', detail:`You denied Night ${night.lastLoss} credits and earned ${units.harvester.bounty} pay.`}
  if(!g.lesson && day.attackUntil>g.time && day.clock.hp<700) {
    return {target:day.clock,title:'Defend your clock',detail:'Clear the purple units at Day base.',protect:true}
  }
  if(g.lesson==='return' || (!g.lesson && a.kind==='runner' && g.player.pay>=units.breaker.rent &&
    (!truck || g.time-a.wreckAt<32) && a.x<18)) {
    return {target:terminal,title:'Return to the buy terminal',detail:'You have enough pay for a Breaker. Follow the orange marker.',shop:true}
  }
  if(a.kind==='runner' && truck && (a.x<20 || dist(truck,a)<25 && truck.phase)) {
    const amount=haulValue(truck)||routes[night.next].budget
    return {target:truck,title:'Wreck the Night harvester',
      detail:`Deny Night ${amount} for defenses. Earn ${truck.bounty} pay.`}
  }
  if(!g.lesson && a.kind==='breaker' && a.x < -14 && g.waveId &&
    !g.entities.some(u=>u.wave && !u.team && u.x>a.x-6 && u.x<a.x+20)) {
    return {target:night.clock,title:'Cover Day until your wave arrives',hold:true,
      detail:`${day.reinforced?'Eight':'Four'} allies leave in ${Math.ceil(g.waveIn)} s. Push with them to the Night clock.`}
  }
  return {target:night.clock,title:'Destroy the Night clock',
    detail:g.lesson?'Follow the orange squad. Finish the damaged clock.':
      a.kind==='breaker'?'Follow your wave. Get within 8 m for double damage.':
      a.kind==='sweeper'?'Clear purple squads so your wave can reach the clock.':
      'Push with your wave. A Breaker costs 60 pay.'}
}

export function guidance(g,goal,aim,shot) {
  const {target,shop,protect}=goal,a=g.player.unit
  if(!target) return 'Next · Return to Day base'
  if(shop && dist(a,target)<3.45) return 'Press E to open the terminal'
  if(protect) return 'Keep attackers away from the orange clock'
  const delta=direction(a,target)-a.yaw
  if(Math.cos(delta)<.82 && shot!==target) return 'Turn '+(Math.sin(delta)>0?'right':'left')+' with the mouse'
  if(shop) return 'Hold W or right mouse to approach'
  if(goal.hold) return 'Stay near your base and clear purple units'
  const more=Math.ceil(dist(a,target)-target.radius-a.range)
  if(more>0) return `Move ${more} m closer · Hold W or right mouse`
  if(shot===target) return target.kind==='harvester'?'Stop here · Hold left mouse to fire':'Hold left mouse to fire'
  if(aim===target) return 'Move closer · Hold W or right mouse'
  if(shot) return 'Clear the path or strafe with A / D'
  return 'Move the mouse to aim at the marker'
}
