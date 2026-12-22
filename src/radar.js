// Minimap. The floor plan is painted once from the same boxes the game
// collides with. Blips are redrawn a few times a second.
import { solids, relays, bounds, top } from './map.js'
import { dist, GUARD } from './game.js'

const colors=['#ff9b39','#cc9cff']
const W=bounds.x+4,H=bounds.z+2
let plan=null
function paint(scale) {
  const c=document.createElement('canvas')
  c.width=Math.round(W*2*scale);c.height=Math.round(H*2*scale)
  const ctx=c.getContext('2d')
  ctx.scale(scale,scale)
  ctx.translate(W,H)
  // Low floors first, so catwalks cover what is under them.
  for(const s of [...solids].sort((a,b)=>a.y1-b.y1)) {
    if(s.skin==='rail') continue
    const tall=s.skin==='crate'||['wall','hull'].includes(s.skin)&&s.top!=='tread'
    const steps=s.slope===undefined?1:8,w=(s.x1-s.x0)/steps
    for(let i=0;i<steps;i++) {
      const y=top(s,s.x0+w*(i+.5)),light=Math.max(0,Math.min(1,(y+6.5)/15))
      ctx.fillStyle=tall?'#1a242b':`hsl(${206-light*170*(light>.7)} ${26-light*12}% ${15+light*30}%)`
      ctx.fillRect(s.x0+w*i,s.z0,w+.3,s.z1-s.z0)
    }
  }
  return c
}
// Night only shows up close to a friendly unit, or just after firing.
const seen=(g,a)=>g.time-a.shotAt<1.2&&a.shotAt>0 || g.entities.some(b=>b.team===0&&b.speed&&!b.safe&&dist(a,b)<32)
export function radar(canvas,g,look,goal) {
  const box=canvas.getBoundingClientRect(),ratio=Math.min(2,devicePixelRatio)
  const w=Math.round(box.width*ratio),h=Math.round(box.height*ratio)
  if(!w) return
  if(canvas.width!==w||canvas.height!==h) {canvas.width=w;canvas.height=h}
  const scale=w/(W*2)
  if(!plan||plan.width!==Math.round(W*2*scale)) plan=paint(scale)
  const ctx=canvas.getContext('2d')
  ctx.clearRect(0,0,w,h)
  ctx.globalAlpha=.92
  ctx.drawImage(plan,0,0)
  ctx.globalAlpha=1
  ctx.save()
  ctx.scale(scale,scale)
  ctx.translate(W,H)
  const u=w/264/scale       // one CSS-ish pixel in metres
  const dot=(x,z,r,color)=>{ctx.fillStyle=color;ctx.beginPath();ctx.arc(x,z,r*u,0,7);ctx.fill()}
  relays.forEach((r,i)=>{
    const {owner,control,contested}=g.relays[i]
    ctx.lineWidth=2*u
    ctx.strokeStyle=owner===null?'#dfeaf0':colors[owner]
    ctx.fillStyle=owner===null?'#dfeaf022':colors[owner]+'66'
    ctx.beginPath();ctx.arc(r.x,r.z,r.radius,0,7);ctx.fill();ctx.stroke()
    if(Math.abs(control)<1&&control) {
      ctx.strokeStyle=contested?'#fff':colors[control>0?0:1]
      ctx.lineWidth=3*u
      ctx.beginPath();ctx.arc(r.x,r.z,r.radius+2.4,-Math.PI/2,-Math.PI/2+Math.abs(control)*Math.PI*2);ctx.stroke()
    }
  })
  for(const a of g.entities) {
    if(a.hp<=0||a.safe||a.seat?.human) continue
    const c=colors[a.team]
    if(a.kind==='clock') {
      if(!g.lesson && !g.exposed(a.team)) {
        ctx.fillStyle=c+'2e';ctx.strokeStyle=c;ctx.lineWidth=1.3*u
        ctx.beginPath();ctx.arc(a.x,a.z,a.radius+GUARD.reach,0,7);ctx.fill();ctx.stroke()
      }
      ctx.fillStyle=c
      ctx.fillRect(a.x-5,a.z-5,10,10)
    } else if(a.kind==='turret') {
      ctx.strokeStyle=c;ctx.lineWidth=1.5*u
      ctx.strokeRect(a.x-1.8*u,a.z-1.8*u,3.6*u,3.6*u)
    } else if(a.team && a.kind!=='harvester' && !seen(g,a)) continue
    else if(a.kind==='harvester') {
      ctx.fillStyle=c;ctx.strokeStyle='#0a1014';ctx.lineWidth=u
      ctx.beginPath();ctx.rect(a.x-4*u,a.z-2.5*u,8*u,5*u);ctx.fill();ctx.stroke()
    } else dot(a.x,a.z,a.wave?1.3:2.6,c)
  }
  if(goal?.target) {
    const {x,z}=goal.target
    ctx.strokeStyle='#ffe28a';ctx.lineWidth=1.6*u
    const r=(7+Math.sin(performance.now()/170)*1.4)*u
    ctx.beginPath();ctx.arc(x,z,r,0,7);ctx.stroke()
  }
  const p=g.player.unit
  if(p) {
    ctx.translate(p.x,p.z)
    ctx.rotate(look.yaw)
    ctx.fillStyle='#ffffff26'
    ctx.beginPath();ctx.moveTo(0,0);ctx.arc(0,0,30,-.62,.62);ctx.fill()
    ctx.fillStyle='#fff';ctx.strokeStyle='#0a1014';ctx.lineWidth=u
    ctx.beginPath();ctx.moveTo(6*u,0);ctx.lineTo(-4*u,3.8*u);ctx.lineTo(-2*u,0);ctx.lineTo(-4*u,-3.8*u);ctx.closePath();ctx.fill();ctx.stroke()
  }
  ctx.restore()
}
