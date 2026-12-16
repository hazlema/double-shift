import test from 'node:test'
import assert from 'node:assert/strict'
import { DamageCue } from '../src/damage.js'

test('a light hit gives immediate feedback, then the splatter outlasts the flash',()=>{
  const cue=new DamageCue()
  assert.equal(cue.stain(0),0)
  assert.equal(cue.flash(0),0)
  assert.ok(cue.hit(2,Math.PI,5))
  assert.equal(cue.flash(2),1)
  assert.equal(cue.stain(2),1)
  assert.equal(cue.flash(2.35),0)
  assert.ok(cue.stain(2.35)>.8)
  assert.equal(cue.stain(3.01),0)
})

test('sustained fire keeps the stain and latest direction without rapid flashes',()=>{
  const cue=new DamageCue()
  cue.hit(0,0,10)
  for(let i=1;i<=20;i++) {
    const time=i*.15
    assert.equal(cue.hit(time,i*.1,5),false)
    assert.equal(cue.stain(time),1)
    if(time>.32) assert.equal(cue.flash(time),0)
  }
  assert.equal(cue.loss,110)
  assert.equal(cue.angle,2)
  assert.ok(cue.hit(3.6,0,6))
  assert.equal(cue.flash(3.6),1)
  assert.equal(cue.loss,6)
})
