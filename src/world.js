// Turns the map data into scenery. Collision boxes become textured, pre-lit
// geometry here, so a wall you can see is always a wall you can hit.
import * as T from 'three'
import { solids, relays, pads, belts, pickups, engine, pile, base, flip, near, ray, floor, top } from './map.js'
import { GUARD, units } from './game.js'

export const teamColor=['#f6a24c','#bb87f6']
export const textures={}
const surfaces=['deck','tread','wall','crate','hull','pit']
const posters=['day','night','break','relay','lift','wreck']
export async function loadTextures() {
  const loader=new T.TextureLoader()
  const get=async(name,color)=>{
    const t=await loader.loadAsync(window.shiftTextures?.[name]||'./textures/'+name+'.webp')
    t.wrapS=t.wrapT=T.RepeatWrapping
    t.anisotropy=8
    if(color) t.colorSpace=T.SRGBColorSpace
    textures[name]=t
  }
  await Promise.all([
    ...surfaces.flatMap(n=>[get(n,true),get(n+'_n',false)]),
    ...posters.map(n=>get('poster-'+n,true)), get('sky',true),
    document.fonts.load('800 80px "Barlow Condensed"'),
  ])
}

// Metres covered by one repeat of each surface.
const scale={deck:8,tread:4.2,wall:9,crate:3,hull:9,pit:10}
const finish={deck:[.72,.35],tread:[.6,.5],wall:[.78,.3],crate:[.74,.25],hull:[.86,.35],pit:[.93,.08]}
const paints=['#8b8f93','#c9652c','#3d7f8b','#d59b34','#7b8a98','#94423a']
// Which surface a map skin shows on top and on its sides.
const skins={
  deck:['deck','hull'],yard:['deck','hull','#c9bba8'],pit:['pit','hull'],tread:['tread','wall'],
  wall:['tread','wall'],hull:['hull','hull'],crate:['crate','crate'],
}
const lamp=(x,y,z,color,reach,power=1,shape=null)=>({x,y,z,color:new T.Color(color),reach,power,shape})
const pair=(x,...rest)=>[lamp(-x,...rest),lamp(x,...rest)]
const team=(x,y,z,reach,power,shape)=>[lamp(-x,y,z,'#ff9a3c',reach,power,shape),lamp(x,y,z,'#9d5cff',reach,power,shape)]
export const lamps=[
  ...[-1,1].flatMap(s=>[
    ...team(70.4,7.6,9.6*s,24,1.5,'wall'), ...team(88,6,18*s,20,.9), ...team(97,5,30*s,24,1),
    ...team(112,3.2,30*s,26,1.1,'post'), ...pair(46,10.4,14.6*s,'#ffc98a',27,1.25,null),
    ...pair(24,5.4,13*s,'#ffdcae',17,.8,'post'),
  ]),
  ...team(98.5,8,0,30,1.5), ...team(73,9.6,0,18,1.1),
  // Pit: the wreck still burns.
  lamp(0,-1.6,-38.6,'#ff6a1e',38,3.1), ...pair(20,-3.4,-48,'#ff8a3a',22,1.3,'post'),
  ...pair(46,-2.2,-17.2,'#ffb469',20,1.25,'wall'), ...pair(12,-2.8,-17.4,'#ffb469',17,1,'wall'),
  ...pair(55,-1,-48,'#ffa24a',20,1,'post'), ...pair(65,5,-52,'#ffc98a',20,.9,'post'),
  // Underpass.
  lamp(0,-3.4,6,'#ff4028',15,1.7), lamp(0,-3,-10,'#ffb469',11,.7), lamp(0,-3,19,'#ffb469',11,.7),
  // Yard and High Line.
  ...pair(57,6.4,17,'#ffcf94',22,1.25,'wall'), ...pair(37,6.4,17,'#ffcf94',22,1.25,'wall'),
  ...pair(22,5,24,'#cfe6ff',18,1,'post'), ...pair(52,6.6,48.5,'#ffcf94',15,.9),
  ...pair(35,6.6,44,'#ffcf94',14,.9), ...pair(48,3.6,36,'#cfe6ff',15,.7), ...pair(52,11.4,50,'#cfe6ff',15,.8,'post'),
  ...pair(12.6,12,52.6,'#cfe6ff',22,1.25,'post'), lamp(0,6.2,31,'#cfe6ff',16,.7), ...pair(5,18,59.6,'#ffe0b0',12,.8,'post'),
  ...pair(7.5,4.6,11,'#cfe6ff',17,1,'post'), ...pair(7.5,4.6,-11,'#cfe6ff',17,1,'post'),
]

// Scenery outside the playable area: the torn flanks of the ship.
function flanks() {
  const out=[]
  let seed=91
  const rand=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}
  for(const side of [-1,1]) for(const half of [-1,1]) for(let i=0;i<9;i++) {
    const x=half*(27+i*10.6),h=-2+rand()*7+(i>5?3:0),z=side*(63.4+rand())
    out.push({x0:x-5.3,x1:x+5.3,z0:z-.5,z1:z+.5,y0:-17-rand()*6,y1:h,skin:'hull'})
  }
  // Broken decks hanging below both halves.
  for(const half of [-1,1]) for(let i=0;i<7;i++) {
    const x=half*(24+i*14),w=5+rand()*4
    out.push({x0:x-w,x1:x+w,z0:-30+rand()*20,z1:12+rand()*30,y0:-15-rand()*5,y1:-12-rand()*2,skin:'hull'})
  }
  return out
}

// Collects quads for one surface.
class Batch {
  pos=[];normal=[];uv=[];color=[];glow=[];index=[]
}
const inside=(x,y,z,skip)=>near(x,z).some(s=>s!==skip && x>s.x0&&x<s.x1&&z>s.z0&&z<s.z1&&y>s.y0&&y<top(s,x))
const spread=Array.from({length:14},(_,i)=>{
  // Even spiral over a hemisphere, denser toward the pole.
  const h=Math.sqrt((i+.5)/14),r=Math.sqrt(1-h*h),a=i*2.39996
  return [r*Math.cos(a),h,r*Math.sin(a)]
})
function occlusion(x,y,z,n,list) {
  // Any two axes perpendicular to the normal will do.
  const u=Math.abs(n[1])>.5?[1,0,0]:[0,1,0]
  const v=[n[1]*u[2]-n[2]*u[1],n[2]*u[0]-n[0]*u[2],n[0]*u[1]-n[1]*u[0]]
  let open=0
  for(const [a,h,b] of spread)
    open+=Math.min(1,ray(x,y,z,a*u[0]+h*n[0]+b*v[0],a*u[1]+h*n[1]+b*v[1],a*u[2]+h*n[2]+b*v[2],6,list)/6+.04)
  return open/spread.length
}
const lit=new T.Color()
function light(x,y,z,n) {
  let r=0,g=0,b=0
  for(const l of lamps) {
    const dx=l.x-x,dy=l.y-y,dz=l.z-z,d2=dx*dx+dy*dy+dz*dz
    if(d2>l.reach*l.reach) continue
    const d=Math.sqrt(d2)||1,face=(dx*n[0]+dy*n[1]+dz*n[2])/d
    if(face<=0) continue
    if(ray(x,y,z,dx/d,dy/d,dz/d,d)<d-.6) continue
    const k=(1-d2/(l.reach*l.reach))**2*(.25+.75*face)*l.power
    r+=l.color.r*k;g+=l.color.g*k;b+=l.color.b*k
  }
  return lit.setRGB(r,g,b)
}
function face(batch,corner,u,v,n,size,tint,solid,cell=2.4) {
  const [ul,vl]=[Math.hypot(...u),Math.hypot(...v)]
  const nu=Math.max(1,Math.ceil(ul/cell)),nv=Math.max(1,Math.ceil(vl/cell))
  const seen=new Map()
  const at=(i,j)=>[0,1,2].map(k=>corner[k]+u[k]*i/nu+v[k]*j/nv+n[k]*.03)
  const vertex=(i,j)=>{
    const key=i*4096+j
    if(seen.has(key)) return seen.get(key)
    const [x,y,z]=at(i,j)
    // Pull samples in from the rim so corners don't start inside a neighbour.
    const [a,b,c]=at(Math.max(.12,Math.min(nu-.12,i)),Math.max(.12,Math.min(nv-.12,j)))
    const list=solids.filter(s=>s.x0<a+6&&s.x1>a-6&&s.z0<c+6&&s.z1>c-6)
    const ao=Math.pow(occlusion(a,b,c,n,list),1.25)
    const id=batch.pos.length/3
    batch.pos.push(x-n[0]*.03,y-n[1]*.03,z-n[2]*.03)
    batch.normal.push(...n)
    if(Math.abs(n[1])>.7) batch.uv.push(x/size,z/size)
    else if(Math.abs(n[0])>.5) batch.uv.push(z/size,y/size)
    else batch.uv.push(x/size,y/size)
    batch.color.push(tint.r*ao,tint.g*ao,tint.b*ao)
    const g=light(a,b,c,n)
    batch.glow.push(g.r,g.g,g.b)
    seen.set(key,id)
    return id
  }
  for(let i=0;i<nu;i++) for(let j=0;j<nv;j++) {
    const [x,y,z]=at(i+.5,j+.5)
    if(solid && inside(x,y,z,solid) && [[.1,.1],[.9,.1],[.1,.9],[.9,.9]].every(([a,b])=>inside(...at(i+a,j+b),solid))) continue
    batch.index.push(vertex(i,j),vertex(i+1,j),vertex(i+1,j+1),vertex(i,j),vertex(i+1,j+1),vertex(i,j+1))
  }
}
const white=new T.Color('#ffffff')
function addSolid(batches,s,real=true) {
  const [over,side,color]=skins[s.skin]
  const cap=s.top||over,own=real?s:null
  const tint=s.skin==='crate'?new T.Color(paints[s.tint]).multiplyScalar(1.25):color?new T.Color(color):white
  const wall=s.team?new T.Color(s.side?'#b183ff':'#ff9a55').lerp(white,.25):s.skin==='yard'?white:tint
  const {x0,x1,y0,y1,z0,z1}=s,w=x1-x0,h=y1-y0,d=z1-z0
  const small=s.skin==='crate'?1.5:2.4
  const topFace=batches[cap],sides=batches[side],sz=scale[side],tz=scale[cap]
  if(s.slope===undefined) {
    face(topFace,[x0,y1,z1],[w,0,0],[0,0,-d],[0,1,0],tz,s.team?wall:tint,own,small)
    face(sides,[x0,y0,z1],[w,0,0],[0,h,0],[0,0,1],sz,wall,own,small)
    face(sides,[x1,y0,z0],[-w,0,0],[0,h,0],[0,0,-1],sz,wall,own,small)
    face(sides,[x1,y0,z1],[0,0,-d],[0,h,0],[1,0,0],sz,wall,own,small)
    face(sides,[x0,y0,z0],[0,0,d],[0,h,0],[-1,0,0],sz,wall,own,small)
    if(y0!==0) face(sides,[x0,y0,z0],[w,0,0],[0,0,d],[0,-1,0],sz,wall,own,4)
    return
  }
  const rise=s.high-s.low,l=Math.hypot(w,rise),n=[-rise/l,w/l,0]
  face(topFace,[x0,s.low,z1],[w,rise,0],[0,0,-d],n,tz,tint,own)
  // Sides of a ramp are drawn full height; the slope hides what is above it.
  for(const [z,sign] of [[z1,1],[z0,-1]]) {
    const batch=sides,id=batch.pos.length/3
    const steps=Math.ceil(w/2.4)
    for(let i=0;i<=steps;i++) for(const up of [0,1]) {
      const x=x0+w*i/steps,y=up?top(s,x):y0
      batch.pos.push(x,y,z);batch.normal.push(0,0,sign);batch.uv.push(x/sz,y/sz)
      const ao=up?.9:.5,g=light(x,Math.max(y,y0+.2),z+sign*.05,[0,0,sign])
      batch.color.push(wall.r*ao,wall.g*ao,wall.b*ao);batch.glow.push(g.r,g.g,g.b)
      if(i<steps && up) {
        const a=id+i*2
        batch.index.push(...(sign>0?[a,a+2,a+3,a,a+3,a+1]:[a,a+3,a+2,a,a+1,a+3]))
      }
    }
  }
  const tall=s.low>s.high?[x0,-1,s.low]:[x1,1,s.high]
  face(sides,tall[1]>0?[x1,y0,z1]:[x0,y0,z0],[0,0,-d*tall[1]],[0,tall[2]-y0,0],[tall[1],0,0],sz,wall,own)
}
// Steel edging on containers and gate towers.
function trim(batches,s) {
  const dark=new T.Color(s.team?s.side?'#8d6cc4':'#c98452':'#5d666c'),t=s.team?.22:.1,b=batches.tread
  const bar=(x0,x1,y0,y1,z0,z1)=>{
    const w=x1-x0,h=y1-y0,d=z1-z0
    for(const [c,u,v,n] of [
      [[x0,y1,z1],[w,0,0],[0,0,-d],[0,1,0]],[[x0,y0,z1],[w,0,0],[0,h,0],[0,0,1]],[[x1,y0,z0],[-w,0,0],[0,h,0],[0,0,-1]],
      [[x1,y0,z1],[0,0,-d],[0,h,0],[1,0,0]],[[x0,y0,z0],[0,0,d],[0,h,0],[-1,0,0]]]) face(b,c,u,v,n,1.6,dark,null,9)
  }
  const {x0,x1,y0,y1,z0,z1}=s
  for(const x of [x0,x1]) for(const z of [z0,z1]) bar(x-t,x+t,y0,y1+t*.6,z-t,z+t)
  for(const y of [y0+t*.6,y1]) {
    for(const z of [z0,z1]) bar(x0,x1,y-t*.6,y+t*.6,z-t,z+t)
    for(const x of [x0,x1]) bar(x-t,x+t,y-t*.6,y+t*.6,z0,z1)
  }
}
function material(name) {
  const [roughness,metalness]=finish[name]
  const m=new T.MeshStandardMaterial({map:textures[name],normalMap:textures[name+'_n'],vertexColors:true,roughness,metalness})
  m.normalScale.set(.9,.9)
  // Baked lamp light is stored per vertex and tinted by the surface itself.
  m.onBeforeCompile=shader=>{
    shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\nattribute vec3 glow;\nvarying vec3 vGlow;')
      .replace('#include <begin_vertex>','#include <begin_vertex>\nvGlow=glow;')
    shader.fragmentShader=shader.fragmentShader.replace('#include <common>','#include <common>\nvarying vec3 vGlow;')
      .replace('#include <emissivemap_fragment>','#include <emissivemap_fragment>\ntotalEmissiveRadiance+=diffuseColor.rgb*vGlow*(.72+.28*normal.z);')
  }
  return m
}
function finishBatch(batch,mat) {
  const geo=new T.BufferGeometry()
  for(const [name,data,size] of [['position',batch.pos,3],['normal',batch.normal,3],['uv',batch.uv,2],['color',batch.color,3],['glow',batch.glow,3]])
    geo.setAttribute(name,new T.Float32BufferAttribute(data,size))
  geo.setIndex(batch.index)
  const mesh=new T.Mesh(geo,mat)
  mesh.castShadow=mesh.receiveShadow=true
  return mesh
}

function canvas(w,h,draw) {
  const c=document.createElement('canvas')
  c.width=w;c.height=h
  draw(c.getContext('2d',{willReadFrequently:true}),w,h)
  const t=new T.CanvasTexture(c)
  t.colorSpace=T.SRGBColorSpace
  t.anisotropy=8
  return t
}
// Yellow and black edging wherever the floor stops above a drop.
function ledges() {
  const texture=canvas(128,64,(ctx,w,h)=>{
    ctx.fillStyle='#d99a2b';ctx.fillRect(0,0,w,h)
    ctx.fillStyle='#15191d'
    for(let x=-64;x<w;x+=64) {ctx.beginPath();ctx.moveTo(x,h);ctx.lineTo(x+32,h);ctx.lineTo(x+96,0);ctx.lineTo(x+64,0);ctx.fill()}
    for(let i=0;i<900;i++) {ctx.fillStyle=i%2?'#2a2f3366':'#8a7a5a44';ctx.fillRect(Math.sin(i*91.7)*w/2+w/2,Math.sin(i*37.1)*h/2+h/2,1+i%5,1+i%2)}
  })
  texture.wrapS=T.RepeatWrapping
  const pos=[],uv=[],index=[]
  const strip=(ax,az,bx,bz,y,ox,oz)=>{
    const id=pos.length/3,l=Math.hypot(bx-ax,bz-az)/1.3,w=.42
    pos.push(ax,y,az, bx,y,bz, bx-ox*w,y,bz-oz*w, ax-ox*w,y,az-oz*w)
    uv.push(0,0,l,0,l,1,0,1)
    index.push(id,id+1,id+2,id,id+2,id+3, id,id+2,id+1,id,id+3,id+2)
  }
  for(const s of solids) if(['deck','yard','tread','pit'].includes(s.skin) && s.slope===undefined) {
    const y=s.y1
    for(const [ax,az,bx,bz,ox,oz] of [[s.x0,s.z0,s.x1,s.z0,0,-1],[s.x0,s.z1,s.x1,s.z1,0,1],[s.x0,s.z0,s.x0,s.z1,-1,0],[s.x1,s.z0,s.x1,s.z1,1,0]]) {
      const n=Math.round(Math.hypot(bx-ax,bz-az)),px=(bx-ax)/n,pz=(bz-az)/n
      let from=null
      for(let i=0;i<=n;i++) {
        const x=ax+px*(i+.5),z=az+pz*(i+.5)
        const edge=i<n && floor(x+ox*.4,z+oz*.4,y,0)<y-.9 && !inside(x-ox*.2,y+.3,z-oz*.2)
        if(edge && from===null) from=i
        if(!edge && from!==null) {strip(ax+px*from,az+pz*from,ax+px*i,az+pz*i,y+.014,ox,oz);from=null}
      }
    }
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(pos,3))
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  geo.setIndex(index)
  geo.computeVertexNormals()
  const n=geo.attributes.normal
  for(let i=0;i<n.count;i++) n.setXYZ(i,0,1,0)
  const mesh=new T.Mesh(geo,new T.MeshStandardMaterial({map:texture,roughness:.8,polygonOffset:true,polygonOffsetFactor:-1}))
  mesh.receiveShadow=true
  return mesh
}
const plane=new T.PlaneGeometry(1,1)
// Painted words on the floor. `angle` turns the reading direction.
function stencil(text,x,y,z,width,angle,color='#e9dcc0') {
  const map=canvas(1024,256,(ctx,w,h)=>{
    ctx.font='800 190px "Barlow Condensed"'
    ctx.textAlign='center';ctx.textBaseline='middle'
    ctx.fillStyle=color
    ctx.fillText(text,w/2,h/2+8,w*.96)
    ctx.globalCompositeOperation='destination-out'
    for(let i=0;i<1700;i++) {
      ctx.globalAlpha=.25+.6*Math.abs(Math.sin(i*3.3))
      ctx.fillRect((Math.sin(i*127.1)*.5+.5)*w,(Math.sin(i*311.7)*.5+.5)*h,2+i%13,1+i%3)
    }
  })
  const o=new T.Mesh(plane,new T.MeshStandardMaterial({map,transparent:true,opacity:.7,roughness:.9,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2}))
  o.rotation.set(-Math.PI/2,0,angle)
  o.position.set(x,y+.02,z)
  o.scale.set(width,width/4,1)
  o.receiveShadow=true
  return o
}
// Lit signs that face along the X axis (turn 0 faces +X).
function sign(text,x,y,z,width,turn,color,arrow='') {
  const map=canvas(1024,192,(ctx,w,h)=>{
    ctx.fillStyle='#0c1116';ctx.fillRect(0,0,w,h)
    ctx.strokeStyle=color;ctx.lineWidth=8;ctx.strokeRect(14,14,w-28,h-28)
    ctx.font='800 128px "Barlow Condensed"'
    ctx.textAlign='center';ctx.textBaseline='middle'
    ctx.fillStyle=color
    ctx.fillText((arrow==='left'?'◀  ':'')+text+(arrow==='right'?'  ▶':arrow==='up'?'  ▲':arrow==='down'?'  ▼':''),w/2,h/2+8,w-90)
  })
  const o=new T.Group()
  const back=new T.Mesh(new T.BoxGeometry(width+.2,width*.1875+.2,.18),new T.MeshStandardMaterial({color:'#20282e',roughness:.7,metalness:.4}))
  const front=new T.Mesh(plane,new T.MeshBasicMaterial({map}))
  front.scale.set(width,width*.1875,1)
  front.position.z=.1
  o.add(back,front)
  o.position.set(x,y,z)
  o.rotation.y=Math.PI/2+turn
  return o
}
function poster(name,x,y,z,turn,height=3) {
  const o=new T.Mesh(plane,new T.MeshStandardMaterial({map:textures['poster-'+name],roughness:.75,metalness:.2,emissive:'#ffffff',emissiveMap:textures['poster-'+name],emissiveIntensity:.18}))
  const wide=name==='wreck'
  o.scale.set(wide?height*1.5:height*.667,height,1)
  o.position.set(x,y,z)
  o.rotation.y=turn
  o.receiveShadow=true
  return o
}

export function buildWorld(scene,kit) {
  const {model,halo,basic,shadow}=kit
  const batches=Object.fromEntries(surfaces.map(n=>[n,new Batch()]))
  for(const s of solids) if(s.skin!=='rail') {
    addSolid(batches,s)
    if(s.skin==='crate'||s.team) trim(batches,s)
  }
  for(const s of flanks()) addSolid(batches,s,false)
  for(const name of surfaces) scene.add(finishBatch(batches[name],material(name)))
  scene.add(ledges())
  rails(scene,kit)

  // The wreck in the pit, scrap, and the ship's bare ribs.
  const wreck=model('engine',scene,engine.x,engine.z,engine.y)
  wreck.scale.setScalar(2)
  halo(scene,0xff7c25,0,0,engine.z+4,11)
  halo(scene,0xffb14a,0,-.2,engine.z+3,4)
  model('pile',scene,pile.x,pile.z,pile.y).scale.setScalar(1.75)
  for(const side of [-1,1]) {
    const heap=model('pile',scene,side*-base.scrap.x,base.scrap.z)
    heap.scale.setScalar(1.35)
    shadow(heap,2.4)
    halo(heap,0xffac2e,0,1.2,0,1.9)
    for(const [i,x] of [31,55,80,107].entries()) for(const flank of [-1,1]) {
      const rib=model('rib',scene,side*x,flank*67.5,-2,flank<0?Math.PI:0)
      rib.scale.set(1,.92+.12*Math.sin(i*5+flank),.9+.1*Math.cos(i*3))
    }
    const bridge=model('gantry',scene,side*46,0,0,side>0?Math.PI:0)
    for(const s of [-1,1]) {
      halo(bridge,0xffcc83,0,10.72,s*14.95,4.3)
      const lamp=new T.Mesh(kit.cube,basic('#ffe3b6'))
      lamp.position.set(0,10.72,s*15.1)
      lamp.scale.set(3.2,.29,.28)
      bridge.add(lamp)
    }
    kit.bridges.push(bridge)
  }
  const crane=model('crane',scene,0,64.4,12)
  const load=crane.getObjectByName('load')
  kit.bridges.push(crane)

  // Fixtures for the baked lamps.
  for(const l of lamps) {
    if(!l.shape) continue
    const hex='#'+l.color.getHexString(),bulb=new T.Mesh(kit.cube,basic(hex))
    bulb.position.set(l.x,l.y,l.z)
    bulb.scale.set(.5,.22,.5)
    scene.add(bulb)
    halo(scene,l.color,l.x,l.y,l.z,2.6)
    if(l.shape==='post') {
      const h=l.y-floor(l.x,l.z,l.y)
      if(h<12) {
        const pole=new T.Mesh(kit.cube,kit.metal)
        pole.position.set(l.x,l.y-h/2,l.z)
        pole.scale.set(.16,h,.16)
        pole.castShadow=true
        pole.geometry=kit.greyCube
        scene.add(pole)
      }
    }
  }
  // Marching chevrons down the crawler lane, and running lights along it.
  const marks=[]
  for(const t of [0,1]) {
    const sign=t?-1:1
    for(let i=0;i<9;i++) for(const s of [-1,1]) marks.push({t,x:(-68+5.6*i)*sign,z:s*.61,turn:-.61*s*sign})
  }
  for(const t of [0,1]) {
    const own=marks.filter(m=>m.t===t),mesh=new T.InstancedMesh(kit.cube,basic(teamColor[t]),own.length),o=new T.Object3D()
    own.forEach((m,i)=>{
      o.position.set(m.x,.012,m.z);o.rotation.y=m.turn;o.scale.set(.11,.012,1.14);o.updateMatrix()
      mesh.setMatrixAt(i,o.matrix)
    })
    scene.add(mesh)
  }

  for(const t of [0,1]) {
    const s=t?1:-1,c=teamColor[t],turn=t?Math.PI:0      // turn 0 reads from the middle of the map toward Day
    const words=(text,x,y,z,w,out)=>scene.add(stencil(text,s*x,y,z,w,(out?-1:1)*s*-Math.PI/2))
    words('ENGINE PIT',68,0,-34.5,9,true)
    words('YARD',69.5,0,30.5,6,true)
    words('MIDSPAN',22,0,0,8,true)
    words(t?'NIGHT':'DAY',80,0,0,11,!t)
    scene.add(sign(t?'NIGHT SHIFT':'DAY SHIFT',s*71.25,10.8,0,9,turn,c))
    scene.add(sign('MAIN LANE',s*74.75,10.8,0,6.6,turn+Math.PI,'#e8d9ba','up'))
    scene.add(sign('ENGINE PIT',s*74.15,4.4,-35,6,turn+Math.PI,'#ffa24a','down'))
    scene.add(sign('YARD',s*74.15,4.4,35,6,turn+Math.PI,'#9ed8e6','up'))
    for(const z of [-35,35]) {
      const beam=new T.Mesh(kit.greyCube,kit.metal)
      beam.position.set(s*73.6,5.2,z)
      beam.scale.set(.5,.4,14.6)
      beam.castShadow=true
      scene.add(beam)
    }
    scene.add(sign('HIGH LINE',s*63.4,2.9,42.2,3.6,turn+Math.PI,'#9ed8e6',t?'left':'right'))
    scene.add(sign('ENGINE',s*17.2,-1.9,-13.7,4,turn+Math.PI/2*(t?1:-1),'#ffa24a'))
    // Posters: inside each gate, on the divider and at the break.
    const inward=s*Math.PI/2
    scene.add(poster(t?'night':'day',s*74.05,3,-27,s<0?-Math.PI/2:Math.PI/2,2.9))
    scene.add(poster('lift',s*86,2.6,45*-1+.05,0,2.4*.98))
    scene.add(poster(t?'night':'day',s*62,2.45,13.94,Math.PI,3.6))
    scene.add(poster('relay',s*58.6,2.45,13.94,Math.PI,3.6))
    scene.add(poster('break',s*32,2.45,13.94,Math.PI,3.6))
    scene.add(poster('lift',s*42,2.45,15.46,0,3.6))
    scene.add(poster('wreck',s*60,2.3,15.46,0,3))
    scene.add(poster('relay',s*70.95,2.6,-20,-inward,3.4))
    scene.add(poster(t?'day':'night',s*70.95,2.6,20,-inward,3.4))
  }
  // Launch pads with rising arrows.
  const ringMap=canvas(128,128,(ctx,w)=>{
    const g=ctx.createRadialGradient(w/2,w/2,w*.3,w/2,w/2,w*.5)
    g.addColorStop(0,'#ffffff00');g.addColorStop(.6,'#ffffffcc');g.addColorStop(1,'#ffffff00')
    ctx.fillStyle=g;ctx.fillRect(0,0,w,w)
  })
  const pulses=[]
  for(const p of pads) {
    model('launch',scene,p.x,p.z,p.y)
    for(let i=0;i<3;i++) {
      const ring=new T.Mesh(plane,new T.MeshBasicMaterial({map:ringMap,color:'#ffc45e',transparent:true,depthWrite:false,blending:T.AdditiveBlending,side:T.DoubleSide}))
      ring.rotation.x=-Math.PI/2
      ring.position.set(p.x,p.y,p.z)
      scene.add(ring)
      pulses.push({ring,y:p.y,phase:i/3})
    }
  }
  const chevrons=canvas(128,128,(ctx,w)=>{
    ctx.fillStyle='#10161bcc';ctx.fillRect(0,0,w,w)
    ctx.strokeStyle='#ffffff';ctx.lineWidth=15
    ctx.beginPath();ctx.moveTo(34,8);ctx.lineTo(90,64);ctx.lineTo(34,120);ctx.stroke()
  })
  chevrons.wrapS=T.RepeatWrapping
  const lanes=belts.map(b=>{
    const map=chevrons.clone()
    map.needsUpdate=true
    map.repeat.set((b.x1-b.x0)/3.4*(b.team?-1:1),1)
    const o=new T.Mesh(plane,new T.MeshStandardMaterial({map,color:teamColor[b.team],emissive:teamColor[b.team],emissiveMap:map,emissiveIntensity:.5,roughness:.6,transparent:true,polygonOffset:true,polygonOffsetFactor:-2}))
    o.rotation.x=-Math.PI/2
    o.position.set((b.x0+b.x1)/2,b.y+.022,(b.z0+b.z1)/2)
    o.scale.set(b.x1-b.x0,b.z1-b.z0,1)
    o.receiveShadow=true
    scene.add(o)
    return {map,vx:Math.abs(b.vx)/3.4}
  })
  const items=pickups.map(p=>{
    const names={repair:'kit',overcharge:'amp',scrap:'cache'},tint={repair:0x7dffd0,overcharge:0xff5030,scrap:0xffc23c}[p.kind]
    const big=p.kind==='overcharge'?1.35:1
    const o=model(names[p.kind],scene,p.x,p.z,p.y+1.15)
    o.scale.setScalar(big)
    const light=halo(scene,tint,p.x,p.y+1.15,p.z,2.5*big)
    const plate=new T.Mesh(plane,new T.MeshBasicMaterial({map:ringMap,color:tint,transparent:true,depthWrite:false,blending:T.AdditiveBlending}))
    plate.rotation.x=-Math.PI/2
    plate.position.set(p.x,p.y+.03,p.z)
    plate.scale.setScalar(2.3*big)
    scene.add(plate)
    return {o,light,plate,y:p.y+1.15}
  })
  // Relays: a floor ring that fills, and a beam you can find from across the map.
  const fade=canvas(64,256,(ctx,w,h)=>{
    const image=ctx.createImageData(w,h)
    for(let y=0;y<h;y++) for(let x=0;x<w;x++) {
      const off=Math.abs(x/(w-1)*2-1),soft=(1-off)**2*.55+Math.max(0,1-off*5)*.45
      image.data.set([255,255,255,255*soft*(y/h)**1.4],(y*w+x)*4)
    }
    ctx.putImageData(image,0,0)
  })
  const flat=color=>new T.MeshBasicMaterial({color,transparent:true,depthWrite:false,blending:T.AdditiveBlending,side:T.DoubleSide})
  const posts=relays.map(r=>{
    const o=model('relay',scene,r.x,r.z,r.y)
    const track=new T.Mesh(new T.RingGeometry(r.radius-.34,r.radius,80),flat('#ffffff'))
    const fill=new T.Mesh(new T.RingGeometry(r.radius-.95,r.radius-.42,80,1,Math.PI/2),flat('#ffffff'))
    for(const m of [track,fill]) {m.rotation.x=-Math.PI/2;m.position.set(r.x,r.y+.05,r.z);scene.add(m)}
    track.material.opacity=.55
    const beam=new T.Mesh(plane,flat('#ffffff'))
    beam.material.map=fade
    beam.scale.set(3.4,46,1)
    beam.position.set(r.x,r.y+26,r.z)
    beam.material.fog=false
    scene.add(beam)
    const light=halo(scene,0xffffff,r.x,r.y+3.45,r.z,3.4)
    return {track,fill,beam,light}
  })
  // The clock shields: a dome you can see from the middle of the map, and a line
  // on the floor where the tower starts shooting.
  const shell=new T.SphereGeometry(1,64,32,0,Math.PI*2,0,Math.PI/2)
  const domes=[0,1].map(team=>{
    const at=flip(base.clock,team),reach=units.clock.radius+GUARD.reach
    const dome=new T.Mesh(shell,new T.ShaderMaterial({
      uniforms:{hue:{value:new T.Color(teamColor[team])},power:{value:0},clock:{value:0}},
      vertexShader:`varying vec3 n,eye,at;
        void main(){
          vec4 p=modelViewMatrix*vec4(position,1.);
          n=normalize(normalMatrix*normal);eye=normalize(-p.xyz);at=position;
          gl_Position=projectionMatrix*p;
        }`,
      fragmentShader:`uniform vec3 hue;uniform float power,clock;varying vec3 n,eye,at;
        void main(){
          float rim=pow(1.-abs(dot(normalize(n),normalize(eye))),2.6);
          float turn=atan(at.z,at.x)*7.6394;
          float ribs=smoothstep(.93,1.,abs(sin(turn)))*.22+smoothstep(.94,1.,abs(sin(asin(at.y)*12.)))*.22;
          float sweep=pow(fract(at.y*1.4-clock*.16),14.)*.3;
          float foot=pow(1.-at.y,18.)*.5;
          gl_FragColor=vec4(hue*(.05+rim*.62+(ribs+sweep)*(.35+rim)+foot)*power,1.);
          #include <colorspace_fragment>
        }`,
      transparent:true,depthWrite:false,blending:T.AdditiveBlending}))
    dome.position.set(at.x,0,at.z)
    dome.scale.setScalar(reach)
    const line=new T.Mesh(new T.RingGeometry(reach-.3,reach,128),flat(teamColor[team]))
    line.rotation.x=-Math.PI/2
    line.position.set(at.x,.06,at.z)
    scene.add(dome,line)
    return {dome,line,power:0}
  })
  const calm=new T.Color('#cfe0ea'),hues=teamColor.map(c=>new T.Color(c)),mix=new T.Color()
  let clock=0
  return {
    update(g,dt,map,eye) {
      clock+=dt
      for(const {ring,y,phase} of pulses) {
        const t=(clock*.9+phase)%1
        ring.position.y=y+.15+t*2.6
        ring.scale.setScalar(3-t*1.3)
        ring.material.opacity=(1-t)*Math.min(1,t*6)*.75
      }
      for(const {map:m,vx} of lanes) m.offset.x=-(clock*vx)%1
      load.rotation.y=Math.sin(clock*.21)*.09
      load.rotation.x=Math.sin(clock*.33)*.018
      items.forEach(({o,light,plate,y},i)=>{
        const p=g.pickups[i],ready=p.ready<=g.time
        o.visible=light.visible=ready
        plate.material.opacity=ready?.55:.14
        o.rotation.y=clock*1.5+i
        o.position.y=light.position.y=y+Math.sin(clock*2+i)*.13
      })
      domes.forEach((d,i)=>{
        const c=g.teams[i].clock,up=g.winner===null&&!g.exposed(i)
        d.power+=((up?1:0)-d.power)*Math.min(1,dt*3.5)
        d.dome.visible=d.line.visible=d.power>.01
        const {power,clock:beat}=d.dome.material.uniforms
        // Shots that bounce off make it flare.
        power.value=d.power*(map?.5:.8)*(1+2*Math.max(0,1-(g.time-c.hitAt)*4))
        beat.value=clock
        d.line.material.opacity=d.power*.8
      })
      posts.forEach(({track,fill,beam,light},i)=>{
        const r=g.relays[i],hue=r.owner===null?calm:hues[r.owner]
        track.material.color.copy(hue)
        beam.material.color.copy(hue)
        beam.material.opacity=r.owner===null?.45:.95
        beam.rotation.y=Math.atan2(eye.x-beam.position.x,eye.z-beam.position.z)
        beam.visible=!map
        light.material.color.copy(hue)
        fill.material.color.copy(hues[r.control>0?0:1])
        fill.geometry.setDrawRange(0,Math.round(Math.abs(r.control)*80)*6)
        fill.material.opacity=r.contested?.45+.4*Math.sin(clock*12):.8
        track.material.opacity=map?.95:.55
      })
    }
  }
}
function rails(scene,{railGeometry,metal}) {
  const o=new T.Object3D(),list=[]
  for(const s of solids) if(s.skin==='rail') {
    const along=s.x1-s.x0>s.z1-s.z0,length=along?s.x1-s.x0:s.z1-s.z0,n=Math.max(1,Math.round(length/5.5))
    for(let i=0;i<n;i++) {
      const p=(i+.5)*length/n
      o.position.set(along?s.x0+p:(s.x0+s.x1)/2,s.y0,along?(s.z0+s.z1)/2:s.z0+p)
      o.rotation.y=along?0:Math.PI/2
      o.scale.set(length/n/5.5,.85,.8)
      o.updateMatrix()
      list.push(o.matrix.clone())
    }
  }
  const mesh=new T.InstancedMesh(railGeometry,metal,list.length)
  list.forEach((m,i)=>mesh.setMatrixAt(i,m))
  mesh.castShadow=mesh.receiveShadow=true
  scene.add(mesh)
}
