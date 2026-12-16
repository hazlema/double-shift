import { levels, units, routes, CLOCK, SHIFT, summary, clamp, dist, door, terminal, direction } from './game.js'
import { icon } from './icons.js'

const kinds=['runner','sweeper','breaker']
export const cap=s=>s[0].toUpperCase()+s.slice(1)
export function time(t) {
  const seconds=Math.ceil(Math.max(t,0))
  return String(Math.floor(seconds/60)).padStart(2,'0')+':'+String(seconds%60).padStart(2,'0')
}
const sun=icon('sun'),moon=icon('moon')
export const button=(action,content,cls='',disabled=false)=>`<button type="button" class="btn ${cls}" data-action="${action}" ${disabled?'disabled':''}><span>${content}</span></button>`
export function home(level,records,trained) {
  return `<section class="home">
    <div class="art"></div><div class="embers">${Array.from({length:22},(_,i)=>`<i style="--n:${i};left:${45+i*2.47}%;animation-delay:-${i*.723}s"></i>`).join('')}</div>
    <div class="panelBack"></div><div class="seam"></div>
    <div class="menu">
      <h1><img src="./double-shift.svg" alt="Double Shift"></h1>
      <div class="tagline"><strong>Break the Night clock to win.</strong><div>Wreck their harvester to cut off funding. Use your pay to rent a heavy Breaker.</div></div>
      <div class="difficulty">
        <div class="dhead"><span>Bot difficulty</span><span>Best grade</span><span>Fastest win</span></div>
        ${levels.map((l,i)=>`<button type="button" class="choice ${level===i?'chosen':''}" data-action="level-${i}" aria-pressed="${level===i}"><span class="choiceIn"><b><i class="bars l${i}"><i></i><i></i><i></i></i>${l}</b>
        <em>${records[i]?.grade||'—'}</em><em>${records[i]?.fastest?time(records[i].fastest):'—'}</em></span></button>`).join('')}
      </div>
      <div class="homeBtns">` + (trained ?
        button('play',icon('play')+'Play match','primary big')+button('train','Training run','howBtn'):
        button('train',icon('play')+'Training run','primary big')+button('play','Play match','howBtn')) + `</div>
      <button class="manual" data-action="how">${icon('book')} Controls &amp; strategy</button>
    </div>
  </section>`
}
export function tools(muted) {
  return ['audio','full'].map((k,i)=>{
    const label=i?(document.fullscreenElement?'Exit fullscreen':'Fullscreen'):muted?'Enable sound':'Mute sound'
    return `<button class="tool" title="${label}" aria-label="${label}" data-action="${k}">${icon(i?(document.fullscreenElement?'exit':k):muted?'mute':k)}</button>`
  }).join('')
}
export function pause(training){
  return `<div class="curtain"><section class="dialog pause"><h2>${icon('pause')} ${training?'Training':'Shift'} paused</h2>
    ${button('resume',icon('play')+'Resume','primary')}
    ${button('how',icon('book')+'How to play')}
    ${training?button('play','Skip to match'):''}
    ${button('quit','Quit to main menu')}</section></div>`
}
export function help() {
  return `<div class="curtain"><section class="dialog help"><h2>${icon('book')}How to play</h2>
    <p>You’re <b class="day">Day Shift</b>. Destroy the <b class="night">purple Night clock</b> first. At ten minutes both clocks wind down. The most scrap wins a tie.</p>
    <div class="keys">
      <kbd>W / Right click</kbd><span>Hold to move forward</span><kbd>Mouse</kbd><span>Aim</span>
      <kbd>A / D</kbd><span>Strafe</span><kbd>S</kbd><span>Move back</span>
      <kbd>Left click</kbd><span>Hold to fire</span><kbd>Middle / Q</kbd><span>Order escort</span>
      <kbd>E</kbd><span>Use terminal or clock</span><kbd>Esc</kbd><span>Pause</span>
    </div>
    <h3>1 &nbsp; Cut off the scrap</h3>
    <p>Take the free Runner up the left side. Its hits do triple damage to trucks. Wreck the purple harvester before it gets home to stop a payout and earn 40 pay.</p>
    <h3>2 &nbsp; Back your attack</h3>
    <p>Take command at your clock or buy screen. Spend 100 <b>team budget</b> to double the next wave. Aim at an orange minion or truck and press Q to send an escort.</p>
    <h3>3 &nbsp; Break the clock</h3>
    <p>At the orange terminal or after death, spend 60 of <b>your pay</b> on a Breaker. Follow your wave, close to 8 m and keep hitting the clock. Rentals end on death or switch.</p>
    ${button('back',icon('back')+'Back','primary')}
    </section></div>`
}
const info={
  runner:['Rivet press · 25 m','Triple damage to harvesters'],
  sweeper:['Scrap blower · 21 m','Lob blasts into packed squads'],
  breaker:['Pile driver · 8 m','Double damage to buildings']
}
export function launchTime(g) {
  const day=g.teams[0]
  return `${day.reinforced?'Reinforced wave':'Next wave'} &nbsp; ${time(g.waveIn)}`
}
export function buy(g,selected,portraits,killer){
  const p=g.player, cost=g.cost(selected),training=!!g.lesson
  const needsOrders=training&&!g.teams[0].reinforced
  const tip=needsOrders?'Training 03 / 05 · Choose Take command to send extra allies. Your personal pay stays with you.':
    training?'Training 04 / 05 · Spend 60 of your 90 pay. Select Breaker, then deploy.':
    p.wait>0?'Wrecked by '+killer+' · Respawn in '+Math.ceil(p.wait)+'s':
    cost>p.pay?'Earn pay from kills and hauls. The Runner is free.':
    g.teams[0].budget>=100 && !g.teams[0].reinforced && p.pay>=60 && selected!=='sweeper'?
      'Take command to double the next wave. Rent a Breaker and follow it.':
    selected==='runner' && p.pay>=60?'You can rent a Breaker. Attack the clock with your wave.':
    selected==='runner'?'Wreck the purple harvester for 40 pay. Stay back when you’re in range.':
    selected==='breaker'?'Follow the wave to the Night clock. Get within 8 m.':'Clear groups of purple units to open a path.'
  return `<section class="buy ${training?'training':''}">
    <header><h2 class="day">${sun}Day Shift <i>/</i> <span>Buy terminal</span></h2>
    ${g.started && !training?`<div id="buyWave">${launchTime(g)}</div>`:''}
    <div class="pay">${icon('pay')} My pay <b>${p.pay}</b></div></header>
    <div class="cards">
    ${kinds.map(kind=>{
      const u=units[kind],active=p.unit?.kind===kind
      const short=g.cost(kind)>p.pay
      return `<button class="card ${kind===selected?'chosen':''}" data-action="select-${kind}" ${needsOrders || training && kind!=='breaker'?'disabled':''} aria-pressed="${kind===selected}">
        <span class="cardIn"><span class="portrait"><span class="hp">${icon('hp')} ${Math.ceil(Math.ceil(u.hp*(p.plating?1.25:1))*(p.unit?p.unit.hp/p.unit.max:1))}</span>
        <img draggable="false" src="${portraits[kind]}" alt="">
        <span class="corners"></span></span>
        <strong>${cap(kind)}</strong><b>${info[kind][0]}</b><span class="role">${info[kind][1]}</span>
        <span class="rent ${short?'short':''}">${short?icon('lock'):''}${active?'Equipped':u.rent?'Rent '+u.rent:'Free'}</span>
      </span></button>`
    }).join('')}
    </div>
    <div class="summary">
      <div id="wait">${tip}</div>
      <span class="${cost>p.pay?'danger':''}">${cost>p.pay?'Need '+(cost-p.pay)+' more pay':'After deploy  '+(p.pay-cost)}</span>
    </div>
    <footer><div class="upgrades"><h4>Match upgrades</h4>
      ${['plating','drive'].map((k,i)=>button('upgrade-'+k,icon(i?'drive':'shield')+`<span>${cap(k)}<small>${i?'+22% speed':'+25% health'}</small></span><b>${p[k]?icon('check'):'50'}</b>`,'upgrade '+(p[k]?'owned':''),training||p[k]||p.pay<50)).join('')}
    </div><div class="deployBtns">
      ${button('command',icon('map')+'Take command',needsOrders?'primary take':'take',training&&!needsOrders||p.wait>0)}
      ${button('deploy','Deploy'+icon('next'),'primary big',needsOrders||training && selected!=='breaker'||cost>p.pay||p.wait>0)}
    </div></footer>
  </section>`
}
const meter=(percent,cls='')=>`<span class="meter ${cls}"><i style="width:${clamp(percent,0,100)}%"></i></span>`
export function clocks(g) {
  const [d,n]=g.teams
  if(g.lesson) return g.lesson==='orders'?'':`<div class="lesson-step">Training &nbsp; ${g.lesson==='breach'?'05':g.lesson==='return'?'02':'01'} / 05</div>`
  const ot=g.time>=SHIFT
  return `<div class="clocks">
    <div class="day clock">Day clock ${sun} ${meter(d.clock.hp/CLOCK*100)}<b>${Math.ceil(d.clock.hp)}</b></div>
    <div class="timer ${ot?'danger':''}">${icon('clock')} ${time((ot?900:SHIFT)-g.time)}</div>
    <div class="night clock"><b>${Math.ceil(n.clock.hp)}</b>${meter(n.clock.hp/CLOCK*100)} ${moon} Night clock</div>
  </div><div class="wave">${ot?'Overtime &nbsp; / &nbsp; ':''}${g.started?'Next wave <b>'+time(g.waveIn)+'</b>':'First wave on deploy'}${d.reinforced?'<strong>Reinforced</strong>':''}</div>`
}
export function station(a) {
  if(dist(a,terminal)<3.45) return 'buy'
  if(dist(a,door)<3.6) return 'command'
  return null
}
export function command(g,from,placing){
  const t=g.teams[0], training=!!g.lesson, full=t.pads.every(p=>p.unit)
  return `<div id="clocks"></div><div id="markers"></div><div id="pads"></div>
  <div class="commandInfo"><h2>${icon('map')}Command</h2><span>${training?'Training 03 / 05':g.started?'Live deck':'Pre-deployment'}</span></div>
  ${training?`<div class="orderLesson"><h3>${t.reinforced?'Eight allies ready':'Reinforce your wave'}</h3>
    ${t.reinforced?'Return to the buy terminal to rent a Breaker.':'Night lost a 210-credit haul. Spend 100 from your team budget to double the next wave from four to eight.'}</div>`:''}
  <div id="routeInfo"></div>
  <div class="orders">
    <div class="budget">Team budget <b>${icon('pay')} ${t.budget}</b></div>
    ${button('turret',icon('turret')+(placing?'Cancel':'Turret')+(!placing&&!full?'<b>150</b>':full?' · Full':''),placing?'active':'',training||!placing&&(t.budget<150||full))}
    ${button('reinforce',t.reinforced?icon('check')+'Reinforced':icon('drive')+'Reinforce wave <b>100</b>',t.reinforced?'owned':training?'primary':'',t.reinforced||t.budget<100)}
    <div class="routes"><h4>Next haul</h4>${['safe','engine'].map(k=>button(k,cap(k),'route '+(t.next===k?'active':''),training)).join('')}</div>
    ${button('return',icon('back')+(training?'Buy terminal':from==='buy'?'Back to buy screen':'Return to field'),'primary',training&&!t.reinforced)}
  </div>`
}
export function mapLabels(g,deck,placing){
  const t=g.teams[0]
  const pin=(p,h,html,cls='')=>{
    const {x,y}=deck.screen(p,h)
    return `<div class="pin ${cls}" style="left:${x}px;top:${y}px">${html}</div>`
  }
  let html=pin(enginePoint,6,'Engine','nameplate')
  for(const team of g.teams) {
    html+=pin(team.piles.safe,2.1,'Safe','nameplate')
    for(const a of team.active||g.entities.filter(a=>a.team===team.id)) {
      if(!a.safe && (a.seat||a.kind==='harvester'||a.kind==='turret') && a.hp>0)
        html+=pin(a,a.height+.72,meter(a.hp/a.max*100),team.id?'night':'day')
    }
  }
  if(g.lesson) return html
  let pads=''
  t.pads.forEach((p,i)=>{
    if(!p.unit) pads+=pin(p,.5,`<button class="pad ${placing?'place':''}" aria-label="Build turret ${i+1}" data-action="pad-${i}" ${placing?'':'disabled'}>+</button>`)
  })
  const padLayer=document.querySelector('#pads')
  if(padLayer.dataset.markup!==pads) {padLayer.innerHTML=pads;padLayer.dataset.markup=pads}
  const r=routes[t.next]
  document.querySelector('#routeInfo').innerHTML=placing?'Select a glowing pad to build a turret':
    `<b>${icon('truck')} ${cap(t.next)}</b> +${r.budget} team &nbsp;·&nbsp; +${r.pay} each ${t.truck?'':' &nbsp;·&nbsp; Back in '+Math.ceil(t.truckWait)+'s'}`
  return html
}
const enginePoint={x:0,z:-10}
export function field(){
  return `<div class="vignette"></div>
    <div id="damage" aria-hidden="true"><div id="flash"></div><canvas id="splatter"></canvas></div>
    <div id="clocks"></div><div id="markers"></div>
    <svg id="direction" viewBox="0 0 200 200" aria-hidden="true">
      <path d="M40 30 Q100 -10 160 30 Q100 11 40 30Z" fill="#ff301a"/>
      <path d="M66 23 Q100 12 134 23 Q100 17 66 23Z" fill="#ffe1bc"/>
      <path d="M88 10 100 0 112 10 100 7Z" fill="#ff5737"/>
    </svg>
    <div id="crosshair"><i></i><i></i><i></i><i></i><b></b></div>
    <div id="mission"></div><div id="target"></div><div id="notice"></div><div id="interact"></div><div id="bounty"></div>
    <div id="health"></div><div id="pay"></div>`
}
export function fieldLabels(g,deck,look,goal){
  const player=g.player.unit, t=g.teams[0]
  let out=''
  const label=(a,h,text,cls,force=false)=>{
    const {x,y,visible}=deck.screen(a,h)
    if(visible && x>55 && x<innerWidth-55 && y>78 && y<innerHeight-74)
      out+=`<span class="pin label ${cls}" style="left:${x}px;top:${y}px">${text}</span>`
    else if(force) {
      const right=Math.sin(direction(player,a)-look.yaw)>0
      out+=`<span class="warnEdge ${right?'right':''}">${right?'':'◀ '}${text}${right?' ▶':''}</span>`
    }
  }
  for(const a of g.entities) {
    if(g.lesson || a===player || a.hp<=0 || a===goal.target) continue
    const d=dist(player,a), escorted=t.escort?.target===a
    if(!a.team && (a.kind==='harvester'||escorted)){
      const warn=a.kind==='harvester' && g.time-a.hitAt<2
      const title=warn?'Harvester hit':escorted?'Escorted':!a.phase?'Harvester':cap(a.route)+' haul'
      if(d<18||warn||escorted) label(a,a.height+.65,(warn?icon('warning'):a.wave?'':icon('truck'))+title+(warn?meter(a.hp/a.max*100):''), warn?'warning':'day',warn)
    }
    if(a.team && a.seat && d<28) label(a,a.height+.41,meter(a.hp/a.max*100),'night foe')
  }
  if(!g.lesson && !goal.shop && dist(player,terminal)<12) label(terminal,3.44,'Buy terminal','day')
  if(!g.lesson && dist(player,door)<12) label(door,3.94,'Take command','day')
  if(goal.target) out+=waypoint(player,goal.target,deck,look)
  return out
}

function waypoint(player,target,deck,look) {
  const truck=target.kind==='harvester',shop=target===terminal
  const name=shop?'Buy terminal':truck?'Night harvester':target.team?'Night clock':'Day clock'
  const d=Math.ceil(Math.max(0,dist(player,target)-target.radius))
  const pt=deck.screen(target,truck?3.3:shop?3.5:9.8)
  const mid=deck.screen(target,truck?1.55:shop?1.5:4)
  const w=innerWidth,h=innerHeight, side=Math.sin(direction(player,target)-look.yaw)
  const edge=!mid.visible||mid.x<.09*w||mid.x>.91*w
  const vertical=!edge && (mid.y<.12*h || mid.y>.87*h)
  const x=edge?(side>0?.905:.095)*w:mid.x
  const y=edge?.44*h:vertical?(mid.y<h*.5?.18:.78)*h:clamp(pt.y-35,.18*h,.74*h)
  const arrow=edge?side>0?'▶':'◀':vertical&&mid.y<h*.5?'▲':'▼'
  const hp=target.max?meter(target.hp/target.max*100):''
  return `<div class="waypoint pin ${target.team?'night':'day'}" style="left:${x}px;top:${y}px">
    <b>${icon(shop?'pay':truck?'truck':'clock')} ${name} &nbsp; ${d} m</b>${hp}<i>${arrow}</i></div>`
}
export function stub(g) {
  if(g.lesson) return `<div class="curtain"><section class="dialog finish">
    <h2>Training complete</h2><p>You stopped a <b>210-credit haul</b>, doubled your wave and broke the Night clock.</p>
    <p>In a match, start as a Runner. Once you have 60 pay, rent a Breaker at the orange terminal or after you respawn. Follow your wave to the purple clock.</p>
    <div class="homeBtns">${button('play','Play '+levels[g.difficulty],'primary')}${button('quit','Main menu')}</div>
    </section></div>`
  const {win,field,orders,grade}=summary(g),s=g.stats
  const line=(text,n)=>`<div class="line">${text}<i></i><b>${n}</b></div>`
  return `<section class="result">
    <div class="victor ${win?'day':'night'}">${win?sun:moon}<h2>${win?'Day':'Night'} Shift wins</h2></div>
    <div class="stubWrap"><div class="stub">
      <h2>Shift pay stub</h2><div>${levels[g.difficulty]} &nbsp; / &nbsp; ${time(g.time)}</div>
      <h3>Field ${field?icon('check'):''}</h3>
      ${line('Unit kills',s.kills)}${line('Enemy clock damage',Math.floor(s.damage)+' / '+CLOCK)}${line('Harvesters wrecked',s.wrecks)}${line('Night budget denied',s.denied)}
      <h3>Your orders ${orders?icon('check'):''}</h3>
      ${line('Hauls delivered',s.hauls)}${line('Turret kills',s.turretKills)}
      <div class="grade">Shift grade <b>${grade}</b></div>
    </div><div>${button('play','Rematch','primary')}${button('quit','Main menu')}</div></div>
  </section>`
}
