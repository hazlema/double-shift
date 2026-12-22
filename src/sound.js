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
  make('jump',.34,(air,ring)=>{
    air(0,.12,300,2600,.9);ring(0,.2,plate,.3,.8)
    air(.03,.26,900,6400,.5,.02)
  })
  make('land',.62,(air,ring)=>{
    air(0,.09,300,3900,.9);ring(.002,.4,hull,.95,.9)
    air(.01,.4,30,360,1.2);ring(.03,.24,plate,.3,.7)
    air(.09,.4,1100,6000,.24,.03)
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
  // The clock tower's arc, and its shield dropping or coming back.
  make('strike',.62,(air,ring,out)=>{
    air(0,.04,1800,9500,1.2);ring(0,.12,latch,.35,2.1)
    let phase=0
    for(let i=0;i<out.length;i++) {
      const t=i/rate
      phase+=(1500*Math.exp(-t*13)+95)/rate
      out[i]+=(phase%1-.5)*1.3*Math.exp(-t*9)*(.7+.3*Math.sign(Math.sin(t*754)))
    }
    air(.02,.5,260,5200,.6);ring(.01,.5,hull,.5,1.2)
  })
  for(const [name,from,to] of [['drop',520,46],['raise',70,430]]) make(name,1.5,(air,ring,out)=>{
    let phase=0
    for(let i=0;i<out.length;i++) {
      const t=i/out.length
      phase+=from*(to/from)**(t**.7)/rate*Math.PI*2
      out[i]+=(Math.sin(phase)+.5*Math.sin(phase*2.01)+.3*Math.sin(phase*3.02))*.55*(1-t)**1.4*Math.min(1,t*14)
    }
    if(name==='drop') {air(0,.09,500,7000,1);ring(0,.6,plate,.4,.7);air(.05,1.2,900,6500,.35,.02)}
    else {air(.1,1.2,700,5200,.28,.3);ring(.95,.5,latch,.3,1.4)}
  })
  return bank
}

const files=['match','menu','ambience','pad','dash','taken','lost','repair','overcharge','scrap',
  ...['first','multi2','multi3','multi4','multi5','spree15','taken','lost','overcharge','overtime','day','night'].map(n=>'say-'+n)]
// Tracks overlap by this much so a loop never clicks or gaps.
const BLEND=1.6
export class Sound {
  muted=false
  music=.55
  bank={}
  start(){
    if(!window.AudioContext || this.muted) return
    if(!this.ctx) {
      const c=this.ctx=new AudioContext()
      this.master=c.createGain()
      this.master.gain.value=.53
      this.master.connect(c.destination)
      this.score=c.createGain()
      this.score.gain.value=this.music
      this.score.connect(this.master)
      for(const [name,data] of Object.entries(machineSamples(c.sampleRate))){
        const buffer=c.createBuffer(1,data.length,c.sampleRate)
        buffer.getChannelData(0).set(data)
        this.bank[name]=buffer
      }
      this.motor=this.emit('motor',0,0,1,true)
      for(const name of files) this.load(name)
    }
    if(this.ctx.state==='suspended') this.ctx.resume().catch(()=>{})
  }
  // Recorded clips stream in behind the synthesized ones. A missing file is
  // simply never heard.
  async load(name) {
    try {
      const response=await fetch(window.shiftAudio?.[name]||'./audio/'+name+'.mp3')
      this.bank[name]=await this.ctx.decodeAudioData(await response.arrayBuffer())
      if(name===this.track) this.roll()
    } catch(error) {console.warn('Sound unavailable: '+name,error)}
  }
  // Background track: 'menu', 'match' or null.
  tune(track) {
    if(track===this.track) return
    this.fade(1.1)
    this.track=track
    if(this.bank[track]) this.roll()
  }
  fade(seconds) {
    clearTimeout(this.again)
    if(!this.deckA) return
    const {gain,source}=this.deckA,t=this.ctx.currentTime
    gain.gain.cancelScheduledValues(t)
    gain.gain.setTargetAtTime(0,t,seconds/4)
    source.stop(t+seconds)
    this.deckA=null
  }
  roll() {
    const c=this.ctx,buffer=this.bank[this.track]
    if(!c||!buffer) return
    const gain=c.createGain(),source=c.createBufferSource(),t=c.currentTime
    source.buffer=buffer
    gain.gain.setValueAtTime(0,t)
    gain.gain.linearRampToValueAtTime(1,t+BLEND)
    gain.gain.setValueAtTime(1,t+buffer.duration-BLEND)
    gain.gain.linearRampToValueAtTime(0,t+buffer.duration)
    source.connect(gain).connect(this.score)
    source.start()
    this.deckA={gain,source}
    this.again=setTimeout(()=>this.roll(),(buffer.duration-BLEND)*1000)
  }
  volume(value) {
    this.music=value
    this.score?.gain.setTargetAtTime(value,this.ctx.currentTime,.05)
  }
  // The announcer talks over the music, one line at a time.
  say(name) {
    const line=this.bank['say-'+name]
    if(!line||!this.ctx||this.muted) return
    const t=this.ctx.currentTime
    if(this.talking>t+1.2) return
    const at=Math.max(t,this.talking||0),gain=this.score.gain
    const source=this.ctx.createBufferSource()
    source.buffer=line
    source.connect(this.master)
    source.start(at)
    this.talking=at+line.duration+.12
    gain.setTargetAtTime(this.music*.4,at,.05)
    gain.setTargetAtTime(this.music,this.talking,.3)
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
    if(!this.ctx||this.muted||!this.bank[name]) return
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
    this.air??=this.emit('ambience',.32,0,1,true)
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
      this.motor.gain.setTargetAtTime(.05+.08*speed,t,.1)
      this.motor.rate.setTargetAtTime((heavy?.84:1)+speed*.31,t,.13)
    } else if(this.pilot) this.quiet()
    for(const event of events){
      const {type,a:unit,source,to,id}=event
      if(type==='end') {
        this.emit('wreck',.92,0,.72)
        this.say(event.loser.team?'day':'night')
      }
      if(type==='whistle') this.say('overtime')
      if(type==='shield') this.emit(event.open?'drop':'raise',id&&event.open?.62:.46)
      if(type==='quota') this.emit('taken',.4,0,id?.7:1.2)
      if(type==='streak') this.say(event.key)
      if(type==='relay' && !id) {
        this.emit(event.what,.5)
        this.say(event.what)
      }
      if(!a||a.safe) continue
      const self=unit===a,local=source===a
      const point=unit||to,range=point?dist(a,point):0
      const pan=point?Math.sin(direction(a,point)-yaw)*.82:0
      if(type==='shot') {
        if(self) this.emit(unit.kind,.68,.08)
        else if(range<40 && !unit.wave && !(t<this.nextDistant)) {
          this.nextDistant=t+.085
          this.emit(unit.kind==='turret'?'runner':unit.kind,.23/(1+range*.13),pan,.87)
        }
      }
      if(type==='hit' && (local||self) && !(t<this.nextContact)) {
        this.nextContact=t+.102
        this.emit('contact',self?.32:.22,self?Math.sin(direction(a,source)-yaw)*.75:pan,self?.59:1)
      }
      if(type==='strike') {
        const hurt=event.target===a,near=Math.min(range,dist(a,event.target))
        if(near<55) this.emit('strike',hurt?.85:.5/(1+near*.06),pan)
      }
      if(type==='kill'||type==='blast') {
        const major=unit?.kind==='harvester'||self
        if(major&&range<60||local||range<22 && !(t<this.nextWreck)){
          this.nextWreck=t+.43
          this.emit('wreck',major?.75:local?.41:.16,pan,major?.84:1.18)
        }
      }
      if(type==='jump' && self) this.emit('jump',.3)
      if(type==='land' && self && event.speed>4) this.emit('land',Math.min(.6,event.speed*.032),0,unit.kind==='breaker'?.8:1)
      if(type==='dash' && (self||range<16)) this.emit('dash',self?.5:.2,self?0:pan)
      if(type==='pad' && range<30) this.emit('pad',self?.6:.3/(1+range*.1),self?0:pan)
      if(type==='pickup' && (self||range<20)) {
        this.emit(event.p.kind,self?.6:.18,self?0:pan)
        if(self && event.p.kind==='overcharge') this.say('overcharge')
      }
      if((type==='delivery'||type==='escort') && !id) this.emit('relay',.25)
    }
  }
}
