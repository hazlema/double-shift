import { direction, dist, eye } from '../src/game.js'
import { locate, field, next, clear, nodes, PAD } from '../src/nav.js'

// Walk the way a person would: along the floor arrows, looking anywhere.
export function heading(a,goal) {
  const y=goal.y??0
  if(dist(a,goal)<14 && Math.abs(a.y-y)<3 && clear(a.x,a.z,a.y,goal.x,goal.z,y,.8)) return direction(a,goal)
  const from=locate(a.x,a.z,a.y),to=locate(goal.x,goal.z,y)
  if(!from||!to) return direction(a,goal)
  const f=field(to.id)
  let id=from.id,step=nodes[id]
  for(let i=0;i<5;i++) {
    const l=next(id,f)
    if(!l||f[l.to]>=f[id]) break
    const n=l.kind===PAD?l.pad:nodes[l.to]
    if(i && !clear(a.x,a.z,a.y,n.x,n.z,n.y,.8)) break
    step=n
    if(l.kind) break
    id=l.to
  }
  return direction(a,step)
}
// Input that walks toward `goal` while aiming at `target`.
export function drive(a,goal,target=null,jump=false) {
  const walk=heading(a,goal),yaw=target?direction(a,target):walk
  const pitch=target?Math.atan2(target.y+Math.min(eye(target),2)-a.y-eye(a),dist(a,target)):0
  return {yaw,pitch,forward:Math.cos(walk-yaw),right:Math.sin(walk-yaw),jump}
}
