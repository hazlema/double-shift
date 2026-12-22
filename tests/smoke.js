import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import {pathToFileURL} from 'node:url'
const browser=await chromium.launch({channel:'chrome',headless:true,args:(process.env.CHROME_ARGS||'--enable-unsafe-swiftshader').split(' ').concat('--disable-dev-shm-usage')})
const page=await browser.newPage({viewport:{width:1440,height:900}})
page.setDefaultTimeout(15000)
const errors=[]
const training=process.argv.includes('--training')
const damage=process.argv.includes('--damage')
const complete=process.argv.includes('--complete')
const url=process.env.GAME_URL||pathToFileURL('Double Shift.html').href
if(url.startsWith('file:')){
  await page.context().setOffline(true)
  page.on('request',req=>{if(/^https?:/.test(req.url())) errors.push(req.url())})
}
page.on('pageerror',e=>{console.log(e);errors.push(e)})
page.on('console',m=>{if(['error','warning'].includes(m.type()))console.log(m.text().slice(0,400))})
const shot=async name=>{if(process.env.SHOTS!=="0")await page.screenshot({path:'/tmp/shift-'+name+'.png',timeout:8000})}
const click=key=>page.locator('[data-action="'+key+'"]').first().click()
const wait=view=>page.locator('body[data-view="'+view+'"]').waitFor()
const turn=yaw=>page.evaluate(movementX=>window.dispatchEvent(new MouseEvent('mousemove',{movementX})),yaw/.0021)
// Steer the way a player does, by keeping a marker in the middle of the screen,
// until the text we are waiting for shows up.
async function walk(marker,until,seconds=90) {
  await page.mouse.down({button:'right'})
  const end=Date.now()+seconds*1000
  for(;;) {
    if(await page.locator(until).count()) break
    assert.ok(Date.now()<end,'Never reached '+until)
    const x=await page.evaluate(text=>{
      const pin=[...document.querySelectorAll('.pin')].find(p=>p.textContent.includes(text))
      if(!pin) return null
      const arrow=pin.querySelector('i:last-child')?.textContent
      return arrow==='▶'?innerWidth*1.2:arrow==='◀'?-innerWidth*.2:parseFloat(pin.style.left)
    },marker)
    if(x!==null) {
      const {width,height}=page.viewportSize()
      const yaw=Math.atan((x/width*2-1)*Math.tan(39*Math.PI/180)*width/height)
      if(Math.abs(yaw)>.03) await turn(yaw*.8)
    }
    if(Math.random()<.2) await page.keyboard.press('Space')
    await page.waitForTimeout(90)
  }
  await page.mouse.up({button:'right'})
}
async function practice(){
  await click('train')
  await wait('field')
  await shot('intercept')
  // A slow first load can outlast Chrome's window for capturing the mouse. The
  // game asks again on the next click, so that is where to check.
  await page.keyboard.press('p')
  await click('resume')
  await page.waitForFunction(()=>!!document.pointerLockElement)
  await page.mouse.down({button:'right'})
  await page.locator('#mission:has-text("Hold left")').waitFor()
  await page.mouse.up({button:'right'})
  await shot('haul')
  await page.mouse.down()
  await page.locator('#mission:has-text("Haul stopped")').waitFor({timeout:45000})
  await page.mouse.up()
  await shot('success')
  await page.locator('#mission:has-text("Take the Engine relay")').waitFor()
  await walk('Engine relay','#mission:has-text("Hold the ring")')
  await shot('relay')
  await page.locator('#mission:has-text("Use the relay")').waitFor({timeout:60000})
  await walk('Engine relay','#mission:has-text("Press E")')
  await page.keyboard.press('e')
  await wait('buy')
  await shot('take')
  await click('command')
  await wait('command')
  await shot('orders')
  assert.ok(await page.locator('[data-action="return"]').isDisabled())
  await click('reinforce')
  await click('return')
  await wait('buy')
  await shot('rent')
  assert.match(await page.locator('.pay').innerText(),/100/)
  await click('select-breaker')
  await click('deploy')
  await wait('field')
  await shot('approach')
  await page.keyboard.down('w')
  await page.locator('#mission:has-text("Hold left")').waitFor({timeout:120000})
  await page.keyboard.up('w')
  await shot('breach')
  await page.mouse.down()
  await wait('ending')
  await page.mouse.up()
  await wait('stub')
  await shot('graduation')
  const record=await page.evaluate(()=>JSON.parse(localStorage.getItem('double-shift-records-1')))
  assert.deepEqual(record,{trained:true})
  await click('play')
  await wait('buy')
  assert.match(await page.locator('.pay').innerText(),/50/)
  await page.keyboard.press('p')
  await click('quit')
  await wait('menu')
  console.log('Training completed. Practice excluded from records. Live wallets reset.')
}
async function takeDamage(){
  await click('level-2')
  await click('play')
  await wait('buy')
  await click('select-sweeper')
  await click('deploy')
  await wait('field')
  assert.equal(await page.evaluate(()=>document.querySelector('#damage').style.opacity),'0')
  await page.keyboard.down('w')
  // Sample the first rendered hit before another volley can finish the pilot.
  page.setDefaultTimeout(180000)
  const cue=await page.evaluate(()=>new Promise((resolve,reject)=>{
    const start=performance.now()
    function sample(){
      const health=document.querySelector('#health.hurt')
      if(health) return resolve({
        opacity:Number(document.querySelector('#damage').style.opacity),
        flash:Number(document.querySelector('#flash').style.opacity),
        direction:Number(document.querySelector('#direction').style.opacity),
        loss:health.dataset.loss,
        painted:document.querySelector('#splatter').width===innerWidth
      })
      if(performance.now()-start>150000 || document.body.dataset.view!=='field')
        return reject(new Error('No visible damage cue during combat'))
      requestAnimationFrame(sample)
    }
    requestAnimationFrame(sample)
  }))
  assert.ok(cue.flash>0 && cue.opacity>0 && cue.direction>0 && cue.painted)
  assert.match(cue.loss,/^−[1-9]\d* HP$/)
  await shot('incoming')
  await page.locator('body[data-view="buy"]').waitFor({timeout:60000})
  await page.keyboard.up('w')
  await click('deploy')
  await wait('field')
  assert.equal(await page.evaluate(()=>document.querySelector('#damage').style.opacity),'0')
  console.log('Incoming damage and clean respawn verified',cue)
}
async function match(){
  await shot('menu')
  if(!complete){
    await page.setViewportSize({width:1280,height:720})
    await shot("wide")
    await page.setViewportSize({width:1024,height:768})
    await shot("small")
    await page.setViewportSize({width:1440,height:900})
  }
  await click('how')
  await shot('help')
  await click('back')
  await click(complete?'level-2':'level-0')
  await click('play')
  await wait('buy')
  await shot('buy')
  await click('command')
  await wait('command')
  await shot('command')
  if(complete) {
    await click('engine')
    await click('reinforce')
    assert.match(await page.locator('.budget').innerText(),/50/)
  } else {
    await click('turret')
    // Both rampart guns are already up, which leaves two open pads.
    await page.locator('.pad.place').first().waitFor()
    assert.equal(await page.locator('.pad').count(),2)
    await click('pad-2')
    await page.locator('.pad:not(.place)').first().waitFor()
    assert.equal(await page.locator('.pad').count(),1)
    assert.match(await page.locator('.budget').innerText(),/0/)
  }
  await shot('placed')
  await click('return')
  if(complete) await click('select-sweeper')
  await click('deploy')
  await wait('field')
  await shot(complete?'sweeper':'field')
  await page.waitForFunction(()=>!!document.pointerLockElement)
  // Back up to the clock door to take command.
  await page.keyboard.down('s')
  await page.locator('#interact:has-text("Take command")').waitFor({timeout:60000})
  await page.keyboard.up('s')
  await page.keyboard.press('e')
  await wait('command')
  await shot('live')
  await click('return')
  await wait('field')
  if(!complete){
    await turn(.8)
    await walk('Buy terminal','#interact:has-text("Buy terminal")')
    await page.keyboard.press('e')
    await wait('buy')
    // Nobody holds a relay yet, so the only way out is the one we came in by.
    assert.ok(await page.locator('[data-action="exit-0"]').isDisabled())
    await click('deploy')
    await wait('field')
    await page.keyboard.down('Tab')
    await page.locator('.scores td:has-text("Rivet")').waitFor()
    await shot('scores')
    await page.keyboard.up('Tab')
    await page.locator('.scores').waitFor({state:'detached'})
    const drawn=await page.evaluate(()=>{
      const c=document.querySelector('#radar')
      return c.getContext('2d').getImageData(0,0,c.width,c.height).data.some(v=>v>120)
    })
    assert.ok(drawn,'Empty minimap')
    await turn(-1.4)
  }
  await page.keyboard.down('w')
  await page.mouse.down()
  await page.waitForTimeout(1900)
  await shot('fight')
  await page.keyboard.up('w')
  await page.mouse.up()
  await page.keyboard.press('Escape')
  await shot('pause')
  if(!complete) {
    await page.locator('[data-setting="speed"]').fill('1.5')
    assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('double-shift-settings-1')).speed),1.5)
  }
  await click('resume')
  await wait('field')
  if(complete){
    await page.locator('.stub').waitFor({timeout:980000})
    await page.waitForTimeout(800)
    await shot('stub')
    const result=await page.locator('.stub').innerText()
    console.log(result)
    await click('play')
    await wait('buy')
    await page.keyboard.press('Escape')
    await click('quit')
    await wait('menu')
    assert.ok(await page.evaluate(()=>JSON.parse(localStorage.getItem('double-shift-records-1'))[2].grade))
  }
}
try {
  await page.goto(url,{waitUntil:'networkidle'})
  if(training) await practice()
  else if(damage) await takeDamage()
  else await match()
  assert.deepEqual(errors,[])
}finally{
  console.log(await page.locator('body').innerText())
  await browser.close()
}
