// The Drydock. One list of boxes and ramps drives collision, sight lines, bot
// navigation, the minimap and the visible geometry. Coordinates are X along the
// deck (Day at -X), Y up and Z across. Everything is mirrored across X=0.
export const STEP=.65, VOID=-26, GRAVITY=23
export const bounds={x:122,z:60}

// A ramp is a box whose top slopes from y0 at one X end to y1 at the other.
function box(x0,x1,z0,z1,y0,y1,skin='wall',extra={}) { return {x0,x1,z0,z1,y0,y1,skin,...extra} }
function ramp(x0,x1,z0,z1,base,low,high,skin='tread') {
  return box(x0,x1,z0,z1,base,Math.max(low,high),skin,{low,high})
}
const crate=(x,z,w,d,h,y=0,tint=0)=>box(x-w/2,x+w/2,z-d/2,z+d/2,y,y+h,'crate',{tint})
const rail=(x0,x1,z0,z1,y=0)=>box(x0,x1,z0,z1,y,y+1.15,'rail')

// Pieces on Day's half. `mirror` makes Night's copy.
const half=[
  // Floors. Thick slabs double as the walls of the pit.
  box(-122,-72,-46,46,-5,0,'deck'),
  box(-72,-18,-14,14,-9,0,'deck'),
  box(-72,-58,-57,-14,-9,0,'deck'),
  box(-72,-18,14,56,-7,0,'yard'),
  box(-58,-14,-57,-52,-9,0,'tread'),
  ramp(-58,-38,-42,-28,-9,0,-6,'pit'),
  // Slag bridge from the lane to the north ledge, high enough for a truck.
  box(-36,-31,-52,-14,-.8,0,'tread'),
  // High Line: ramp, landing, sniper gallery and the run to the crane.
  ramp(-62,-40,36,41,0,0,8),
  box(-40,-30,36,52,7.3,8,'tread'),
  box(-66,-40,46,51,7.3,8,'tread'),
  box(-30,-14,44,51,7.3,8,'tread'),
  // Base ramparts and the ramps up to them.
  box(-83,-74,10,26,0,5,'wall',{top:'tread'}),
  box(-83,-74,-26,-10,0,5,'wall',{top:'tread'}),
  ramp(-97,-83,19,25,0,0,5),
  ramp(-97,-83,-25,-19,0,0,5),
  // Front wall. Gate on the lane, one opening to the pit and one to the yard.
  box(-74,-72,9,28,0,5.5,'wall'),
  box(-74,-72,-28,-9,0,5.5,'wall'),
  box(-74,-72,42,46,0,8,'wall'),
  box(-74,-72,-46,-42,0,8,'wall'),
  box(-75,-71,-10.4,-8.6,0,10,'wall',{team:true}),
  box(-75,-71,8.6,10.4,0,10,'wall',{team:true}),
  box(-74.6,-71.4,-10.4,10.4,10,11.6,'wall',{team:true}),
  // Outer walls of the base.
  box(-122,-120.5,-46,46,0,4,'wall'),
  box(-120.5,-74,45,46,0,2.6,'wall'),
  box(-120.5,-74,-46,-45,0,2.6,'wall'),
  // Walls dividing the lane from the yard.
  box(-69,-55,14,15.4,0,4.6,'hull'),
  box(-45,-29,14,15.4,0,4.6,'hull'),
  // Curb above the pit. Jump it, or use a gap.
  box(-70,-54,-14,-13.4,0,.95,'wall'),
  box(-48,-39,-14,-13.4,0,.95,'wall'),
  box(-28,-22,-14,-13.4,0,.95,'wall'),
  // Lane cover. Crawlers keep to the middle nine metres.
  crate(-59,-10,6,2.5,2.7,0,1),
  crate(-46,-8.6,1.3,4,1.3,0,3),
  crate(-31.5,-9.4,6,2.5,2.7,0,2),
  crate(-51,7,6,2.5,2.7,0,4),
  crate(-36,7.2,1.3,3.4,1.3,0,3),
  crate(-24,6.9,2.5,2.5,2.7,0,1),
  // Pit cover and the columns under the lane.
  crate(-45,-20,6,2.5,2.7,-6,2),
  crate(-28,-24,2.5,6,2.7,-6,5),
  crate(-18,-20,6,2.5,2.7,-6,1),
  crate(-18,-17.3,2.6,2.6,1.35,-6,3),
  crate(-37,-49.4,6,2.5,2.7,-6,4),
  crate(-24,-43.6,6,2.5,2.7,-6,5),
  crate(-24,-46.4,6,2.5,2.7,-6,2),
  box(-54,-51,-16.6,-14,-6,0,'hull'),
  box(-41,-38,-16.6,-14,-6,0,'hull'),
  box(-13,-10,-16.6,-14,-6,-1.2,'hull'),
  // Yard maze.
  crate(-60,21.5,2.4,2.4,1.35,0,3),
  crate(-61,28,6,2.5,2.7,0,1),
  crate(-52,20.5,2.5,6,2.7,0,2),
  crate(-51,29.5,6,2.5,2.7,0,5),
  crate(-51,29.5,6,2.5,2.7,2.7,4),
  crate(-41,20.4,6,2.5,2.7,0,4),
  crate(-42,30,2.5,6,2.7,0,1),
  crate(-31,24.5,2.5,6,2.7,0,2),
  crate(-31,24.5,2.5,6,2.7,2.7,1),
  crate(-31.8,20,2.4,2.4,1.35,0,3),
  crate(-24.5,20.2,6,2.5,2.7,0,5),
  crate(-55,50,6,2.5,2.7,0,2),
  crate(-46,54,6,2.5,2.7,0,1),
  crate(-24,54,2.5,2.5,2.7,0,4),
  // Pillars beneath the High Line.
  box(-39.6,-38,42,43.6,0,7.3,'hull'),
  box(-32,-30.4,50,51.6,0,7.3,'hull'),
  box(-65,-63.4,48,49.6,0,7.3,'hull'),
  box(-19,-18,47,48.4,0,7.3,'hull'),
  // Rails along the drops where a fall would only be annoying.
  rail(-72,-14,-57,-56.7),
  rail(-14.3,-14,-57,-52),
  rail(-72,-18,55.7,56),
  rail(-66,-40,50.7,51,8),
  rail(-66,-65.7,46,51,8),
  rail(-40,-30.3,51.7,52,8),
  rail(-30.3,-14,50.7,51,8),
  rail(-122,-121.7,-46,46,4),
]
// Pieces that already span both halves.
const middle=[
  box(-58,58,-52,-14,-10,-6,'pit'),
  box(-18,-9.5,-7,7,-1.2,0,'tread'),
  box(9.5,18,-7,7,-1.2,0,'tread'),
  box(-9.5,9.5,-12,12,-1.2,0,'deck'),
  box(-3.5,3.5,-14,25,-7,-6,'tread'),
  box(-18,18,26.5,33.5,-1.2,0,'tread'),
  box(-14,14,37,54,7,8,'deck'),
  // Crane tower and its nest.
  box(-3,3,54,60,-7,14.4,'hull'),
  box(-6,6,53,61,14.4,15,'tread'),
  rail(-6,6,60.7,61,15),
  rail(-14,-6.2,53.7,54,8),
  rail(6.2,14,53.7,54,8),
  rail(-14,14,-52,-51.7,-6),
]
const mirror=s=>{
  const m={...s,x0:-s.x1,x1:-s.x0,side:1}
  if('low' in s) {m.low=s.high;m.high=s.low}
  return m
}
export const solids=[...middle.map(s=>({...s,side:-1})),...half.map(s=>({...s,side:0})),...half.map(mirror)]
for(const s of solids) if('low' in s) s.slope=(s.high-s.low)/(s.x1-s.x0)

export const top=(s,x)=>s.slope===undefined?s.y1:s.low+s.slope*(Math.max(s.x0,Math.min(s.x1,x))-s.x0)

export const engine={x:0,y:-6,z:-45.4,radius:6,height:12}
export const pile={x:0,y:-6,z:-36.4,radius:2.6,height:2.2}
// Team points are given for Day. `flip` turns them into Night's.
export const base={
  clock:{x:-106,z:0}, door:{x:-97.4,z:0}, terminal:{x:-92,z:12.6},
  depot:{x:-101,z:-33}, spawns:[0,-3.4,3.4,-6.8,6.8].map(z=>({x:-90,z})),
  pads:[{x:-76.2,y:5,z:-14.5},{x:-76.2,y:5,z:14.5},{x:-64,y:0,z:-20},{x:-65,y:0,z:35}],
  piles:{safe:{x:-66.5,z:-41},engine:{x:-6.4,z:-35}},
  scrap:{x:-65,z:-47.5},
  roads:{
    safe:[{x:-101,z:-33},{x:-76,z:-35},{x:-66.5,z:-41}],
    engine:[{x:-101,z:-33},{x:-76,z:-35},{x:-58,z:-35},{x:-38,z:-35},{x:-6.4,z:-35}],
  },
}
export const flip=(p,team)=>team?{...p,x:-p.x}:p
export const relays=[
  {name:'Engine',x:0,y:-6,z:-23.5,radius:7},
  {name:'Midspan',x:0,y:0,z:0,radius:7},
  {name:'Crane',x:0,y:8,z:45,radius:7},
]
const both=list=>list.flatMap(p=>[p,{...p,x:-p.x,...(p.to?{to:{...p.to,x:-p.to.x}}:{})}])
// Launch pads. `apex` is the height of the arc.
export const pads=[
  ...both([
    {x:-23,y:-6,z:-29.5,to:{x:-25.5,y:0,z:-8},apex:5},
    {x:-52,y:-6,z:-24,to:{x:-52,y:0,z:-8.6},apex:5},
    {x:-23,y:0,z:39,to:{x:-20,y:8,z:47.4},apex:12},
    {x:-10.8,y:8,z:50.4,to:{x:-3,y:15,z:56.8},apex:19},
    {x:-86,y:0,z:6.4,to:{x:-79,y:5,z:13},apex:9},
  ]),
  {x:0,y:-6,z:22.6,to:{x:0,y:0,z:30},apex:4.6},
]
// Express belts carry units out from each base, on that base's right-hand side.
export const belts=[
  {x0:-70,x1:-19,z0:9.6,z1:13.2,y:0,vx:6.5,team:0},
  {x0:19,x1:70,z0:-13.2,z1:-9.6,y:0,vx:-6.5,team:1},
]
export const pickups=[
  ...both([
    {kind:'repair',x:-57,y:0,z:-54.5},
    {kind:'repair',x:-34,y:-6,z:-18},
    {kind:'repair',x:-37,y:0,z:25},
    {kind:'repair',x:-62.5,y:8,z:48.5},
    {kind:'repair',x:-22,y:0,z:-11},
    {kind:'scrap',x:-55,y:-6,z:-49},
    {kind:'scrap',x:-16,y:0,z:-54.5},
  ]),
  {kind:'scrap',x:0,y:15,z:58.4},
  {kind:'overcharge',x:0,y:-6,z:6},
]
// Round obstacles share one list with the boxes everywhere it matters.
export const pillars=[engine,pile,...relays.map(r=>({x:r.x,y:r.y,z:r.z,radius:.6,height:4.2,relay:r}))]

// Broad phase: every solid within reach of an 8 m tile.
const TILE=8, cols=Math.ceil(bounds.x*2/TILE)+2, rows=Math.ceil(bounds.z*2/TILE)+2
const tiles=Array.from({length:cols*rows},()=>[])
const tile=(x,z)=>{
  const i=Math.floor((x+bounds.x)/TILE)+1,j=Math.floor((z+bounds.z)/TILE)+1
  return i<0||j<0||i>=cols||j>=rows?null:tiles[j*cols+i]
}
for(let j=0;j<rows;j++) for(let i=0;i<cols;i++) {
  const x=(i-1)*TILE-bounds.x,z=(j-1)*TILE-bounds.z
  tiles[j*cols+i]=solids.filter(s=>s.x1>x-2.5&&s.x0<x+TILE+2.5&&s.z1>z-2.5&&s.z0<z+TILE+2.5)
}
const none=[]
export const near=(x,z)=>tile(x,z)||none

// Highest surface a foot at this height can rest on. A small foot radius lets
// units stand at the very lip of a platform.
export function floor(x,z,y=Infinity,foot=.3) {
  let best=-Infinity
  for(const s of near(x,z)) {
    if(x<s.x0-foot||x>s.x1+foot||z<s.z0-foot||z>s.z1+foot) continue
    const h=top(s,x)
    if(h>best && h<=y+STEP) best=h
  }
  return best
}
// Push a standing cylinder out of any wall it overlaps. Returns true on contact.
export function collide(a) {
  let touched=false
  const r=a.radius
  for(const s of near(a.x,a.z)) {
    if(s.y0>=a.y+a.height) continue
    const px=Math.max(s.x0,Math.min(s.x1,a.x)),pz=Math.max(s.z0,Math.min(s.z1,a.z))
    if(top(s,px)<=a.y+STEP) continue
    const dx=a.x-px,dz=a.z-pz,d2=dx*dx+dz*dz
    if(d2>=r*r) continue
    touched=true
    if(d2>1e-9) {
      const d=Math.sqrt(d2),push=(r-d)/d
      a.x+=dx*push
      a.z+=dz*push
    } else {
      // Centre is inside. Leave through the closest face.
      const exits=[a.x-s.x0,s.x1-a.x,a.z-s.z0,s.z1-a.z]
      const i=exits.indexOf(Math.min(...exits))
      if(i===0) a.x=s.x0-r
      else if(i===1) a.x=s.x1+r
      else if(i===2) a.z=s.z0-r
      else a.z=s.z1+r
    }
  }
  return touched
}
export function ceiling(a) {
  let best=Infinity
  for(const s of near(a.x,a.z))
    if(s.y0>a.y+a.height*.5 && s.y0<best && a.x>s.x0-.3&&a.x<s.x1+.3&&a.z>s.z0-.3&&a.z<s.z1+.3) best=s.y0
  return best
}
// Distance along a unit ray to the first box or ramp, capped at `length`.
// Baking passes a short `list` of what is close by.
export function ray(ox,oy,oz,dx,dy,dz,length,list=solids) {
  let best=length
  for(let i=0;i<list.length;i++) {
    const s=list[i]
    let near=0,far=best,a,b
    if(dx>1e-9||dx<-1e-9) {
      a=(s.x0-ox)/dx;b=(s.x1-ox)/dx
      if(a>b) {const t=a;a=b;b=t}
      if(a>near) near=a
      if(b<far) far=b
    } else if(ox<s.x0||ox>s.x1) continue
    if(near>=far) continue
    if(dz>1e-9||dz<-1e-9) {
      a=(s.z0-oz)/dz;b=(s.z1-oz)/dz
      if(a>b) {const t=a;a=b;b=t}
      if(a>near) near=a
      if(b<far) far=b
    } else if(oz<s.z0||oz>s.z1) continue
    if(near>=far) continue
    if(dy>1e-9||dy<-1e-9) {
      a=(s.y0-oy)/dy;b=(s.y1-oy)/dy
      if(a>b) {const t=a;a=b;b=t}
      if(a>near) near=a
      if(b<far) far=b
    } else if(oy<s.y0||oy>s.y1) continue
    if(near>=far) continue
    if(s.slope!==undefined) {
      // Clip against the sloped top. Inside means below it.
      const over=oy-(s.low+s.slope*(ox-s.x0)),rate=dy-s.slope*dx
      if(rate>1e-9) far=Math.min(far,-over/rate)
      else if(rate<-1e-9) near=Math.max(near,-over/rate)
      else if(over>0) continue
      if(near>=far) continue
    }
    best=near
  }
  return best
}
// Can a shot travel between two points without meeting the map?
export function sees(a,b,slack=.05) {
  const dx=b.x-a.x,dy=b.y-a.y,dz=b.z-a.z,length=Math.hypot(dx,dy,dz)
  if(length<slack) return true
  return ray(a.x,a.y,a.z,dx/length,dy/length,dz/length,length)>=length-slack
}
export function belt(a) {
  for(const b of belts) if(a.x>b.x0&&a.x<b.x1&&a.z>b.z0&&a.z<b.z1&&Math.abs(a.y-b.y)<.2) return b
  return null
}
// Initial velocity for a pad's arc.
export function arc(pad) {
  const up=Math.sqrt(2*GRAVITY*(pad.apex-pad.y)),fall=Math.sqrt(2*(pad.apex-pad.to.y)/GRAVITY)
  const time=up/GRAVITY+fall
  return {vx:(pad.to.x-pad.x)/time,vz:(pad.to.z-pad.z)/time,vy:up,time}
}
