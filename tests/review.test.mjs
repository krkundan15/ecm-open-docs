import test from 'node:test'
import assert from 'node:assert/strict'
import { reviewQueue } from '../scripts/review/controller.js'

const cases = [{ id:'first' },{ id:'second' }]

test('approval starts exactly one case and stale clicks cannot start the next one', async () => {
  const calls = []
  const queue = reviewQueue(cases,t=>{ calls.push(t.id); return { summary:'ok' } })
  assert.deepEqual(calls,[])
  assert.equal(queue.act('run',0),true)
  assert.equal(queue.act('run',0),false)
  assert.equal(queue.act('accept',1),false)
  await queue.settled()
  assert.equal(queue.snapshot().state,'passed')
  assert.equal(queue.act('accept',2),true)
  assert.equal(queue.act('run',2),false)
  assert.equal(queue.snapshot().state,'ready')
  assert.deepEqual(calls,['first'])
  assert.equal(queue.act('run',3),true)
  await queue.settled()
  assert.deepEqual(calls,['first','second'])
  assert.equal(queue.act('accept',5),true)
  assert.equal(queue.snapshot().state,'complete')
  assert.equal(queue.act('run',6),false)
})

test('failed and rejected checks stay locked until a fresh approved retry passes', async () => {
  let count = 0
  const queue = reviewQueue(cases,()=>{ if (!count++) throw Error('test failure') })
  const act = action=>queue.act(action,queue.snapshot().revision)
  act('run')
  await queue.settled()
  assert.equal(queue.snapshot().state,'failed')
  assert.equal(act('accept'),false)
  act('run')
  await queue.settled()
  assert.equal(act('hold'),true)
  assert.equal(act('accept'),false)
  assert.equal(queue.snapshot().current,0)
  assert.equal(act('run'),true)
  await queue.settled()
  assert.equal(act('accept'),true)
  assert.equal(queue.snapshot().current,1)
  assert.equal(count,3)
})

test('an old capture callback cannot alter evidence after the review advances', async () => {
  let capture
  const queue = reviewQueue(cases,(_,show)=>{ capture=show; show({ title:'first' }) })
  queue.act('run',0)
  await queue.settled()
  assert.equal(queue.snapshot().frames.length,1)
  queue.act('accept',2)
  capture({ title:'late' })
  assert.deepEqual(queue.snapshot().frames,[])
  assert.equal(queue.act('accept',3),false)
})
