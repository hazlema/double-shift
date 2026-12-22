import { levels, units, routes, CLOCK, SHIFT, WARMUP, QUOTA, GUARD, summary, clamp, apart, dist, door, terminal, direction } from './game.js'
import { travel } from './nav.js'
import { icon } from './icons.js'

const kinds=['runner','sweeper','breaker']
export const cap=s=>s[0].toUpperCase()+s.slice(1)
export function time(t) {
  const seconds=Math.ceil(Math.max(t,0))
  return String(Math.floor(seconds/60)).padStart(2,'0')+':'+String(seconds%60).padStart(2,'0')
}
const sun=icon('sun'),moon=icon('moon')
export const count=n=>Math.floor(n).toLocaleString('en-US')
export const button=(action,content,cls='',disabled=false)=>`<button type="button" class="btn ${cls}" data-action="${action}" ${disabled?'disabled':''}><span>${content}</span></button>`
export function home(level,records,trained) {
  return `<section class="home">
    <div class="art"></div><div class="embers">${Array.from({length:22},(_,i)=>`<i style="--n:${i};left:${41+i*2.6}%;animation-delay:-${i*.723}s"></i>`).join('')}</div>
    <div class="panelBack"></div>
    <div class="menu">
      <h1><img src="./double-shift.svg" alt="Double Shift"></h1>
      <div class="tagline"><strong>Break the Night clock to win.</strong><div>Hold the relays to drop its shield, then walk a heavy Breaker through the gate. Or be first to ${count(QUOTA)} scrap.</div></div>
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
const slider=(key,label,value,min,max,step,text)=>`<label><span>${label}</span><input type="range" data-setting="${key}" min="${min}" max="${max}" step="${step}" value="${value}"><output>${text}</output></label>`
export const settingText=(key,value)=>key==='fov'?Math.round(value)+'°':Math.round(value*100)+'%'
export function pause(training,settings){
  return `<div class="curtain"><section class="dialog pause"><h2>${icon('pause')} ${training?'Training':'Shift'} paused</h2>
    ${button('resume',icon('play')+'Resume','primary')}
    <div class="settings">
      ${[['speed','Mouse speed',.3,3,.05],['fov','Field of view',60,105,1],['music','Music',0,1,.05]]
        .map(([key,label,min,max,step])=>slider(key,label,settings[key],min,max,step,settingText(key,settings[key]))).join('')}
    </div>
    ${button('how',icon('book')+'How to play')}
    ${training?button('play','Skip to match'):''}
    ${button('quit','Quit to main menu')}</section></div>`
}
export function help() {
  return `<div class="curtain"><section class="dialog help"><h2>${icon('book')}How to play</h2>
    <p>You’re <b class="day">Day Shift</b>. Destroy the <b class="night">purple Night clock</b>, or be first to turn in <b>${count(QUOTA)} scrap</b>. At ten minutes both clocks wind down.</p>
    <div class="keys">
      <kbd>W A S D</kbd><span>Move</span><kbd>Mouse</kbd><span>Aim</span>
      <kbd>Right mouse</kbd><span>Hold to move forward</span><kbd>Left mouse</kbd><span>Hold to fire</span>
      <kbd>Space</kbd><span>Jump</span><kbd>Shift</kbd><span>Dash. Or double-tap a direction</span>
      <kbd>E</kbd><span>Use a terminal, relay or clock</span><kbd>Middle / Q</kbd><span>Order an escort</span>
      <kbd>Tab</kbd><span>Scoreboard</span><kbd>Esc</kbd><span>Pause and settings</span>
    </div>
    <div class="guide">${[
      ['1 &nbsp; Hold the relays','Stand in the ring at Engine, Midspan or Crane to take it. Every relay you hold turns in scrap each second. You can shop at one, and step out there after a wreck.'],
      ['2 &nbsp; Drop the shield',`Each clock has a shield, and a tower that shoots anyone within ${GUARD.reach} m, harder with every hit. Hold more relays than Night and both switch off. Shields always hold for the first ${WARMUP} seconds. The same rules protect your clock.`],
      ['3 &nbsp; Break the clock','Spend 60 of <b>your pay</b> on a Breaker. In command, spend 100 <b>team budget</b> to double the next wave. Go in together, get within 9 m and keep hitting. Rentals end on death or switch.'],
      ['4 &nbsp; Fill the quota','Relays, hauls, crew wrecks and harvester wrecks all count as scrap. Runners do triple damage to trucks. Wreck the purple harvester in the engine pit to stop a payout and earn 40 pay.'],
      ['Getting around','Yellow arrows on the floor lead to your goal. Round pads throw you to higher ground. Belts by each gate carry you out. A Sweeper blast at your own feet launches you without hurting.']
    ].map(([title,text])=>`<div><h3>${title}</h3><p>${text}</p></div>`).join('')}</div>
    ${button('back',icon('back')+'Back','primary')}
    </section></div>`
}
const info={
  runner:['Rivet press · 38 m','Triple damage to harvesters'],
  sweeper:['Scrap blower · 30 m','Lob blasts into packed squads'],
  breaker:['Pile driver · 9 m','Double damage to buildings']
}
export function launchTime(g) {
  const day=g.teams[0]
  return `${day.reinforced?'Reinforced wave':'Next wave'} &nbsp; ${time(g.waveIn)}`
}
// Where the machine steps out. Relays only serve the shift that holds them.
function exits(g,at,alive) {
  const list=[[null,alive?'Right here':'Day base',true],...g.relays.map(r=>[r.i,r.name,r.owner===0])]
  return `<div class="exits"><h4>Step out at</h4>${list.map(([i,name,open])=>
    button('exit-'+(i??'base'),(open?'':icon('lock'))+name,at===i?'active':'',!open)).join('')}</div>`
}
export function buy(g,selected,portraits,killer,at){
  const p=g.player, cost=g.cost(selected),training=!!g.lesson
  const needsOrders=training&&!g.teams[0].reinforced
  const tip=needsOrders?'Step 3 of 5 · Choose Take command to send extra allies. Your personal pay stays with you.':
    training?'Step 4 of 5 · Spend 60 of your pay. Select Breaker, then deploy.':
    p.wait>0?(killer?'Wrecked by '+killer:'Lost over the edge')+' · Respawn in '+Math.ceil(p.wait)+'s':
    cost>p.pay?'Earn pay from kills and hauls. The Runner is free.':
    g.teams[0].budget>=100 && !g.teams[0].reinforced && p.pay>=60 && selected!=='sweeper'?
      'Take command to double the next wave. Rent a Breaker and follow it.':
    selected==='runner' && p.pay>=60?'You can rent a Breaker. Attack the clock with your wave.':
    selected==='runner'?'Fast and free. Good for taking relays and wrecking the purple harvester.':
    selected==='breaker'?'Take relays until the Night shield drops, then get within 9 m of the clock.':'Clear groups of purple units to open a path.'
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
    </div>${training?'':exits(g,at,!!p.unit)}<div class="deployBtns">
      ${button('command',icon('map')+'Take command',needsOrders?'primary take':'take',training&&!needsOrders||p.wait>0)}
      ${button('deploy','Deploy'+icon('next'),'primary big',needsOrders||training && selected!=='breaker'||cost>p.pay||p.wait>0)}
    </div></footer>
  </section>`
}
const meter=(percent,cls='')=>`<span class="meter ${cls}"><i style="width:${clamp(percent,0,100)}%"></i></span>`
export function clocks(g) {
  const d=g.teams[0]
  if(g.lesson) return g.lesson==='orders'?'':`<div class="lesson-step">Training &nbsp; ${g.lessonStep} / 5</div>`
  const ot=g.time>=SHIFT
  return `<div class="clocks">
    ${standing(g,0)}
    <div class="timer ${ot?'danger':''}">${icon('clock')} ${time((ot?900:SHIFT)-g.time)}</div>
    ${standing(g,1)}
  </div>${posts(g)}<div class="wave">${ot?'Overtime &nbsp; / &nbsp; ':''}${g.started?'Next wave <b>'+time(g.waveIn)+'</b>':'First wave on deploy'}${d.reinforced?'<strong>Reinforced</strong>':''}</div>`
}
const side=['day','night'],shift=['Day','Night']
// One shift's clock and scrap, with stripes while the clock is shielded.
function standing(g,id) {
  const {clock,scrap}=g.teams[id],open=g.exposed(id)
  const bar=(share,text,cls)=>`<span class="meter ${cls}"><i style="width:${clamp(share*100,0,100)}%"></i><b>${text}</b></span>`
  const rows=[[`${shift[id]} clock ${open?id?moon:sun:icon('shield')}`,bar(clock.hp/CLOCK,count(Math.ceil(clock.hp)),open?'':'shielded')],
    ['Scrap',bar(scrap/QUOTA,count(scrap)+' / '+count(QUOTA),'quota '+(scrap>=QUOTA*.75?'close':''))]]
  return `<div class="${side[id]} clock">${rows.map(r=>(id?[...r].reverse():r).map(c=>c[0]==='<'?c:`<span>${c}</span>`).join('')).join('')}</div>`
}
// The three relays, with a bar that fills while someone is taking one.
function posts(g) {
  const open=[0,1].filter(i=>g.exposed(i)),wait=WARMUP-g.time
  const state=g.time>=SHIFT?'':wait>0?`<em>Shields hold ${time(wait)}</em>`:
    open.map(i=>`<em class="${side[1-i]}">${shift[i]} shield down</em>`).join('')||'<em>Shields up</em>'
  return `<div class="posts">${g.relays.map(r=>{
    const taking=Math.abs(r.control)<1&&r.control
    return `<span class="${r.owner===null?'':side[r.owner]} ${r.contested?'contested':''}">${r.name}${taking?`<i class="${side[r.control>0?0:1]}" style="width:${Math.abs(r.control)*100}%"></i>`:''}</span>`
  }).join('')}${state}</div>`
}
export function feed(list,now) {
  return list.filter(f=>now-f.at<6).map(f=>`<div style="opacity:${Math.min(1,6-(now-f.at))}">${f.html}</div>`).join('')
}
export const title=a=>a.kind==='minion'?'Crawler':a.kind==='clock'?shift[a.team]+' clock':cap(a.kind)
const who=a=>`<b class="${side[a.team]}">${a.seat?.name||title(a)}</b>`
export function killLine({a,source,fell}) {
  if(a.wave||a.kind==='clock') return ''
  return source?who(source)+icon(fell?'fall':source.wave?'runner':source.kind)+who(a):who(a)+icon('fall')+'fell'
}
export const relayLine=({r,id})=>`<b class="${side[id]}">${shift[id]}</b> took ${r.name}`
export function scores(g) {
  const row=s=>`<tr class="${s.human?'me':''}"><td>${s.name}</td><td>${s.unit?cap(s.unit.kind):'<i>'+Math.ceil(s.wait)+' s</i>'}</td><td>${s.kills}</td><td>${s.deaths}</td><td>${s.team?'':s.pay}</td></tr>`
  return `<div class="scores">${g.teams.map((t,i)=>`<div class="${side[i]}"><h3>${i?moon:sun} ${shift[i]} Shift<span>Scrap ${count(t.scrap)} / ${count(QUOTA)} · Clock ${count(Math.ceil(t.clock.hp))}</span></h3><table>
    <tr><th>Crew</th><th>Machine</th><th>Wrecks</th><th>Lost</th><th>${i?'':'Pay'}</th></tr>${[...t.seats].sort((a,b)=>b.kills-a.kills).map(row).join('')}</table></div>`).join('')}</div>`
}
export function command(g,from,placing){
  const t=g.teams[0], training=!!g.lesson, full=t.pads.every(p=>p.unit)
  return `<div id="clocks"></div><div id="markers"></div><div id="pads"></div>
  <div class="commandInfo"><h2>${icon('map')}Command</h2><span>${training?'Training 3 / 5':g.started?'Live deck':'Pre-deployment'}</span></div>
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
  let html=''
  for(const r of g.relays) html+=pin(r,1,r.name+' relay','nameplate '+(r.owner===null?'':side[r.owner]))
  for(const team of g.teams) {
    html+=pin({...team.piles.safe,z:-52},2.1,'Safe pile','nameplate')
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
    <div id="feed"></div><div id="streak"></div><div id="scores"></div>
    <div id="mission"></div><div id="target"></div><div id="notice"></div><div id="interact"></div><div id="bounty"></div>
    <div id="health"></div><div id="corner"><canvas id="radar"></canvas><div id="pay"></div></div>`
}
export function fieldLabels(g,deck,look,goal){
  const player=g.player.unit, t=g.teams[0]
  let out=''
  const label=(a,h,text,cls,force=false)=>{
    const {x,y,visible}=deck.screen(a,h)
    if(visible && x>55 && x<innerWidth-55 && y>(Math.abs(x-innerWidth/2)<innerWidth*.3?innerHeight*.17:78) && y<innerHeight-74)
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
    if(a.team && a.seat && d<42 && (d<9 || g.sight(player,a))) label(a,a.height+.41,meter(a.hp/a.max*100),'night foe')
    if(!a.team && a.seat && d<26 && Math.cos(direction(player,a)-look.yaw)>.94) label(a,a.height+.5,a.seat.name,'day mate')
  }
  if(!g.lesson && goal.target!==terminal && apart(player,terminal)<14) label(terminal,3.44,'Buy terminal','day')
  if(!g.lesson && apart(player,door)<14) label(door,3.94,'Take command','day')
  for(const r of g.relays) if(!g.lesson && r!==goal.target && dist(player,r)<60) label(r,5.6,r.name,r.owner===null?'plain':side[r.owner])
  for(const p of g.pickups) if(p.ready>g.time && p.ready-g.time<10 && apart(player,p)<9) label(p,1.2,Math.ceil(p.ready-g.time)+' s','plain')
  if(goal.target) out+=waypoint(player,goal.target,deck,look,goal.target.kind==='clock'&&!g.exposed(goal.target.team))
  return out
}

function waypoint(player,target,deck,look,shielded) {
  const truck=target.kind==='harvester',shop=target===terminal,relay=!target.kind&&!shop
  const name=shop?'Buy terminal':relay?target.name+' relay':truck?'Night harvester':target.team?'Night clock':'Day clock'
  const straight=Math.max(0,dist(player,target)-target.radius)
  const d=Math.ceil(straight<30?straight:Math.min(999,travel(player,target)||straight))
  const pt=deck.screen(target,truck?3.3:shop?3.5:relay?5.4:19.6)
  const mid=deck.screen(target,truck?1.55:shop?1.5:relay?3:8)
  const w=innerWidth,h=innerHeight, turn=Math.sin(direction(player,target)-look.yaw)
  const edge=!mid.visible||mid.x<.09*w||mid.x>.91*w
  const vertical=!edge && (mid.y<.16*h || mid.y>.87*h)
  const x=edge?(turn>0?.905:.095)*w:mid.x
  const y=edge?.44*h:vertical?(mid.y<h*.5?.22:.78)*h:clamp(pt.y-35,.22*h,.74*h)
  const arrow=edge?turn>0?'▶':'◀':vertical&&mid.y<h*.5?'▲':'▼'
  const hp=target.max?meter(target.hp/target.max*100):''
  const tone=relay?target.owner===null?'plain':side[target.owner]:target.team?'night':'day'
  return `<div class="waypoint pin ${tone}" style="left:${x}px;top:${y}px">
    <b>${icon(shop?'pay':truck?'truck':relay?'relay':shielded?'shield':'clock')} ${name}${d>1?` &nbsp; ${d} m`:''}</b>${hp}<i>${arrow}</i></div>`
}
export function stub(g) {
  if(g.lesson) return `<div class="curtain"><section class="dialog finish">
    <h2>Training complete</h2><p>You stopped a <b>210-credit haul</b>, took a relay, doubled your wave and broke the Night clock.</p>
    <p>In a match, start as a Runner and take the relays with your crew. Holding more than Night drops the shield on their clock. Then rent a Breaker for 60 pay and follow your wave through the purple gate. The first shift to ${count(QUOTA)} scrap also wins.</p>
    <div class="homeBtns">${button('play','Play '+levels[g.difficulty],'primary')}${button('quit','Main menu')}</div>
    </section></div>`
  const {win,field,orders,grade}=summary(g),s=g.stats
  const loser=shift[win?1:0],reason={clock:loser+' clock destroyed',quota:`${shift[win?0:1]} met the ${count(QUOTA)} scrap quota`,time:loser+' clock ran out first'}[g.how]
  const line=(text,n)=>`<div class="line">${text}<i></i><b>${n}</b></div>`
  return `<section class="result">
    <div class="victor ${win?'day':'night'}">${win?sun:moon}<h2>${win?'Day':'Night'} Shift wins</h2><p>${reason}</p></div>
    <div class="stubWrap"><div class="stub">
      <h2>Shift pay stub</h2><div>${levels[g.difficulty]} &nbsp; / &nbsp; ${time(g.time)}</div>
      <h3>Field ${field?icon('check'):''}</h3>
      ${line('Rival crew wrecked',s.kills+' <small>best run '+s.best+'</small>')}${line('Enemy clock damage',Math.floor(s.damage)+' / '+CLOCK)}${line('Harvesters wrecked',s.wrecks)}${line('Night budget denied',s.denied)}${line('Scrap turned in',g.teams.map(t=>count(t.scrap)).join(' <small>to</small> '))}
      <h3>Your orders ${orders?icon('check'):''}</h3>
      ${line('Relays taken',s.relays)}${line('Hauls delivered',s.hauls)}${line('Turret kills',s.turretKills)}
      <div class="grade">Shift grade <b>${grade}</b></div>
    </div><div>${button('play','Rematch','primary')}${button('quit','Main menu')}</div></div>
  </section>`
}
