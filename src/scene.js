import * as T from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { clamp, stride, eye, terminal, units } from './game.js'
import { floor } from './map.js'
import { trace as path } from './nav.js'
import { loadTextures, textures, teamColor, buildWorld } from './world.js'

const models={}
const names=['engine','gantry','rock','pile','rail','relay','launch','kit','amp','cache','rib','crane','runner_arm','sweeper_arm','breaker_arm',
  ...['clock','runner','breaker','sweeper','minion','turret','terminal','pad','harvester'].flatMap(k=>[k+'0',k+'1'])]

// Tile the same grain in local units across the flat faces of the model kit.
// The pale paint scuffs also make the exposed metal catch the work lights.
function millFinish(){
  const c=document.createElement('canvas')
  c.width=c.height=512
  // A CPU canvas. Some Vulkan drivers upload a busy GPU canvas as black.
  const ctx=c.getContext('2d',{willReadFrequently:true})
  let seed=351
  const rand=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}
  ctx.fillStyle='#cacaca'
  ctx.fillRect(0,0,512,512)
  for(let i=0;i<340;i++){
    const x=rand()*512,y=rand()*512,r=rand()*71+10
    const g=ctx.createRadialGradient(x,y,0,x,y,r)
    g.addColorStop(0,i%2?'#00000022':'#ffffff70')
    g.addColorStop(1,'transparent')
    ctx.fillStyle=g
    ctx.fillRect(x-r,y-r,2*r,2*r)
  }
  for(let i=0;i<53000;i++){
    ctx.fillStyle=i%3?'#ffffff42':'#0b141f4f'
    ctx.fillRect(rand()*512,rand()*512,rand()**7*7+1,rand()*1.6+.45)
  }
  for(let i=0;i<950;i++){
    const x=rand()*512,y=rand()*512
    const dx=rand()**5*42+3,dy=(rand()-.5)*dx
    for(let j=0;j<2;j++){
      ctx.strokeStyle=j?'#ffffffbc':'#070d14bc'
      ctx.lineWidth=j?.65:1.3
      ctx.beginPath();ctx.moveTo(x,y+j);ctx.lineTo(x+dx,y+dy+j);ctx.stroke()
    }
  }
  const tex=new T.CanvasTexture(c)
  tex.wrapS=tex.wrapT=T.RepeatWrapping
  tex.anisotropy=4
  return tex
}
function projectPaint(geo,scale) {
  const {position:p,normal:n}=geo.attributes
  const texcoords=new Float32Array(p.count*2)
  for(let i=0;i<p.count;i++){
    const x=Math.abs(n.getX(i)),y=Math.abs(n.getY(i)),z=Math.abs(n.getZ(i))
    texcoords[i*2]=(x>y && x>z?p.getZ(i):p.getX(i))*scale
    texcoords[i*2+1]=(y>x && y>z?p.getZ(i):p.getY(i))*scale
  }
  geo.setAttribute('uv',new T.BufferAttribute(texcoords,2))
}
const grain=millFinish()
const metal=new T.MeshStandardMaterial({vertexColors:true,map:grain,roughnessMap:grain,
  roughness:.83,metalness:.29,side:T.DoubleSide})

export async function preload() {
  const loader=new GLTFLoader()
  await Promise.all([loadTextures(),...names.map(async name=>{
    const path='./models/'+name+'.glb'
    const gltf=await loader.loadAsync(window.shiftModels?.[name]||path)
    gltf.scene.traverse(o=>{
      if(!o.isMesh) return
      projectPaint(o.geometry,name.endsWith('_arm')?1.06:['crane','rib','gantry'].includes(name)?.3:.46)
      o.material=metal
      o.castShadow=true
      o.receiveShadow=true
    })
    models[name]=gltf.scene
  })])
}
function model(name,parent,x=0,z=0,y=0,angle=0) {
  const o=models[name].clone()
  o.position.set(x,y,z)
  o.rotation.y=angle
  parent.add(o)
  return o
}
// The sun sits low over the pit side of the ship. Its lamp is higher than the
// painted one so shadows stay readable, but comes from the same direction.
const sunward=new T.Vector3(.2,.62,-.76).normalize()
function lights(scene,shadows) {
  const key=new T.DirectionalLight(0xffdcae,3.9)
  key.position.copy(sunward).multiplyScalar(50)
  const fill=new T.HemisphereLight(0xa9c9ee,0x6a5a4c,shadows?1.25:1.56)
  const rim=new T.DirectionalLight(0x8fc6ff,shadows?1.15:2.35)
  rim.position.set(-12,9,30)
  scene.add(fill,key,key.target,rim)
  if(shadows) {
    key.castShadow=true
    key.shadow.mapSize.set(2048,2048)
    key.shadow.normalBias=.045
    key.shadow.bias=-.0004
  }
  return key
}
function softDot(){
  const c=document.createElement('canvas')
  c.width=c.height=96
  const ctx=c.getContext('2d',{willReadFrequently:true}), g=ctx.createRadialGradient(48,48,0,48,48,48)
  g.addColorStop(0,'white')
  g.addColorStop(.3,'#ffffffa0')
  g.addColorStop(1,'#ffffff00')
  ctx.fillStyle=g
  ctx.fillRect(0,0,96,96)
  return new T.CanvasTexture(c)
}

const sparkGeo=new T.BoxGeometry(1,1,1), orbGeo=new T.IcosahedronGeometry(.28,1)
const greyCube=new T.BoxGeometry(1,1,1)
greyCube.setAttribute('color',new T.Float32BufferAttribute(new Array(72).fill(.24),3))
const flat={}
function basic(color) {return flat[color]??=new T.MeshBasicMaterial({color})}
const glows={}
function glow(color) {return glows[color]??=new T.MeshBasicMaterial({color,transparent:true,opacity:.42,depthWrite:false,blending:T.AdditiveBlending})}
function trace(a,b,r,paint){
  const from=new T.Vector3(a.x,a.y,a.z),to=new T.Vector3(b.x,b.y,b.z)
  const o=new T.Mesh(sparkGeo,paint)
  o.position.copy(from).lerp(to,.5)
  o.scale.set(r,r,from.distanceTo(to))
  o.lookAt(to)
  return o
}
const lerp=(a,b,t)=>a+(b-a)*t
export class Deck {
  constructor(canvas){
    this.renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:true,powerPreference:'high-performance'})
    this.renderer.setClearColor(0x000000,0)
    this.renderer.shadowMap.enabled=true
    this.renderer.shadowMap.type=T.PCFShadowMap
    this.renderer.autoClear=false
    this.renderer.info.autoReset=false
    this.resolution=1
    this.fov=78
    this.slowFrames=0
    this.dot=softDot()
    this.blob=new T.MeshBasicMaterial({map:this.dot,color:0x080c20,transparent:true,opacity:.82,depthWrite:false})
    this.ground=new T.PlaneGeometry(1,1)
    this.scene=new T.Scene()
    this.scene.fog=new T.FogExp2(0x35424f,.0052)
    this.camera=new T.PerspectiveCamera(74,1,.045,640)
    this.mapCamera=new T.PerspectiveCamera(40,1,1,640)
    this.armCamera=new T.PerspectiveCamera(55,1,.02,12)
    this.armScene=new T.Scene()
    this.padDots=new T.Group()
    this.scene.add(this.padDots)
    this.mapCamera.position.set(0,166,96)
    this.mapCamera.lookAt(0,0,5)
    this.key=lights(this.scene,true)
    lights(this.armScene,false)
    this.armCamera.lookAt(1,0,0)
    this.arms={}
    this.displays=new Map()
    this.fx=[]
    this.rocks=[]
    this.makeWorld()
    this.resize()
  }
  ballShadow(o,r) {
    const sh=new T.Mesh(this.ground,this.blob)
    sh.rotation.x=-Math.PI/2
    sh.position.y=.046
    sh.scale.set(4*r,3.2*r,1)
    o.add(sh)
    return sh
  }
  halo(o,color,x,y,z,r) {
    const s=new T.Sprite(new T.SpriteMaterial({map:this.dot,color,transparent:true,depthWrite:false,blending:T.AdditiveBlending}))
    s.position.set(x,y,z)
    s.scale.setScalar(r)
    o.add(s)
    return s
  }
  makeWorld(){
    const world=this.scene,sky=textures.sky
    sky.mapping=T.EquirectangularReflectionMapping
    world.background=sky
    // Turn the painted sun to match the lamp.
    const turn=(.0977-.5)*2*Math.PI-Math.atan2(sunward.z,sunward.x)
    world.backgroundRotation.y=world.environmentRotation.y=turn
    const pmrem=new T.PMREMGenerator(this.renderer)
    world.environment=this.armScene.environment=pmrem.fromEquirectangular(sky).texture
    world.environmentIntensity=.55
    this.armScene.environmentIntensity=.4
    pmrem.dispose()
    // Hidden from above in the command view.
    this.overhead=[]
    models.rail.updateMatrixWorld(true)
    const rails=[]
    models.rail.traverse(o=>{if(o.isMesh) rails.push(o.geometry.clone().applyMatrix4(o.matrixWorld))})
    this.world=buildWorld(world,{model,basic,metal,cube:sparkGeo,greyCube,bridges:this.overhead,
      halo:this.halo.bind(this),shadow:this.ballShadow.bind(this),railGeometry:mergeGeometries(rails)})
    const arrow=new T.Shape([[-.34,.5],[.02,.5],[.42,0],[.02,-.5],[-.34,-.5],[.06,0]].map(p=>new T.Vector2(...p)))
    const flatArrow=new T.ShapeGeometry(arrow).rotateX(-Math.PI/2)
    this.dots=new T.InstancedMesh(flatArrow,new T.MeshBasicMaterial({color:'#ffd27a',transparent:true,opacity:.75,depthWrite:false,side:T.DoubleSide}),24)
    this.dots.frustumCulled=false
    this.dots.count=0
    this.guideAt=0
    world.add(this.dots)
    for(let i=0;i<26;i++){
      const a=i*2.39996
      const rock=model('rock',world,Math.sin(a)*(190+30*Math.sin(i*5)),(Math.sin(i*13)*34)-6,0)
      rock.position.z=Math.cos(a)*(130+24*Math.sin(i*7))
      rock.position.y=Math.sin(i*13)*34-4
      rock.rotation.set(i*.6,i*.03,i)
      rock.scale.setScalar(.8+4.6*Math.pow(.5+.5*Math.sin(i*3.75),3))
      this.rocks.push(rock)
    }
  }
  resize() {
    this.w=innerWidth
    this.h=innerHeight
    this.renderer.setPixelRatio(Math.min(1.6,devicePixelRatio,1920/Math.max(innerWidth,innerHeight))*this.resolution)
    this.renderer.setSize(this.w,this.h,false)
    for(const cam of [this.camera,this.armCamera]) {
      cam.aspect=this.w/this.h
      cam.updateProjectionMatrix()
    }
    const a=this.w/this.h, halfWidth=Math.max(126,70*a)
    this.mapCamera.aspect=a
    this.mapCamera.fov=2*Math.atan(halfWidth/(a*189))*180/Math.PI
    this.mapCamera.updateProjectionMatrix()
  }
  // Photograph the actual playable meshes for the buy terminal.
  portraits(){
    const scene=new T.Scene(),cam=new T.OrthographicCamera(-2.55,2.55,1.8,-1.8,.1,40)
    const images={}
    lights(scene,false)
    this.renderer.setPixelRatio(1)
    this.renderer.setSize(680,480,false)
    for(const kind of ['runner','sweeper','breaker']){
      const o=model(kind+'0',scene)
      const h=units[kind].height
      const scale=kind==='runner'?1.02:kind==='breaker'?.95:1.09
      o.scale.setScalar(scale)
      this.ballShadow(o,1.15)
      const y=h*scale/2+(kind==='runner'?.09:0)
      cam.position.set(7,y+2.05,4.3)
      cam.lookAt(0,y,0)
      this.renderer.clear()
      this.renderer.render(scene,cam)
      images[kind]=this.renderer.domElement.toDataURL()
      scene.remove(o)
    }
    this.resize()
    return images
  }
  reset(){
    for(const {o,paint,glow} of this.displays.values()) {this.scene.remove(o);paint.dispose();glow?.material.dispose()}
    this.displays.clear()
    this.clearFx()
    this.route=null
    this.ending=null
    this.pilot=null
    this.guideAt=0
  }
  clearFx(){
    for(const f of this.fx) {this.scene.remove(f.o);if(f.light) f.o.material.dispose()}
    this.fx.length=0
  }
  makeUnit(a){
    const o=model(a.kind+a.team,this.scene,a.x,a.z)
    if(a.kind==='clock') o.scale.setScalar(2)
    const paint=metal.clone()
    const parts={}
    o.traverse(p=>{ if(p.isMesh) {p.material=paint;parts[p.name]=p} })
    const shadow=this.ballShadow(o,a.kind==='clock'?3.8:a.radius)
    const glow=a.kind==='clock'?this.halo(o,teamColor[a.team],3.45,3.93,0,4.8):
      a.kind==='harvester'?this.halo(o,teamColor[a.team],1.14,2.78,0,2.4):
      a.seat?this.halo(o,'#ff4a28',0,a.height*.55,0,a.height*1.9):null
    const d={o,paint,parts,shadow,glow}
    this.displays.set(a,d)
    return d
  }
  // The simulation ticks at 60 Hz. Blend between ticks for faster displays.
  place(a) {
    const t=this.blend
    if(a.px===undefined || Math.abs(a.x-a.px)+Math.abs(a.z-a.pz)+Math.abs(a.y-a.py)>3) return a
    return {x:lerp(a.px,a.x,t),y:lerp(a.py,a.y,t),z:lerp(a.pz,a.z,t)}
  }
  updateUnits(g,dt){
    for(const [a,{o,paint,glow,parts}] of this.displays) if(!g.entities.includes(a)){
      if(a.kind==='harvester' && a.hp===0 && g.time-a.hitAt<2.2) {
        const age=g.time-a.hitAt
        const buckle=1-Math.exp(-age*8)
        o.rotation.x=.31*buckle
        o.rotation.z=-.17*buckle
        o.position.y=a.y-.56*buckle-3.9*Math.max(0,age-1.38)
        parts.load.visible=false
        paint.color.setScalar(.12+.88*Math.exp(-age*11))
        paint.emissive.setRGB(.49*Math.exp(-age*6),.06*Math.exp(-age*7),0)
        glow.visible=false
        continue
      }
      this.scene.remove(o)
      paint.dispose()
      glow?.material.dispose()
      this.displays.delete(a)
    }
    for(const a of g.entities){
      const {o,paint,parts,shadow,glow}=this.displays.get(a)||this.makeUnit(a)
      const {x,y,z}=this.place(a)
      o.visible=!a.safe && !a.seat?.human
      o.position.set(x,y,z)
      shadow.visible=a.grounded
      if(a.kind==='turret') parts.head.rotation.y=-a.yaw
      else if(a.kind==='clock') {
        o.rotation.y=a.team*Math.PI
        parts.hand1.rotation.x=g.time*Math.PI/30
        parts.hand0.rotation.x=g.time*Math.PI/360
      } else {
        if(!o.oriented){o.rotation.y=-a.yaw;o.oriented=true}
        const da=-a.yaw-o.rotation.y
        o.rotation.y+=Math.atan2(Math.sin(da),Math.cos(da))*Math.min(1,dt*17)
      }
      if(a.wave) parts.body.position.y=.008*Math.sin(a.walk*9)
      if(parts.legL) {
        const phase=a.walk*Math.PI/1.41
        const lift=Math.sin(phase)
        const speed=a.grounded?clamp(Math.hypot(a.vx,a.vz)/a.speed,0,1):0
        const cycle=Math.cos(phase)*speed
        // Tuck the legs while airborne.
        const tuck=parts.tuck=lerp(parts.tuck||0,a.grounded?0:1,Math.min(1,dt*12))
        parts.legL.rotation.z=cycle*.44+tuck*.5
        parts.legR.rotation.z=-cycle*.44-tuck*.34
        parts.legL.position.y=(parts.legL.userData.h??=parts.legL.position.y)+Math.max(0,lift)*.17*speed+tuck*.16
        parts.legR.position.y=(parts.legR.userData.h??=parts.legR.position.y)+Math.max(0,-lift)*.17*speed+tuck*.08
        parts.body.position.y=-.068*cycle*cycle
        parts.body.rotation.x=lift*.026*speed
      }
      if(parts.load) {
        parts.load.scale.y=Math.max(.001,a.load)
        parts.load.visible=a.load>.03
        parts['wheel1'].rotation.z=parts['wheel-1'].rotation.z=-a.walk*1.7
      }
      if(parts.armR) {
        const recoil=Math.max(0,1-(g.time-a.shotAt)*7)
        parts.armR.position.x=.44+(parts.armL?.43:-.19)*recoil
        if(parts.armL) parts.armL.position.x=parts.armR.position.x
      }
      const flash=a.kind==='clock'&&!g.exposed(a.team)?0:Math.max(0,1-(g.time-a.hitAt)*9)
      const safe=a.shield>g.time?.14+.1*Math.sin(g.time*22):0
      paint.emissive.setRGB(flash*.16+safe*.35,flash*.074+safe*.6,flash*.02+safe*.8)
      if(a.seat) {
        glow.visible=a.power>g.time
        glow.material.opacity=.42+.12*Math.sin(g.time*9)
      }
    }
  }
  makeRoute(t){
    this.padDots.visible=true
    if(this.route===t.next) return
    this.route=t.next
    this.padDots.clear()
    const road=t.roads[t.next]
    for(let i=1;i<road.length;i++) {
      const a=road[i-1],b=road[i],n=Math.max(1,Math.round(Math.hypot(b.x-a.x,b.z-a.z)/4.2))
      for(let k=0;k<n;k++) {
        const x=lerp(a.x,b.x,k/n),z=lerp(a.z,b.z,k/n)
        const dot=new T.Mesh(orbGeo,basic(0xffdb74))
        dot.position.set(x,floor(x,z,2)+1.3,z)
        dot.scale.setScalar(2.3)
        this.padDots.add(dot)
      }
    }
  }
  // Floor chevrons along the walking route to the current goal.
  guide(g,goal) {
    const a=g.player.unit,to=goal?.target
    this.dots.visible=!!(a&&to)
    if(!this.dots.visible) return
    if(this.goal!==to || g.time>=this.guideAt || g.time<this.guideAt-1) {
      this.goal=to
      this.guideAt=g.time+.25
      const route=[a,...path(a,to,58)]
      this.marks=[]
      let carry=2.6
      for(let i=1;i<route.length;i++) {
        const p=route[i-1],q=route[i],dx=q.x-p.x,dz=q.z-p.z,l=Math.hypot(dx,dz)
        if(!q.drop) for(;carry<l;carry+=2.6) {
          const x=p.x+dx*carry/l,z=p.z+dz*carry/l,y=floor(x,z,Math.max(p.y,q.y)+.4)
          if(y>-20) this.marks.push({x,y,z,yaw:-Math.atan2(dz,dx)})
        }
        carry=Math.max(.6,carry-l)
      }
    }
    const o=this.marker??=new T.Object3D()
    let n=0
    for(const m of this.marks) {
      if(n>=24) break
      const pulse=.82+.3*Math.max(0,Math.sin(g.time*7-n*.62))
      o.position.set(m.x,m.y+.09,m.z)
      o.rotation.y=m.yaw
      o.scale.setScalar(pulse)
      o.updateMatrix()
      this.dots.setMatrixAt(n++,o.matrix)
    }
    this.dots.count=n
    this.dots.instanceMatrix.needsUpdate=true
  }
  burst(at,count,col,power=1) {
    // Sparks beside the lens would fill the screen, so they shrink with range.
    power*=clamp(this.camera.position.distanceTo(at)/7,.22,1)
    for(let i=0;i<count;i++) {
      const o=new T.Mesh(sparkGeo,basic(i%3===0?'#fff1bb':col))
      o.position.set(at.x,at.y??1,at.z)
      const vel=new T.Vector3(Math.random()-.5,Math.random()*.75,Math.random()-.5).multiplyScalar(9*power)
      o.scale.set(.09,.09,.1+Math.random()*.36).multiplyScalar(power)
      o.lookAt(o.position.clone().add(vel))
      this.fx.push({o,vel,ttl:.16+Math.random()*.28*power})
      this.scene.add(o)
    }
  }
  flash(point,color,size,ttl){
    const o=this.halo(this.scene,color,point.x,point.y,point.z,size)
    this.fx.push({o,ttl,light:ttl})
  }
  // Beams stop short of the lens at either end.
  beam(from,to,size,paint,ttl,field) {
    const near=p=>field?Math.max(0,2.2-this.camera.position.distanceTo(p)):0
    const p0=new T.Vector3(from.x,from.y,from.z),p1=new T.Vector3(to.x,to.y,to.z)
    const along=p1.clone().sub(p0),length=along.length(),head=near(p0),tail=near(p1)
    if(length<=head+tail+.5) return
    along.normalize()
    const o=trace(p0.addScaledVector(along,head),p1.addScaledVector(along,-tail),size,paint)
    this.fx.push({o,ttl})
    this.scene.add(o)
  }
  effects(g,events,field) {
    const eyeOn=p=>Math.hypot(p.x-this.camera.position.x,p.z-this.camera.position.z)
    for(const e of events) {
      const {type,a,from,to}=e,self=a?.seat?.human
      if(type==='shot' && a.kind!=='sweeper') {
        const start={...from}
        if(self && field) {
          const p=new T.Vector3(.24,-.2,-.74).applyQuaternion(this.camera.quaternion).add(this.camera.position)
          start.x=p.x;start.y=p.y;start.z=p.z
        }
        if(a.wave || !self && Math.round(a.shotAt/a.period)%3) continue
        this.beam(start,to,a.kind==='breaker'?.045:.016,basic(a.team?'#c99efa':'#fbd398'),.072,field)
        if(self || eyeOn(to)<70) this.burst(to,3,'#ffad4c',.58)
      }
      if(type==='strike') {
        // A white core inside a team coloured beam, from the clock face.
        // At your own feet, so it never fills the lens.
        const end=e.target.seat?.human?{...to,y:e.target.y+.1}:to
        this.beam(from,end,.3,glow(teamColor[a.team]),.18,field)
        this.beam(from,end,.07,basic('#fff4e2'),.14,field)
        this.flash(from,teamColor[a.team],13,.3)
        if(!e.target.seat?.human) {
          this.flash(to,teamColor[a.team],5,.22)
          this.burst(to,12,teamColor[a.team],1.2)
        }
      }
      if(type==='shield') {
        const {x}=g.teams[e.id].clock
        this.flash({x,y:14,z:0},teamColor[e.id],e.open?95:60,e.open?.9:.5)
        if(e.open) this.burst({x:x-Math.sign(x)*9,y:15,z:0},50,teamColor[e.id],3)
      }
      if(type==='kill' && !e.fell){
        const at={x:a.x,y:a.y+a.height*.56,z:a.z}
        this.burst(at,a.wave?6:18,'#e49750',a.wave?.72:1.25)
        this.flash(at,'#ffad4c',a.wave?2:6,.22)
        if(!a.wave) this.scrapHeap(at,a.kind==='harvester'?14:6,a.y)
        if(a.kind==='harvester') {
          this.burst(at,34,'#bf641c',2.1)
          this.flash(at,'#f38934',12,.55)
        }
      }
      if(type==='blast') {
        this.burst(to,26,teamColor[e.source.team],1.8)
        this.flash(to,'#ffcb62',10,.24)
      }
      if(type==='pad') {
        const at={x:a.x,y:a.y+.4,z:a.z}
        this.burst(at,10,'#ffc45e',1.1)
        this.flash(at,'#ffc45e',6,.3)
      }
      if(type==='pickup') {
        const color={repair:'#7dffd0',scrap:'#ffc23c',overcharge:'#ff5030'}[e.p.kind]
        const at={x:e.p.x,y:e.p.y+1.1,z:e.p.z}
        this.burst(at,12,color,.9)
        this.flash(at,color,5,.35)
      }
      if(type==='relay' && e.what==='taken') {
        const at={x:e.r.x,y:e.r.y+3.4,z:e.r.z}
        this.burst(at,30,teamColor[e.id],1.7)
        this.flash(at,teamColor[e.id],9,.5)
      }
      if(type==='land' && self) this.dip=clamp(e.speed*.016,0,.36)
      if(type==='dash' && self) this.surge=1
      if(type==='end') {
        const {loser}=e
        this.ending={loser,elapsed:0}
        const at={x:loser.x-Math.sign(loser.x)*8,y:10,z:0}
        this.burst(at,140,'#ff9526',5)
        this.flash(at,'#ffbb51',90,1.18)
      }
    }
  }
  scrapHeap(at,n,ground) {
    // Flat plates look wrong right in front of the lens.
    if(this.camera.position.distanceTo(at)<4) return
    for(let j=0;j<n;j++) {
      const o=new T.Mesh(sparkGeo,basic(j%2?'#493728':'#5b5753'))
      o.position.set(at.x,at.y,at.z)
      o.scale.set(.12+Math.random()*.39,.16,.43)
      this.fx.push({o,vel:new T.Vector3(Math.random()*8-4,Math.random()*5+2,Math.random()*8-4),debris:true,ground,ttl:1.8})
      this.scene.add(o)
    }
  }
  particles(g,dt) {
    for(const shell of g.shells) {
      if(!shell.orb) {
        shell.orb=new T.Mesh(orbGeo,basic(teamColor[shell.source.team]))
        this.scene.add(shell.orb)
        this.fx.push({o:shell.orb,ttl:shell.span-shell.elapsed+dt})
      }
      const t=shell.elapsed/shell.span
      shell.orb.position.lerpVectors(shell.from,shell.to,t)
      shell.orb.position.y+=Math.sin(Math.PI*t)*shell.span*4
    }
    for(let i=this.fx.length-1;i>=0;i--){
      const f=this.fx[i]
      if(f.vel) {
        f.o.position.addScaledVector(f.vel,dt)
        f.vel.y-=16*dt
        if(f.debris) {
          if(f.o.position.y<f.ground+.125){
            f.o.position.y=f.ground+.125
            f.vel.y=Math.abs(f.vel.y)*.32
            f.vel.x*=.54;f.vel.z*=.54
          }
          f.o.rotation.x+=dt*f.vel.z
          f.o.rotation.z+=dt*f.vel.x
          if(f.ttl<.55) f.o.scale.multiplyScalar(Math.exp(-dt*5))
        } else f.o.scale.multiplyScalar(Math.exp(-dt*2.2))
      }
      if(f.light) f.o.material.opacity=f.ttl/f.light
      if((f.ttl-=dt)<=0){
        if(f.light) f.o.material.dispose()
        this.scene.remove(f.o)
        this.fx.splice(i,1)
      }
    }
  }
  explosion(dt) {
    const {loser,elapsed}=this.ending
    const sign=loser.team?1:-1
    const display=this.displays.get(loser)
    if(display){
      display.glow.visible=false
      let i=0
      for(const p of Object.values(display.parts)){
        i++
        p.position.x+=dt*Math.sin(i*6.8)*7
        p.position.z+=dt*Math.cos(i*4.6)*10
        p.position.y+=dt*(6+i%5-13*elapsed)
        p.rotation.z+=dt*Math.cos(i*6)*3
        p.rotation.x+=dt*Math.sin(i)*4
      }
    }
    this.camera.position.set(loser.x-sign*(27+elapsed*8),11+elapsed*4,15+elapsed*4)
    this.camera.lookAt(loser.x,8,0)
    this.ending.elapsed+=dt
  }
  fieldView(g,look,dt){
    const a=g.player.unit
    if(!a) return
    const shake=Math.max(0,1-(g.time-a.shotAt)*8)
    const hurt=Math.max(0,1-(g.time-a.hitAt)*5)
    const cam=this.camera,at=this.place(a)
    const phase=(a.walk/stride(a)+.3)*Math.PI
    const plant=Math.pow(Math.abs(Math.cos(phase)),5)
    const speed=a.grounded?clamp(Math.hypot(a.vx,a.vz)/a.speed,0,1):0
    if(this.pilot!==a) {
      this.pilot=a
      this.sway=0;this.lastYaw=look.yaw;this.pace=0
      this.lastY=at.y;this.rise=this.dip=this.sink=this.surge=this.hang=0
    }
    const damp=Math.exp(-dt*12)
    this.sway=clamp(this.sway*damp+(look.yaw-this.lastYaw)*.17,-.078,.078)
    this.lastYaw=look.yaw
    this.pace=speed+(this.pace-speed)*damp
    // Glide over kerbs and steps instead of snapping up them.
    const step=at.y-this.lastY
    if(a.grounded && Math.abs(step)<.8) this.rise-=step
    this.rise*=Math.exp(-dt*15)
    this.lastY=at.y
    this.sink=lerp(this.sink,this.dip,Math.min(1,dt*26))
    this.dip*=Math.exp(-dt*9)
    this.surge*=Math.exp(-dt*6)
    this.hang=lerp(this.hang,clamp(-(a.grounded?0:a.vy)*.006,-.07,.09),Math.min(1,dt*9))
    const fov=this.fov+this.surge*9+(a.power>g.time?2:0)
    if(Math.abs(cam.fov-fov)>.05) {cam.fov=fov;cam.updateProjectionMatrix()}
    const bob=(.4-plant)*this.pace
    const pound=a.kind==='breaker'?1.35:1
    cam.position.set(at.x,at.y+eye(a)+this.rise-this.sink+bob*.054*pound,at.z)
    cam.rotation.set(look.pitch,-look.yaw-Math.PI/2,hurt*.008+Math.sin(phase)*this.pace*.006,'YXZ')
    for(const arm of Object.values(this.arms)) arm.visible=false
    if(!this.arms[a.kind]){
      const arm=model(a.kind+'_arm',this.armScene)
      arm.carriage=arm.getObjectByName('carriage')
      arm.flash=this.halo(arm,'#ffb136',1.12,0,0,a.kind==='runner'?1.24:2.3)
      this.arms[a.kind]=arm
    }
    const arm=this.arms[a.kind]
    arm.visible=true
    arm.flash.material.opacity=shake*shake*.54
    const punch=a.kind==='breaker'
    const scale=a.kind==='runner'?.4:.306
    const right=Math.min(.465,this.w/this.h*.32)
    arm.scale.setScalar(scale)
    const kick=Math.max(0,1-(g.time-a.shotAt)/Math.min(.3,a.period*.87))
    arm.carriage.position.x=.089+(punch?.19:-.18)*kick*kick
    arm.position.set(.79+(punch?.125:-.047)*shake-this.surge*.05,-.302+bob*.027+shake*.014+this.hang-this.sink*.16,
      right+Math.sin(phase)*.022*this.pace-this.sway*.71)
    arm.rotation.set(-this.sway,.245+this.sway,.096+shake*.046+bob*.025,'YXZ')
  }
  // Keep the shadow map on whatever is being watched.
  followSun(map) {
    const {key}=this,cam=key.shadow.camera,reach=map?128:58
    if(cam.right!==reach) {
      Object.assign(cam,{left:-reach,right:reach,top:map?76:reach,bottom:map?-76:-reach,near:1,far:map?420:260})
      cam.updateProjectionMatrix()
    }
    const p=map?{x:0,z:0}:this.camera.position,grid=map?1:4
    // Move in whole steps so edges don't crawl.
    key.target.position.set(Math.round(p.x/grid)*grid,0,Math.round(p.z/grid)*grid)
    key.position.copy(key.target.position).addScaledVector(sunward,map?200:120)
  }
  draw(g,view,look,events,dt,{goal=null,blend=1}={}) {
    // Lower pixel cost only after sustained slow frames (integrated/software GPUs).
    if(dt>.04) this.slowFrames++
    else this.slowFrames=Math.max(0,this.slowFrames-1)
    if(this.slowFrames>=18 && this.resolution>.65){
      this.slowFrames=0
      this.resolution-=.2
      if(this.resolution<.7) this.renderer.shadowMap.enabled=false
      this.resize()
    }
    this.blend=blend
    const map=view==='command',field=view==='field'
    const cam=map?this.mapCamera:this.camera
    this.currentCamera=cam
    for(const o of this.overhead) o.visible=!map
    this.scene.fog.density=map?.0004:.0052
    this.scene.backgroundIntensity=map?.32:1
    this.padDots.visible=this.dots.visible=false
    if(!this.ending) this.updateUnits(g,dt)
    if(map) this.makeRoute(g.teams[0])
    if(field) {
      this.fieldView(g,look,dt)
      this.guide(g,goal)
    }
    this.effects(g,events,field)
    if(this.ending) this.explosion(dt)
    this.world.update(g,dt,map,cam.position)
    this.followSun(map)
    for(const rock of this.rocks) rock.rotation.y+=dt*.071
    this.particles(g,dt)
    this.renderer.info.reset()
    this.renderer.clear()
    this.renderer.render(this.scene,cam)
    if(field) {
      this.renderer.clearDepth()
      this.renderer.render(this.armScene,this.armCamera)
    }
  }
  screen(pt,y=0) {
    const cam=this.currentCamera
    const pos=new T.Vector3(pt.x,(pt.y||0)+y,pt.z).project(cam)
    return {x:(pos.x*.5+.5)*this.w,y:(.5-pos.y*.5)*this.h,visible:pos.z<1&&pos.z>-1}
  }
}
