import test from 'node:test'
import assert from 'node:assert/strict'
import { estimate } from '../scripts/scale.js'

test('10B scenario distinguishes decimal PB from billable GiB and accounts for migration duty',()=>{
  const model = estimate(1e10)
  assert.equal(model.originalsPB,20)
  assert.equal(model.retainedPB,24)
  assert.equal(model.docsPerSecond,919)
  assert.equal(model.internetTB,100)
  assert.equal(model.recentIndexDocuments,5e8)
  assert.equal(model.monthlyStorageUSD,536441.8)
  assert.throws(()=>estimate(1e10,2,.2,.024,180,0))
})
