// Walkable points are sampled from the map itself, so editing map.js is enough
// to teach bots a new route. Distance fields are cached per goal and shared by
// every match, because the map never changes.
import { bounds, solids, pillars, base, pads, STEP, GRAVITY, near, floor, top, flip } from './map.js'

const CELL=2, COLS=bounds.x, ROWS=bounds.z, REACH=1.05, TALL=3.2
export const nodes=[], links=[]
const columns=Array.from({length:COLS*ROWS},()=>[])
const cell=(i,j)=>i<0||j<0||i>=COLS||j>=ROWS?null:columns[j*COLS+i]
const col=x=>Math.floor((x+bounds.x)/CELL), row=z=>Math.floor((z+bounds.z)/CELL)

// Permanent obstacles that are not boxes.
const posts=[...pillars,...[0,1].flatMap(t=>[
  {...flip(base.clock,t),y:0,radius:7.2,height:22},
  {...flip(base.terminal,t),y:0,radius:1.25,height:2.9},
  ...base.pads.map(p=>({...flip(p,t),radius:1.6,height:2.85})),
])]
// Is there room for the largest unit to stand here?
export function free(x,z,y,r=REACH,tall=TALL) {
  for(const s of near(x,z)) {
    if(s.y0>=y+tall) continue
    const px=Math.max(s.x0,Math.min(s.x1,x)),pz=Math.max(s.z0,Math.min(s.z1,z))
    if(top(s,px)<=y+STEP) continue
    if((x-px)**2+(z-pz)**2<r*r) return false
  }
  for(const p of posts)
    if(y<p.y+p.height && y+tall>p.y && (x-p.x)**2+(z-p.z)**2<(p.radius+r*.8)**2) return false
  return true
}
const footing=(x,z,y)=>{
  for(const [dx,dz] of [[.8,0],[-.8,0],[0,.8],[0,-.8]]) if(Math.abs(floor(x+dx,z+dz,y,0)-y)>.75) return false
  return true
}
// Walk a straight line in short steps, following the ground.
export function clear(ax,az,ay,bx,bz,by,step=.7) {
  const n=Math.ceil(Math.hypot(bx-ax,bz-az)/step)
  let y=ay
  for(let i=1;i<=n;i++) {
    const x=ax+(bx-ax)*i/n,z=az+(bz-az)*i/n,h=floor(x,z,y,0)
    if(Math.abs(h-y)>STEP||!free(x,z,h)) return false
    y=h
  }
  return Math.abs(y-by)<STEP
}

for(let j=0;j<ROWS;j++) for(let i=0;i<COLS;i++) {
  const x=i*CELL-bounds.x+1,z=j*CELL-bounds.z+1
  const heights=new Set()
  for(const s of near(x,z)) if(x>=s.x0&&x<=s.x1&&z>=s.z0&&z<=s.z1) heights.add(+top(s,x).toFixed(3))
  for(const y of heights) {
    if(pads.some(p=>Math.abs(p.y-y)<1&&Math.hypot(p.x-x,p.z-z)<1.9)) continue
    if(!free(x,z,y)||!footing(x,z,y)) continue
    const n={id:nodes.length,x,z,y}
    nodes.push(n);links.push([])
    columns[j*COLS+i].push(n)
  }
}
export const WALK=0,DROP=1,PAD=2
const link=(a,b,cost,kind,pad)=>links[a.id].push({to:b.id,cost,kind,pad})
for(const a of nodes) {
  const i=col(a.x),j=row(a.z)
  for(let dj=-1;dj<=1;dj++) for(let di=-1;di<=1;di++) if(di||dj)
    for(const b of cell(i+di,j+dj)||[]) if(Math.abs(a.y-b.y)<1.6 && clear(a.x,a.z,a.y,b.x,b.z,b.y))
      link(a,b,Math.hypot(di,dj)*CELL,WALK)
  // Step off a ledge onto the floor below.
  for(const [di,dj] of [[1,0],[-1,0],[0,1],[0,-1]]) for(const reach of [2,3]) {
    const x=a.x+di*CELL*reach,z=a.z+dj*CELL*reach
    if(floor(x,z,a.y,0)>a.y-1) continue
    let open=true
    for(let k=.5;k<=reach&&open;k+=.25) open=free(a.x+di*CELL*k,a.z+dj*CELL*k,a.y,.95)
    if(!open) continue
    const h=floor(x,z,a.y,0)
    const b=(cell(i+di*reach,j+dj*reach)||[]).find(n=>Math.abs(n.y-h)<.1)
    if(!b || a.y-b.y>16) continue
    // Only offer drops the slowest walker can carry across the gap.
    let edge=0
    while(floor(a.x+di*edge,a.z+dj*edge,a.y,0)>a.y-1) edge+=.5
    if(CELL*reach-1-edge<=4.6*Math.sqrt(2*(a.y-b.y)/GRAVITY)) {link(a,b,CELL*reach+(a.y-b.y)*.5,DROP);break}
  }
}
// The closest standing point to a position, or null when it is far off the map.
export function locate(x,z,y,rings=4) {
  const i=col(x),j=row(z)
  let best=null,d=Infinity
  for(let r=0;r<=rings;r++) {
    for(let dj=-r;dj<=r;dj++) for(let di=-r;di<=r;di++) {
      if(Math.max(Math.abs(di),Math.abs(dj))!==r) continue
      for(const n of cell(i+di,j+dj)||[]) {
        const s=(n.x-x)**2+(n.z-z)**2+((n.y-y)*3)**2
        if(s<d) {d=s;best=n}
      }
    }
    if(best && d<(r*CELL)**2) break
  }
  return best
}
for(const p of pads) {
  const to=locate(p.to.x,p.to.z,p.to.y)
  for(const n of nodes) {
    if(Math.abs(n.y-p.y)>.6||Math.hypot(n.x-p.x,n.z-p.z)>3.6) continue
    if(clear(n.x,n.z,n.y,p.x,p.z,p.y)) link(n,to,9,PAD,p)
  }
}
const back=nodes.map(()=>[])
links.forEach((list,from)=>list.forEach(l=>back[l.to].push({from,cost:l.cost})))

const cache=new Map()
export function field(goal) {
  let f=cache.get(goal)
  if(f) {cache.delete(goal);cache.set(goal,f);return f}
  f=new Float32Array(nodes.length).fill(Infinity)
  f[goal]=0
  // Costs are small, so whole-metre buckets keep this close to linear.
  const buckets=[[goal]]
  for(let d=0;d<buckets.length;d++) for(let k=0;k<(buckets[d]?.length||0);k++) {
    const n=buckets[d][k]
    if(f[n]<d-.001) continue
    for(const {from,cost} of back[n]) {
      const c=f[n]+cost
      if(c<f[from]-.001) {f[from]=c;(buckets[Math.floor(c)]??=[]).push(from)}
    }
  }
  if(cache.size>=600) cache.delete(cache.keys().next().value)
  cache.set(goal,f)
  return f
}
export function next(id,f) {
  let best=null,d=Infinity
  for(const l of links[id]) if(f[l.to]+l.cost<d) {d=f[l.to]+l.cost;best=l}
  return best
}
export function travel(from,to) {
  const a=locate(from.x,from.z,from.y??0),b=locate(to.x,to.z,to.y??0)
  return a&&b?field(b.id)[a.id]:Infinity
}
// Points along the route from one place to another, for the floor chevrons.
export function trace(from,to,length=60) {
  const a=locate(from.x,from.z,from.y),b=locate(to.x,to.z,to.y??0),out=[]
  if(!a||!b) return out
  const f=field(b.id)
  if(!Number.isFinite(f[a.id])) return out
  let id=a.id,run=0
  while(id!==b.id && run<length) {
    const l=next(id,f)
    if(!l||f[l.to]>=f[id]) break
    if(l.kind===PAD) {out.push({x:l.pad.x,z:l.pad.z,y:l.pad.y,pad:true});break}
    const n=nodes[l.to]
    out.push({x:n.x,z:n.z,y:n.y,drop:l.kind===DROP})
    run+=l.cost
    id=l.to
  }
  return out
}
