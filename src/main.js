import '@fontsource/barlow/latin-500.css'
import '@fontsource/barlow/latin-600.css'
import '@fontsource/barlow-condensed/latin-700.css'
import '@fontsource/barlow-condensed/latin-800.css'
import './style.css'
import { Match, DT, clamp, grades, summary, direction } from './game.js'
import { Deck, preload } from './scene.js'
import * as ui from './panels.js'
import { icon } from './icons.js'
import { Training } from './training.js'
import { objective, guidance } from './objective.js'
import { DamageCue, splatter } from './damage.js'
import { Sound } from './sound.js'

const $=selector=>document.querySelector(selector)
const screen=$('#screen'),overlay=$('#overlay'),canvas=$('#deck')
const audio=new Sound(),held=new Set(),look={yaw:0,pitch:-.048}
const storageKey='double-shift-records-1'
let records={}
try {records=JSON.parse(localStorage.getItem(storageKey))||{}} catch {}
let level=0,view='menu',modal='',from='buy',selected='runner',placing=false
let deck,g,portraits,killer,shooting=false,wasLocked=false,lockedFallback=false
let pendingShot=false
let lastFrame=0,accum=0,lastBuy='',lastOrder='',ann='',annUntil=0,bounty='',bountyUntil=0,hitUntil=0,damage
const assets=preload().then(()=>true).catch(error=>{console.error(error);return false})
function save() {
  const {win,grade}=summary(g),r=records[level]??={}
  if(!r.grade || grades.indexOf(r.grade)<grades.indexOf(grade)) r.grade=grade
  if(win && (!r.fastest || r.fastest>g.time)) r.fastest=g.time
  try{localStorage.setItem(storageKey,JSON.stringify(records))} catch{}
}
function clearInput(){
  held.clear()
  shooting=false
  pendingShot=false
  wasLocked=false
  if(document.pointerLockElement===canvas) document.exitPointerLock()
}
function lock(){
  if(view!=='field' || modal || document.pointerLockElement===canvas) return
  try{
    if(!canvas.requestPointerLock) {lockedFallback=true;return}
    canvas.requestPointerLock()?.catch(()=>{lockedFallback=true})
  } catch {lockedFallback=true}
}
function topTools(){
  $('#tools').innerHTML=(view==='menu'||modal==='pause')?ui.tools(audio.muted):''
}
function modalView(next){
  if(next) {clearInput();audio.quiet()}
  modal=next
  overlay.innerHTML=modal==='pause'?ui.pause(g.lesson):modal==='help'?ui.help():''
  screen.inert=!!modal
  topTools()
  if(!modal && view==='field') lock()
}
function go(next) {
  const previous=view
  audio.quiet()
  view=next
  clearInput()
  modalView('')
  document.body.dataset.view=view
  canvas.hidden=!['field','command','ending','stub'].includes(view)
  if(view==='menu') {
    deck?.reset()
    g=null
    screen.innerHTML=ui.home(level,records,records.trained)
  } else if(view==='buy') {
    g.commanding=false
    g.shelter()
    if(previous!=='command') selected=g.player.unit?.kind||'runner'
    lastBuy=''
    refreshBuy()
  } else if(view==='field') {
    screen.innerHTML=ui.field()
    damage=new DamageCue()
    g.commanding=false
    if(g.player.unit) g.player.unit.safe=false
    hud()
  } else if(view==='command') {
    g.commanding=true
    g.shelter()
    placing=false
    lastOrder=''
    refreshOrders()
  } else if(view==='stub') screen.innerHTML=ui.stub(g)
  else screen.innerHTML=''
}
async function play(training=false){
  if(!deck){
    go('loading')
    screen.innerHTML='<div class="loading">Preparing the deck…</div>'
    try {
      if(!await assets) throw new Error('Model loading failed')
      deck=new Deck(canvas)
      portraits=deck.portraits()
    } catch(error) {
      console.error(error)
      deck=null
      screen.innerHTML=`<div class="curtain"><section class="dialog pause"><h2>Deck unavailable</h2><p>Use a desktop browser with WebGL 2 enabled. Check that the game’s model files loaded, then try again.</p>${ui.button('quit','Main menu')}</section></div>`
      return
    }
  }
  deck.reset()
  g=training?new Training(level):new Match(level)
  accum=0
  annUntil=bountyUntil=hitUntil=0
  killer=''
  selected='runner'
  look.yaw=g.player.unit?.yaw??0;look.pitch=training?-.024:-.048
  go(training?'field':'buy')
}
function refreshBuy(){
  const p=g.player
  const key=[p.pay,Math.ceil(p.wait),selected,p.drive,p.plating,g.teams[0].reinforced,g.teams[0].budget>=100].join()
  if(key===lastBuy) return
  lastBuy=key
  screen.innerHTML=ui.buy(g,selected,portraits,killer)
}
function refreshOrders(){
  const t=g.teams[0]
  const key=[t.budget,t.reinforced,t.next,placing,...t.pads.map(p=>!!p.unit)].join()
  if(key===lastOrder) return
  lastOrder=key
  screen.innerHTML=ui.command(g,from,placing)
}
function enterCommand(){
  from=view
  go('command')
}
function say(text,seconds=2.5){
  ann=text;annUntil=g.time+seconds
}
function mark(){
  if(g.lesson) return
  const target=g.aim(look.yaw,look.pitch,true)?.target
  if(target) g.escort(target)
  else if(g.teams[0].escort) g.escort(g.teams[0].escort.target)
  else say('Aim at your harvester or a friendly minion')
}
function deploy(){
  const fresh=!g.player.unit,opening=!g.started && selected==='runner'
  if(!g.deploy(selected)) return
  if(fresh || g.lesson || selected==='breaker') {
    look.yaw=direction(g.player.unit,g.teams[1].clock)
    look.pitch=g.lesson?.034:-.026
  }
  if(opening) {look.yaw=direction(g.player.unit,g.teams[1].truck);look.pitch=-.024}
  go('field')
}
function action(name){
  audio.start()
  audio.click()
  const [act,id]=name.split('-')
  switch(act) {
    case 'audio': audio.toggle();topTools();return
    case 'full':
      if(document.fullscreenElement) document.exitFullscreen()
      else document.documentElement.requestFullscreen?.().catch(()=>{})
      return
    case 'level':
      level=Number(id)
      for(const [i,el] of Array.from(document.querySelectorAll('.choice')).entries()){
        el.classList.toggle('chosen',i===level)
        el.setAttribute('aria-pressed',i===level)
      }
      return
    case 'train': play(true);return
    case 'play': play();return
    case 'how': modalView('help');return
    case 'back': modalView(view==='menu'?'':'pause');return
    case 'quit': go('menu');return
    case 'resume': modalView('');return
    case 'select': selected=id;refreshBuy();return
    case 'upgrade': g.upgrade(id);refreshBuy();return
    case 'command': enterCommand();return
    case 'return': if(!g.lesson || g.teams[0].reinforced) go(from);return
    case 'deploy': deploy();return
    case 'safe':case 'engine':g.order(act);break
    case 'reinforce':g.reinforce();break
    case 'turret':placing=!placing;break
    case 'pad':if(placing && g.build(Number(id))) placing=false;break
  }
  if(view==='command') refreshOrders()
}
document.addEventListener('click',e=>{
  const button=e.target.closest('button[data-action]')
  if(button&&!button.disabled) action(button.dataset.action)
})
document.addEventListener('fullscreenchange',topTools)
document.addEventListener('pointerlockchange',()=>{
  if(document.pointerLockElement===canvas) {
    if(view!=='field'||modal) {document.exitPointerLock();return}
    wasLocked=true
    lockedFallback=false
  } else if(wasLocked && !modal && view==='field') modalView('pause')
})
document.addEventListener('pointerlockerror',()=>{lockedFallback=true})
window.addEventListener('mousemove',e=>{
  if(view!=='field'||modal||(!document.pointerLockElement&&!lockedFallback)) return
  look.yaw+=e.movementX*.0021
  look.pitch=clamp(look.pitch-e.movementY*.0021,-1.38,1.38)
})
window.addEventListener('mousedown',e=>{
  if(view!=='field'||modal) return
  e.preventDefault()
  lock()
  if(e.button===0) pendingShot=shooting=true
  if(e.button===1) mark()
  if(e.button===2) held.add('MouseRight')
})
window.addEventListener('mouseup',e=>{
  if(e.button===0) shooting=false
  if(e.button===2) held.delete('MouseRight')
})
window.addEventListener('contextmenu',e=>{if(view==='field') e.preventDefault()})
function pauseable(){return ['field','command','buy'].includes(view)}
window.addEventListener('keydown',e=>{
  if(e.repeat) return
  if(e.code==='Escape'||e.code==='KeyP') {
    if(modal==='help') action('back')
    else if(pauseable()) modalView(modal?'':'pause')
    return
  }
  if(modal) return
  if(view==='field'){
    held.add(e.code)
    if(e.code==='KeyQ') mark()
    if(e.code==='KeyE' && g.lesson && g.enterTerminal()) go('buy')
    else if(e.code==='KeyE' && !g.lesson) {
      const near=ui.station(g.player.unit)
      if(near==='command') enterCommand()
      if(near==='buy') go('buy')
      if(!near) say('Return to the Day clock or buy terminal')
    }
  } else if(view==='buy' && e.code==='Enter' && !e.target.closest('button')) action('deploy')
  else if(view==='command' && e.code==='KeyE') action('return')
})
window.addEventListener('keyup',e=>held.delete(e.code))
window.addEventListener('blur',()=>{if(!modal && pauseable()) modalView('pause')})
window.addEventListener('resize',()=>deck?.resize())
function notify(events){
  audio.play(events,g,look.yaw)
  let earned=0, victims=0
  for(const e of events){
    const {a,source,type}=e
    if(type==='hit'){
      if(source.seat?.human) hitUntil=g.time+.11
      if(a.seat?.human && view==='field') {
        const fresh=damage.hit(g.time,direction(a,source),e.damage)
        splatter($('#splatter'),damage.angle-look.yaw,fresh)
      }
      if(!a.team && a.kind==='clock' && g.time>annUntil) say('Day clock under attack!',1.75)
    }
    if(type==='kill'){
      if(a.seat?.human) {
        killer=source.seat?.name||ui.cap(source.kind)
        go('buy')
      } else if(source.seat?.human) {
        earned+=a.bounty
        victims++
        bounty=`+${earned} &nbsp; ${victims>1?victims+' wrecks':a.seat?.name||ui.cap(a.kind)}`
        bountyUntil=g.time+1.1
      }
      if(a.kind==='harvester' && !g.lesson) {
        const lost=g.teams[a.team].lastLoss
        say(a.team?'Night harvester down'+(lost?' · '+lost+' budget denied':''):'Day harvester down · Repairs in 15 s',4)
      }
    }
    if(type==='delivery' && g.time>annUntil) say(e.id?'Night delivered scrap · +'+e.budget+' budget':'Day haul · +'+e.budget+' team budget · +'+e.pay+' pay')
    if(type==='escort' && !e.id) say(e.name+' — '+(e.what==='cancel'?'Back to the lane.':'I’ve got the '+(e.what==='minion'?'wave.':'harvester.')))
    if(type==='unavailable') say('No crewmate available')
    if(type==='whistle') say('Overtime  ·  Both clocks are winding down',4)
    if(type==='end') {
      if(g.lesson) {
        records.trained=true
        try{localStorage.setItem(storageKey,JSON.stringify(records))} catch{}
      } else save()
      go('ending')
    }
  }
}
function markup(selector,html) {
  const el=$(selector)
  if(el.lastContent!==html){
    el.lastContent=html
    el.innerHTML=html
  }
}
function hud(goal=objective(g)){
  const a=g.player.unit
  if(!a) return
  const enemy=g.aim(look.yaw,look.pitch).target
  const ally=g.aim(look.yaw,look.pitch,true).target
  const near=!g.lesson && ui.station(a)
  const shot=g.aim(look.yaw,look.pitch,false,a.range).target
  $('#crosshair').className=(g.time<hitUntil?'hit ':'')+(shot?'ready':'')
  $('#crosshair').style.setProperty('--recover',a.period>.3 && a.cool>0 ? 1-a.cool/a.period : 0)
  const escort=g.teams[0].escort
  const cancelling=escort && ally && (escort.target===ally || (ally.wave && escort.target.wave===ally.wave))
  markup('#target',enemy && enemy!==goal.target && !g.lesson?`<b>${enemy.seat?.name||ui.cap(enemy.kind)}${enemy.seat?' · '+ui.cap(enemy.kind):''}</b><div class="meter night"><i style="width:${enemy.hp/enemy.max*100}%"></i></div>${shot?'':'<small>Out of range</small>'}`:'')
  markup('#health',`<div class="${a.hp/a.max<.3?'danger':'day'}">${icon('hp')} ${Math.ceil(a.hp)} <small>/ ${a.max}</small></div><span class="meter day"><i style="width:${a.hp/a.max*100}%"></i></span><b>${ui.cap(a.kind)}</b>`)
  markup('#pay',`My pay <strong>${icon('pay')} ${g.player.pay}</strong>`)
  const cue=guidance(g,goal,enemy,shot)
  markup('#mission',`<h3>${goal.title}</h3><span>${goal.detail}</span><strong>${cue}</strong>`)
  markup('#interact',g.lesson?'':near?'<kbd>E</kbd> '+(near==='buy'?'Buy terminal':'Take command'):ally?'<kbd>Q</kbd> '+(cancelling?'Cancel escort':'Mark escort'):lockedFallback?'<kbd>Click</kbd> Capture mouse':'')
  markup('#notice',g.time<annUntil?ann:'')
  markup('#bounty',!g.lesson && g.time<bountyUntil?bounty:'')
  const hurt=damage.stain(g.time)
  $('#damage').style.opacity=hurt
  $('#flash').style.opacity=damage.flash(g.time)
  $('#direction').style.opacity=hurt
  $('#direction').style.transform='rotate('+(damage.angle-look.yaw)+'rad)'
  $('#health').classList.toggle('hurt',hurt>0)
  if(hurt) $('#health').dataset.loss='−'+Math.ceil(damage.loss)+' HP'
}
function frame(stamp){
  requestAnimationFrame(frame)
  const dt=Math.min((stamp-lastFrame)/1000,.16)
  lastFrame=stamp
  if(modal || !g || view==='stub') return
  if(g.started && g.winner===null) {
    const input={
      ...look,
      forward:Number(held.has('KeyW') || held.has('MouseRight'))-Number(held.has('KeyS')),
      right:Number(held.has('KeyD'))-Number(held.has('KeyA'))
    }
    accum+=dt
    // A quick click may begin and end between two display frames.
    while(accum>=DT){
      input.fire=shooting||pendingShot
      g.step(input)
      pendingShot=false
      accum-=DT
    }
  }
  const events=g.events.splice(0)
  notify(events)
  if(view==='buy'){
    refreshBuy()
    if(g.started && !g.lesson) markup('#buyWave',ui.launchTime(g))
    return
  }
  deck.draw(g,view,look,events,dt)
  if(view==='ending') {
    if(deck.ending.elapsed>2.6) go('stub')
    return
  }
  if(view==='command') refreshOrders()
  markup('#clocks',ui.clocks(g))
  if(view==='field') {
    const goal=objective(g)
    hud(goal)
    markup('#markers',ui.fieldLabels(g,deck,look,goal))
  } else markup('#markers',ui.mapLabels(g,deck,placing))
}
go('menu')
requestAnimationFrame(frame)
