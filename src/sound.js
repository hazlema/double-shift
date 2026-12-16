import {dist, direction, stride} from './game.js'

// Pre-render a small bank of impacts. Each contact has a broadband transient,
// an inharmonic set of steel resonances, and a slower pneumatic or deck tail.
const plate=[93,146,237,391,643,901,1420]
const latch=[298,469,821,1291,1858,2927]
const hull=[42,68,103,156,208,304,479]
export function machineSamples(rate) {
  const bank={}
  let seed=712931
  const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/2147483648-1}
  function make(name,duration,build) {
    const out=new Float32Array(Math.ceil(rate*duration))
    // A band of air or grit between two one-pole filters.
    function air(at,life,lo,hi,level,attack=.001) {
      const a=1-Math.exp(-Math.PI*2*lo/rate),b=1-Math.exp(-Math.PI*2*hi/rate)
      const start=Math.floor(at*rate),fall=Math.exp(-6/(life*rate)),rise=Math.exp(-1/(attack*rate))
      let slow=0,fast=0,env=level/Math.sqrt(b),edge=1
      for(let i=start;i<Math.min(out.length,start+rate*life);i++) {
        const n=random()
        slow+=a*(n-slow)
        fast+=b*(n-fast)
        out[i]+=(fast-slow)*env*(1-edge)
        env*=fall;edge*=rise
      }
    }
    function ring(at,life,modes,level,pitch=1) {
      modes.forEach((freq,index)=>{
        const delta=2*Math.PI*freq*pitch/rate
        const decay=Math.exp(-(5+index*.48)/(rate*life))
        let energy=level/(1+index*.58)
        const start=Math.floor(rate*at)
        for(let i=start;i<Math.min(out.length,start+rate*life);i++){
          out[i]+=Math.sin((i-start)*delta)*energy
          energy*=decay
        }
      })
    }
    build(air,ring,out)
    let peak=0
    for(let i=0;i<out.length;i++) {
      out[i]=Math.tanh(out[i])*Math.min(1,(out.length-i-1)/(.005*rate),i/(rate*.0006))
      peak=Math.max(peak,Math.abs(out[i]))
    }
    for(let i=0;i<out.length;i++) out[i]/=peak
    bank[name]=out
  }
  make('relay',.2,(air,ring)=>{
    air(0,.036,500,5900,1);ring(0,.09,latch,.3)
    air(.042,.055,180,2600,.8);ring(.042,.14,plate,.27)
  })
  make('step',.57,(air,ring)=>{
    air(0,.085,410,4600,.65);ring(.005,.24,plate,.32)
    air(.019,.31,34,480,1.08);ring(.022,.42,hull,.66,1.27)
    air(.071,.052,850,3900,.46);ring(.073,.17,latch,.13,.83)
    air(.125,.39,1200,6800,.19,.038)
  })
  for(const [name,size,tail] of [['runner',.84,.23],['sweeper',1.23,.48],['breaker',1.61,.68]]) {
    make(name,tail+.18,(air,ring)=>{
      air(0,.058,660,7400,.96);ring(.001,.146,latch,.28,1/size)
      air(.005,tail*.73,74,1450,1.13);ring(.006,tail,hull,.67,1.74/size)
      ring(.012,tail*.68,plate,.32,1.1/size)
      air(.023,tail,1200,7100,.44,.009)
      const reset=size*.11
      air(reset,.082,250,3200,.66);ring(reset,.17,plate,.36,.95/size)
      if(name==='breaker') {
        air(.257,.14,170,2300,.6);ring(.258,.38,hull,.45)
        air(.28,.5,1700,7500,.33,.05)
      }
    })
  }
  make('contact',.26,(air,ring)=>{
    air(0,.055,500,5300,.84);ring(.002,.23,latch,.52,.68);ring(.007,.19,plate,.39,1.8)
  })
  make('wreck',1.6,(air,ring)=>{
    air(0,.26,38,3500,1.34);ring(.006,.97,hull,.95)
    air(.04,1.32,18,230,1.43);air(.08,1.47,480,4800,.54,.08)
    for(let j=0;j<12;j++){
      const time=.09+j*.083+random()*.034,v=.73/(1+j*.21)
      air(time,.082,330,4600,v);ring(time,.39,j%2?plate:latch,v*.52,1+random()*.32)
    }
  })
  make('motor',3,(air,ring,out)=>{
    let hiss=0,low=0
    for(let i=0;i<out.length;i++){
      const phase=i/rate*Math.PI*2
      const rotor=phase*47+.15*Math.sin(phase*3)
      hiss+=.12*(random()-hiss)
      low+=.015*(hiss-low)
      const pulse=.81+.19*Math.sin(phase*8)
      const rumble=Math.sin(rotor)+.5*Math.sin(2*rotor)+.29*Math.sin(5*rotor)+.14*Math.sin(11*rotor)
      out[i]=.28*rumble*pulse+low*2.4+.28*hiss
    }
  })
  return bank
}

export class Sound {
  muted=false
  start(){
    if(!window.AudioContext || this.muted) return
    if(!this.ctx) {
      const c=this.ctx=new AudioContext()
      this.master=c.createGain()
      this.master.gain.value=.53
      this.master.connect(c.destination)
      this.bank={}
      for(const [name,data] of Object.entries(machineSamples(c.sampleRate))){
        const buffer=c.createBuffer(1,data.length,c.sampleRate)
        buffer.getChannelData(0).set(data)
        this.bank[name]=buffer
      }
      this.motor=this.emit('motor',0,0,1,true)
    }
    if(this.ctx.state==='suspended') this.ctx.resume().catch(()=>{})
  }
  quiet(){
    if(this.motor) this.motor.gain.setTargetAtTime(0,this.ctx.currentTime,.045)
    this.pilot=null
  }
  toggle(){
    this.muted=!this.muted
    this.start()
    if(this.master) this.master.gain.setTargetAtTime(this.muted?0:.53,this.ctx.currentTime,.012)
  }
  emit(name,volume,pan=0,rate=1,loop=false){
    if(!this.ctx||this.muted) return
    const c=this.ctx,gain=c.createGain(),pos=c.createStereoPanner(),source=c.createBufferSource()
    gain.gain.value=volume
    pos.pan.value=pan
    source.buffer=this.bank[name]
    source.playbackRate.value=loop?rate:rate*(.95+Math.random()*.1)
    source.loop=loop
    source.connect(pos).connect(gain).connect(this.master)
    source.start()
    return {gain:gain.gain,rate:source.playbackRate}
  }
  click(){this.emit('relay',.34)}
  play(events,g,yaw) {
    if(!this.ctx||this.muted) return
    const a=g.player.unit,t=this.ctx.currentTime
    if(a && !a.safe && g.winner===null){
      const step=Math.floor(a.walk/stride(a)+.3),heavy=a.kind==='breaker'
      const speed=Math.min(1,Math.hypot(a.vx,a.vz)/a.speed)
      if(this.pilot!==a) {
        this.pilot=a
        this.step=step
        this.emit('step',.45,0,.74)
      }
      if(step!==this.step){
        this.step=step
        this.emit('step',heavy?.55:.37,step%2?.24:-.24,heavy?.75:1.02)
      }
      this.motor.gain.setTargetAtTime(.067+.098*speed,t,.1)
      this.motor.rate.setTargetAtTime((heavy?.84:1)+speed*.31,t,.13)
    } else if(this.pilot) this.quiet()
    for(const {type,a:unit,source,to,id} of events){
      if(type==='end') this.emit('wreck',.92,0,.72)
      if(!a||a.safe) continue
      const self=unit===a,local=source===a
      const point=unit||to,range=point?dist(a,point):0
      const pan=point?Math.sin(direction(a,point)-yaw)*.82:0
      if(type==='shot') {
        if(self) this.emit(unit.kind,.68,.08)
        else if(range<27 && !unit.wave && !(t<this.nextDistant)) {
          this.nextDistant=t+.085
          this.emit(unit.kind==='turret'?'runner':unit.kind,.23/(1+range*.13),pan,.87)
        }
      }
      if(type==='hit' && (local||self) && !(t<this.nextContact)) {
        this.nextContact=t+.102
        this.emit('contact',self?.32:.22,self?Math.sin(direction(a,source)-yaw)*.75:pan,self?.59:1)
      }
      if(type==='kill'||type==='blast') {
        const major=unit?.kind==='harvester'||self
        if(major||local||range<17 && !(t<this.nextWreck)){
          this.nextWreck=t+.43
          this.emit('wreck',major?.75:local?.41:.16,pan,major?.84:1.18)
        }
      }
      if((type==='delivery'||type==='escort') && !id) this.emit('relay',.25)
    }
  }
}
