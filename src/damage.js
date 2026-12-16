import { clamp } from './game.js'

// Use match time so pausing freezes the cue. A volley refreshes the stain
// and tracks the latest attacker without replaying the bright flash.
export class DamageCue {
  last=-Infinity
  start=-Infinity
  loss=0
  angle=0

  hit(time,angle,damage) {
    const fresh=time-this.last>=.55
    if(fresh) {
      this.start=time
      this.loss=0
    }
    this.loss+=damage
    this.last=time
    this.angle=angle
    return fresh
  }
  flash(time) { return clamp(1-(time-this.start-.08)/.24,0,1) }
  stain(time) { return clamp(1-(time-this.last-.23)/.77,0,1) }
}

// Paint directly onto the visor only on impact. Local +Y points inward
// from each edge. Later hits add small streaks to the existing spray.
export function splatter(canvas,angle,fresh) {
  if(fresh) {
    const scale=Math.min(1,1600/Math.max(innerWidth,innerHeight))
    canvas.width=Math.round(innerWidth*scale)
    canvas.height=Math.round(innerHeight*scale)
  }
  const {width:w,height:h}=canvas
  const ctx=canvas.getContext('2d'),size=Math.min(w,h),rand=Math.random
  const tau=2*Math.PI
  function drop(x,y,r,stretch,tilt) {
    ctx.fillStyle=rand()<.5?'#390005eb':'#780304eb'
    ctx.beginPath()
    ctx.ellipse(x,y,r,r*stretch,tilt,0,tau)
    ctx.fill()
    if(r>2 && r<9) {
      ctx.fillStyle='#ff806450'
      ctx.beginPath()
      ctx.ellipse(x-r*.32,y-r*.43,r*.09,r*.23,tilt+.45,0,tau)
      ctx.fill()
    }
  }
  function streak(x,r,slope,depth) {
    const end=x+slope*depth,tilt=-Math.atan(slope)
    ctx.fillStyle='#530005e0'
    ctx.beginPath()
    ctx.moveTo(x-r,0)
    ctx.lineTo(end,depth)
    ctx.lineTo(x+r,0)
    ctx.fill()
    drop(end,depth,r*.42,1.85,tilt)
    for(let i=0;i<14;i++) {
      const y=depth*(.2+rand()*1.3)
      drop(x+slope*y+(rand()-.5)*r*4,y,r*(.05+.45*rand()**3),1+rand()*2,tilt)
    }
  }
  function spray(x,r) {
    for(let i=0;i<16;i++) {
      const slope=(rand()-.5)*2.8
      streak(x+slope*r*.57,r*(.04+rand()*.16),slope,r*(.18+rand()**2*1.34))
    }
    for(let i=0;i<130;i++) {
      const slope=(rand()-.5)*1.95
      const depth=r*(.34+rand()**2*2.8)
      const radius=r*(.012+.15*rand()**4)/(1+depth/r*.59)
      drop(x+slope*depth,depth,radius,1+rand()**3*2.8,-Math.atan(slope))
    }
  }
  for(let side=0;side<4;side++) {
    const rotation=side*Math.PI/2,span=side%2?h:w
    const weight=Math.max(0,Math.cos(angle-rotation))
    ctx.save()
    ctx.translate(w/2,h/2)
    ctx.rotate(rotation)
    ctx.translate(0,-(side%2?w:h)/2)
    if(fresh) {
      ctx.globalAlpha=.82
      for(const sign of [-1,1]) spray(sign*span*(.18+rand()*.26),size*(.05+rand()*.036))
    }
    if(weight>.38) {
      ctx.globalAlpha=1
      const center=Math.sin(angle-rotation)*span*.38
      if(fresh) spray(center,size*.094*weight)
      else streak(center+span*(rand()-.5)*.47,size*.006,(rand()-.5)*1.6,size*(.04+rand()*.14))
    }
    ctx.restore()
  }
}
