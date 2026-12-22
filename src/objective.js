import {apart, direction, terminal, door, routes, haulValue, units, boosts, WARMUP, GUARD} from './game.js'
import {travel} from './nav.js'

// Somewhere to rent a machine: the base console, or the post of a relay Day holds.
export const SHOP=4.5
export function station(g,a=g.player.unit) {
  if(!a) return null
  if(apart(a,terminal)<3.45) return 'buy'
  if(apart(a,door)<3.6) return 'command'
  return g.relays.some(r=>r.owner===0 && apart(a,r)<SHOP)?'relay':null
}
const closest=(a,list)=>{
  let best=null,d=Infinity
  for(const p of list) {
    const s=travel(a,p)
    if(s<d) {d=s;best=p}
  }
  return {target:best,far:d}
}
const relayName=r=>r.name+' relay'

// One primary waypoint. Keep the same choices and ranges in training and live play.
export function objective(g) {
  const a=g.player.unit,[day,night]=g.teams,truck=night.truck
  if(g.lesson==='salvage') return {title:'Haul stopped', detail:`You denied Night ${night.lastLoss} credits and earned ${units.harvester.bounty} pay.`}
  if(g.lesson==='relay') return {target:g.relays[0],title:'Take the Engine relay',relay:true,
    detail:'Stand in the ring until it turns orange. Space jumps. Shift dashes.'}
  if(g.lesson==='shop') return {target:g.relays[0],title:'Use the relay',shop:true,
    detail:'You can shop at any relay your shift holds, and step out there after a wreck.'}
  if(!g.lesson && day.attackUntil>g.time && day.clock.hp<700) {
    return {target:day.clock,title:'Defend your clock',detail:'Clear the purple units at Day base.',protect:true}
  }
  if(a.kind==='runner' && truck && (g.lesson || truck.phase && truck.route==='engine' && travel(a,truck)<(g.time<30?200:75))) {
    const amount=haulValue(truck)||routes[night.next].budget
    return {target:truck,title:'Wreck the Night harvester',
      detail:`Deny Night ${amount} for defenses. Earn ${truck.bounty} pay.`}
  }
  const shut=!g.exposed(1),early=Math.ceil(WARMUP-g.time)
  if(!g.lesson && a.kind==='runner' && g.player.pay>=units.breaker.rent) {
    const {target,far}=closest(a,[terminal,...g.relays.filter(r=>r.owner===0)])
    if(far<70 && g.held(0)>=g.held(1)) return {target,title:'Rent a Breaker',shop:true,
      detail:shut?`It costs ${units.breaker.rent} of your ${g.player.pay} pay. Have one ready for when the Night shield drops.`:
        `You have ${g.player.pay} pay. A Breaker costs ${units.breaker.rent} and cracks clocks.`}
  }
  // Stay on one relay until it changes hands instead of chasing the closest.
  const open=g.relays.filter(r=>r.owner!==0)
  if(open.length && (shut || !g.lesson && a.kind!=='breaker' && g.held(0)<2)) {
    if(!open.includes(g.wanted)) g.wanted=closest(a,open).target
    const r=g.wanted
    if(r) return {target:r,title:'Take the '+relayName(r),relay:true,
      detail:!shut?'One more keeps the Night shield down while you push.':
        early>0?`Shields hold for ${early} s more. Lead on relays by then to drop Night's.`:
        'Hold more relays than Night to drop their shield and tower.'}
  }
  return {target:night.clock,title:'Destroy the Night clock',
    detail:g.lesson?'Holding relays dropped its shield. Follow the orange squad and finish it.':
      shut?`The shield drops in ${early} s. Wait outside the gate with your crew.`:
      a.kind==='breaker'?'The shield is down. Get within 9 m for double damage.':
      a.kind==='sweeper'?'Clear purple squads so your wave can reach the clock.':
      'Push with your wave. A Breaker costs 60 pay.'}
}

export function guidance(g,goal,aim,shot) {
  const {target,shop,protect,relay}=goal,a=g.player.unit
  if(!target) return 'Next · Take the Engine relay'
  const reach=apart(a,target)
  if(shop && reach<(target===terminal?3.45:SHOP)) return target===terminal?'Press E to open the terminal':'Press E to open the relay'
  if(relay && reach<target.radius) {
    if(target.contested) return 'Clear the purple units out of the ring'
    return `Hold the ring · ${Math.round(Math.max(0,target.control)*100)}%`
  }
  const delta=direction(a,target)-a.yaw,d=Math.hypot(target.x-a.x,target.z-a.z)-target.radius
  if(protect && reach<40) return 'Keep attackers away from the orange clock'
  if(target.kind==='clock' && target.team && !g.exposed(1) && d<GUARD.reach+16) return 'Stay out of the tower\'s ring until the shield drops'
  if(shot===target) return target.kind==='harvester'?'Stop here · Hold left mouse to fire':'Hold left mouse to fire'
  // In the open and nearly in range, talk about aiming. Otherwise about walking.
  if(target.kind && d<a.range+18 && g.sight(a,target)) {
    if(Math.cos(delta)<.82) return 'Turn '+(Math.sin(delta)>0?'right':'left')+' with the mouse'
    const more=Math.ceil(d-a.range)
    if(more>0) return `Move ${more} m closer · Hold W or right mouse`
    if(aim===target) return 'Move closer · Hold W or right mouse'
    if(shot) return 'Clear the path or strafe with A / D'
    return 'Move the mouse to aim at the marker'
  }
  const far=travel(a,target)
  return Number.isFinite(far)?`Follow the yellow arrows · ${Math.max(1,Math.round(far-target.radius))} m`:'Head for the marker'
}
export const powered=(a,time)=>a.power>time?Math.ceil(Math.min(boosts.seconds,a.power-time)):0
