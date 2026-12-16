import * as T from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { clamp, stride, eye, engine, terminal, units } from './game.js'

const models={}
const names=['engine','gantry','rock','pile','deck','rail','runner_arm','sweeper_arm','breaker_arm',
  ...['clock','runner','breaker','sweeper','minion','turret','terminal','pad','harvester'].flatMap(k=>[k+'0',k+'1'])]

const colorTeam=['#f6a24c','#bb87f6']

// Tile the same grain in local units across the flat faces of the model kit.
// The pale paint scuffs also make the exposed metal catch the work lights.
function millFinish(){
  const c=document.createElement('canvas')
  c.width=c.height=512
  const ctx=c.getContext('2d')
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
  await Promise.all(names.map(async name=>{
    const path='./models/'+name+'.glb'
    const gltf=await loader.loadAsync(window.shiftModels?.[name]||path)
    gltf.scene.traverse(o=>{
      if(!o.isMesh) return
      projectPaint(o.geometry,name.endsWith('_arm')?1.06:name==='deck'?.24:.46)
      o.material=metal
      o.castShadow=true
      o.receiveShadow=true
    })
    models[name]=gltf.scene
  }))
}
function model(name,parent,x=0,z=0,y=0,angle=0) {
  const o=models[name].clone()
  o.position.set(x,y,z)
  o.rotation.y=angle
  parent.add(o)
  return o
}
function lights(scene,shadows) {
  const key=new T.DirectionalLight(0xffddaf,4.36)
  key.position.set(24,37,-33)
  const fill=new T.HemisphereLight(0xc9e2ff,0x746960,1.56)
  const rim=new T.DirectionalLight(0xaadfff,2.35)
  rim.position.set(-12,5,8)
  scene.add(fill,key,rim)
  if(shadows) {
    key.castShadow=true
    key.shadow.mapSize.set(2048,2048)
    Object.assign(key.shadow.camera,{left:-50,right:50,top:32,bottom:-32,near:1,far:120})
    key.shadow.normalBias=.028
    key.shadow.bias=-.0003
    key.shadow.camera.updateProjectionMatrix()
  }
}
// All sky pixels are created locally, once. Stars stay fixed as the player turns.
function skyTexture(){
  const c=document.createElement('canvas')
  c.width=3072
  c.height=1536
  const ctx=c.getContext('2d')
  const grad=ctx.createLinearGradient(0,0,0,c.height)
  ;[[0,'#03080d'],[.34,'#08131e'],[.51,'#273541'],[.65,'#071219'],[1,'#050b10']].forEach(([n,s])=>grad.addColorStop(n,s))
  ctx.fillStyle=grad
  ctx.fillRect(0,0,c.width,c.height)
  let seed=608
  function rand(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}
  function glow(x,y,r,color){
    const g=ctx.createRadialGradient(x,y,0,x,y,r)
    g.addColorStop(0,color)
    g.addColorStop(1,'transparent')
    ctx.fillStyle=g
    ctx.fillRect(x-r,y-r,r*2,r*2)
  }
  ctx.globalCompositeOperation='lighter'
  for(let i=0;i<360;i++) {
    const x=rand()*3072,y=635+Math.sin(x/240)*106+(rand()-.5)*190
    glow(x,y,20+rand()*104,i%2?'#6f878f0d':'#6e99bb0d')
  }
  for(let i=0;i<3900;i++){
    const x=rand()*3072,y=rand()*1536,r=rand()**5*.87+.22
    ctx.fillStyle='rgba(223,237,255,'+(.24+rand()*.75)+')'
    ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fill()
  }
  ctx.globalCompositeOperation='source-over'
  function planet(x,y,r,col) {
    ctx.save()
    ctx.shadowColor=col
    ctx.shadowBlur=30
    ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2)
    const g=ctx.createRadialGradient(x-r*.26,y-r*.45,0,x,y,r)
    ;['#0b1016','#122335','#365461',col,'#ddfaff'].forEach((s,i)=>g.addColorStop([0,.78,.96,.994,1][i],s))
    ctx.fillStyle=g
    ctx.fill()
    ctx.clip()
    ctx.shadowBlur=0
    // Warped, layered cloud cover, compressed toward the planet's limb.
    const tile=document.createElement('canvas')
    tile.width=tile.height=256
    const brush=tile.getContext('2d'), noise=brush.createImageData(256,256)
    for(let i=0;i<noise.data.length;i+=4) {
      const v=Math.floor(rand()*256)
      noise.data[i]=noise.data[i+1]=noise.data[i+2]=v
      noise.data[i+3]=255
    }
    brush.putImageData(noise,0,0)
    ctx.translate(x,y)
    ctx.rotate(-.29)
    ctx.globalCompositeOperation='soft-light'
    for(let i=0;i<6;i++){
      ctx.globalAlpha=.22-i*.024
      const size=2*r/(1<<i)
      for(let yy=-r;yy<r;yy+=size*.5)
        for(let xx=-r;xx<r;xx+=size) ctx.drawImage(tile,xx,yy,size,size*.5)
    }
    ctx.globalCompositeOperation='source-over'
    ctx.globalAlpha=1
    for(let i=0;i<340;i++){
      const u=rand()*2-1, v=rand()*.65+.33
      const h=Math.sqrt(1-u*u)
      let xx=r*u, yy=-r*h*v, alpha=(v**4)*rand()
      const length=rand()*r*.12
      for(let j=0;j<24;j++) {
        const q=.02+rand()
        ctx.fillStyle='rgba(187,218,235,'+(.086*alpha)+')'
        ctx.beginPath()
        ctx.ellipse(xx,yy,1+q*length*.12,.54+q*r*.003,Math.asin(u),0,Math.PI*2)
        ctx.fill()
        xx+=length*h/19
        yy+=length*u/19+(rand()-.5)*r*.009
      }
    }
    ctx.restore()
  }
  planet(1240,1164,577,'#96dcf4')
  planet(2754,867,248,'#e0ab7c')
  const tex=new T.CanvasTexture(c)
  tex.colorSpace=T.SRGBColorSpace
  return tex
}
function softDot(){
  const c=document.createElement('canvas')
  c.width=c.height=96
  const ctx=c.getContext('2d'), g=ctx.createRadialGradient(48,48,0,48,48,48)
  g.addColorStop(0,'white')
  g.addColorStop(.3,'#ffffffa0')
  g.addColorStop(1,'#ffffff00')
  ctx.fillStyle=g
  ctx.fillRect(0,0,96,96)
  return new T.CanvasTexture(c)
}

const sparkGeo=new T.BoxGeometry(1,1,1), orbGeo=new T.IcosahedronGeometry(.28,1)
const flat={}
function basic(color) {return flat[color]??=new T.MeshBasicMaterial({color})}
function trace(a,b,r,col){
  const from=new T.Vector3(a.x,a.y,a.z),to=new T.Vector3(b.x,b.y,b.z)
  const o=new T.Mesh(sparkGeo,basic(col))
  o.position.copy(from).lerp(to,.5)
  o.scale.set(r,r,from.distanceTo(to))
  o.lookAt(to)
  return o
}
export class Deck {
  constructor(canvas){
    this.renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:true,powerPreference:'high-performance'})
    this.renderer.setClearColor(0x000000,0)
    this.renderer.shadowMap.enabled=true
    this.renderer.shadowMap.type=T.PCFShadowMap
    this.renderer.autoClear=false
    this.resolution=1
    this.slowFrames=0
    this.dot=softDot()
    this.blob=new T.MeshBasicMaterial({map:this.dot,color:0x080c20,transparent:true,opacity:.82,depthWrite:false})
    this.ground=new T.PlaneGeometry(1,1)
    this.scene=new T.Scene()
    this.scene.fog=new T.FogExp2(0x34434f,.0072)
    this.camera=new T.PerspectiveCamera(67,1,.045,465)
    this.mapCamera=new T.PerspectiveCamera(40,1,.1,400)
    this.armCamera=new T.PerspectiveCamera(55,1,.02,12)
    this.armScene=new T.Scene()
    this.padDots=new T.Group()
    this.scene.add(this.padDots)
    this.mapCamera.position.set(0,68,35)
    this.mapCamera.lookAt(0,0,2)
    lights(this.scene,true)
    lights(this.armScene,false)
    this.armCamera.lookAt(1,0,0)
    this.arms={}
    this.displays=new Map()
    this.fx=[]
    this.rocks=[]
    this.sky=new T.Mesh(new T.SphereGeometry(260,64,48),new T.MeshBasicMaterial({map:skyTexture(),fog:false,side:T.BackSide,depthWrite:false}))
    this.sky.renderOrder=-1
    this.scene.add(this.sky)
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
    const world=this.scene
    for(let i=0;i<16;i++){
      const x=i*5.5-41.25
      const deck=model('deck',world,x)
      deck.traverse(o=>{o.castShadow=false})
      for(const sign of [-1,1]) model('rail',world,x,sign*13)
    }
    for(let team=0;team<2;team++){
      const sign=team?-1:1
      for(const z of [-6.8,6.8]) model('pad'+team,world,-30*sign,z)
      model('terminal'+team,world,terminal.x*sign,terminal.z,0,Math.PI*team)
      const safe=model('pile',world,-23*sign,-10)
      this.ballShadow(safe,2.5)
      this.halo(safe,0xffac2e,0,1.2,0,1.9)
      // Painted team chevrons and lit running strips.
      for(let i=0;i<5;i++) for(const s of [-1,1]) {
        const x=(-32+5.5*i)*sign
        const mark=new T.Mesh(sparkGeo,basic(colorTeam[team]))
        mark.position.set(x,.034,s*.61)
        mark.rotation.y=-.61*s*sign
        mark.scale.set(.11,.012,1.14)
        world.add(mark)
        const light=mark.clone()
        light.rotation.y=0
        light.position.set(x,.4,12.63*s)
        light.scale.set(2.8,.072,.05)
        world.add(light)
      }
    }
    const wreck=model('engine',world,engine.x,engine.z)
    this.ballShadow(wreck,3.8)
    this.halo(wreck,0xff7c25,0,3,1.6,4.5)
    model('pile',world,0,-7.75).scale.setScalar(1.3)
    this.gantries=new T.Group()
    world.add(this.gantries)
    for(const x of [-22,20]) {
      const bridge=model('gantry',this.gantries,x,0,0,x>0?Math.PI:0)
      for(const sign of [-1,1]) {
        this.halo(bridge,0xffcc83,0,10.72,sign*14.95,4.3)
        const lamp=new T.Mesh(sparkGeo,basic('#ffe3b6'))
        lamp.position.set(0,10.72,sign*15.1)
        lamp.scale.set(3.2,.29,.28)
        bridge.add(lamp)
      }
    }
    for(let i=0;i<19;i++){
      const a=i*2.39996
      const rock=model('rock',world,Math.sin(a)*91,Math.cos(a)*57,(Math.sin(i*13)*31)+5)
      rock.rotation.set(i*.6,i*.03,i)
      rock.scale.setScalar(.22+2.4*Math.pow(.5+.5*Math.sin(i*3.75),3))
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
    const a=this.w/this.h, halfWidth=Math.max(50,29*a)
    this.mapCamera.aspect=a
    this.mapCamera.fov=2*Math.atan(halfWidth/(a*68))*180/Math.PI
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
  }
  clearFx(){
    for(const f of this.fx) {this.scene.remove(f.o);if(f.light) f.o.material.dispose()}
    this.fx.length=0
  }
  makeUnit(a){
    const o=model(a.kind+a.team,this.scene,a.x,a.z)
    const paint=metal.clone()
    const parts={}
    o.traverse(p=>{ if(p.isMesh) {p.material=paint;parts[p.name]=p} })
    const shadow=this.ballShadow(o,a.radius)
    const glow=a.kind==='clock'?this.halo(o,colorTeam[a.team],3.45,3.93,0,4.8):
      a.kind==='harvester'?this.halo(o,colorTeam[a.team],1.14,2.78,0,2.4):null
    const d={o,paint,parts,shadow,glow}
    this.displays.set(a,d)
    return d
  }
  updateUnits(g,dt){
    for(const [a,{o,paint,glow,parts}] of this.displays) if(!g.entities.includes(a)){
      if(a.kind==='harvester' && a.hp===0 && g.time-a.hitAt<2.2) {
        const age=g.time-a.hitAt
        const buckle=1-Math.exp(-age*8)
        o.rotation.x=.31*buckle
        o.rotation.z=-.17*buckle
        o.position.y=-.56*buckle-3.9*Math.max(0,age-1.38)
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
      const {o,paint,parts}=this.displays.get(a)||this.makeUnit(a)
      o.visible=!a.safe && !a.seat?.human
      o.position.set(a.x,0,a.z)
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
        const speed=clamp(Math.hypot(a.vx,a.vz)/a.speed,0,1)
        const cycle=Math.cos(phase)*speed
        parts.legL.rotation.z=cycle*.44
        parts.legR.rotation.z=-cycle*.44
        parts.legL.position.y=(parts.legL.userData.h??=parts.legL.position.y)+Math.max(0,lift)*.17*speed
        parts.legR.position.y=(parts.legR.userData.h??=parts.legR.position.y)+Math.max(0,-lift)*.17*speed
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
      const flash=Math.max(0,1-(g.time-a.hitAt)*9)
      paint.emissive.setRGB(flash*.16,flash*.074,flash*.02)
    }
  }
  makeRoute(t){
    this.padDots.visible=true
    if(this.route===t.next) return
    this.route=t.next
    this.padDots.clear()
    const {x,z}=t.piles[t.next]
    const n=t.next==='safe'?8:24
    for(let i=0;i<=n;i++){
      const dot=new T.Mesh(orbGeo,basic(0xffdb74))
      dot.position.set(t.depot.x+(x-t.depot.x)*i/n,.54,t.depot.z+(z-t.depot.z)*i/n)
      dot.scale.setScalar(.81)
      this.padDots.add(dot)
    }
  }
  burst(at,count,col,power=1) {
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
  effects(events,field) {
    for(const e of events) {
      const {type,a,from,to}=e
      if(type==='shot' && a.kind!=='sweeper') {
        if(a.seat?.human && field) {
          const p=new T.Vector3(.24,-.2,-.74).applyQuaternion(this.camera.quaternion).add(this.camera.position)
          from.x=p.x;from.y=p.y;from.z=p.z
        }
        if(a.wave || !a.seat?.human && Math.round(a.shotAt/a.period)%3) continue
        const line=trace(from,to,a.kind==='breaker'?.054:.018,a.team?'#c99efa':'#fbd398')
        this.fx.push({o:line,ttl:.072})
        this.scene.add(line)
        this.burst(to,3,'#ffad4c',.58)
      }
      if(type==='kill'){
        const at={x:a.x,y:a.height*.56,z:a.z}
        this.burst(at,a.wave?6:18,'#e49750',a.wave?.72:1.25)
        this.flash(at,'#ffad4c',a.wave?2:6,.22)
        if(a.kind==='harvester') {
          this.burst(at,34,'#bf641c',2.1)
          this.flash(at,'#f38934',12,.55)
          for(let j=0;j<12;j++) {
            const o=new T.Mesh(sparkGeo,basic(j%2?'#493728':'#5b5753'))
            o.position.set(at.x,1.7,at.z)
            o.scale.set(.12+Math.random()*.39,.16,.43)
            this.fx.push({o,vel:new T.Vector3(Math.random()*8-4,Math.random()*5+2,Math.random()*8-4),debris:true,ttl:1.8})
            this.scene.add(o)
          }
        }
      }
      if(type==='blast') {
        this.burst(to,26,colorTeam[e.source.team],1.8)
        this.flash(to,'#ffcb62',10,.24)
      }
      if(type==='end') {
        const {loser}=e
        this.ending={loser,elapsed:0}
        const at={x:loser.x-Math.sign(loser.x)*4,y:5,z:0}
        this.burst(at,120,'#ff9526',3)
        this.flash(at,'#ffbb51',45,1.18)
      }
    }
  }
  particles(g,dt) {
    for(const shell of g.shells) {
      if(!shell.orb) {
        shell.orb=new T.Mesh(orbGeo,basic(colorTeam[shell.source.team]))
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
          if(f.o.position.y<.125){
            f.o.position.y=.125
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
    this.camera.position.set(loser.x-sign*(14+elapsed*6),6+elapsed*3,9+elapsed*2)
    this.camera.lookAt(loser.x,4,0)
    this.ending.elapsed+=dt
  }
  fieldView(g,look,dt){
    const a=g.player.unit
    if(!a) return
    const shake=Math.max(0,1-(g.time-a.shotAt)*8)
    const hurt=Math.max(0,1-(g.time-a.hitAt)*5)
    const cam=this.camera
    const phase=(a.walk/stride(a)+.3)*Math.PI
    const plant=Math.pow(Math.abs(Math.cos(phase)),5)
    const speed=clamp(Math.hypot(a.vx,a.vz)/a.speed,0,1)
    if(this.pilot!==a) {
      this.pilot=a
      this.sway=0;this.lastYaw=look.yaw;this.pace=0
    }
    const damp=Math.exp(-dt*12)
    this.sway=clamp(this.sway*damp+(look.yaw-this.lastYaw)*.17,-.078,.078)
    this.lastYaw=look.yaw
    this.pace=speed+(this.pace-speed)*damp
    const bob=(.4-plant)*this.pace
    const pound=a.kind==='breaker'?1.35:1
    cam.position.set(a.x,eye(a)+bob*.054*pound,a.z)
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
    arm.position.set(.79+(punch?.125:-.047)*shake,-.302+bob*.027+shake*.014,
      right+Math.sin(phase)*.022*this.pace-this.sway*.71)
    arm.rotation.set(-this.sway,.245+this.sway,.096+shake*.046+bob*.025,'YXZ')
  }
  draw(g,view,look,events,dt) {
    // Lower pixel cost only after sustained slow frames (integrated/software GPUs).
    if(dt>.04) this.slowFrames++
    else this.slowFrames=Math.max(0,this.slowFrames-1)
    if(this.slowFrames>=18 && this.resolution>.65){
      this.slowFrames=0
      this.resolution-=.2
      if(this.resolution<.7) this.renderer.shadowMap.enabled=false
      this.resize()
    }
    const map=view==='command',field=view==='field'
    const cam=map?this.mapCamera:this.camera
    this.currentCamera=cam
    this.gantries.visible=!map
    this.padDots.visible=false
    if(!this.ending) this.updateUnits(g,dt)
    if(map) this.makeRoute(g.teams[0])
    if(field) this.fieldView(g,look,dt)
    this.effects(events,field)
    if(this.ending) this.explosion(dt)
    this.sky.position.copy(cam.position)
    for(const rock of this.rocks) rock.rotation.y+=dt*.071
    this.particles(g,dt)
    this.renderer.clear()
    this.renderer.render(this.scene,cam)
    if(field) {
      this.renderer.clearDepth()
      this.renderer.render(this.armScene,this.armCamera)
    }
  }
  screen(pt,y=0) {
    const cam=this.currentCamera
    const pos=new T.Vector3(pt.x,y,pt.z).project(cam)
    return {x:(pos.x*.5+.5)*this.w,y:(.5-pos.y*.5)*this.h,visible:pos.z<1&&pos.z>-1}
  }
}
