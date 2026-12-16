import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { required, custodyPassed, browserPassed, suitePassed, parseRegister } from '../scripts/verification/checks.js'

test('missing, skipped, duplicate and failed tests cannot satisfy a suite', () => {
  const expected = [['demo', 2]]
  const a = { file:'demo.test.js', name:'first', status:'PASS' }
  const b = { ...a, name:'second' }
  assert.ok(suitePassed(expected, [a, b]))
  for (const tests of [[], [a], [a,a], ...['FAIL','SKIP','TODO'].map(status => [a, { ...b, status }])])
    assert.equal(suitePassed(expected, tests), false)
})

test('every custody metric is required and discrepancies block a pass', () => {
  const drill = { result:'PASS', ...required, restoreAndReconcileMs: 1000 }
  assert.ok(custodyPassed(drill))
  for (const key of Object.keys(drill)) {
    assert.equal(custodyPassed({ ...drill, [key]: undefined }), false)
    if (key !== 'restoreAndReconcileMs') assert.equal(custodyPassed({ ...drill, [key]: drill[key]+1 }), false)
  }
})

test('both browser sizes need byte-verified resume and exactly one visible revision', () => {
  const desktop = { width:1440, height:900, revisions:1, verifiedBytes:1049476, offsets:[0,1048576,1048576] }
  const phone = { ...desktop, width:390, height:844 }
  assert.ok(browserPassed([desktop, phone]))
  assert.equal(browserPassed([desktop]), false)
  for (const change of [{ offsets:[0,1048576,0] }, { revisions:2 }, { verifiedBytes:0 }])
    assert.equal(browserPassed([desktop, { ...phone, ...change }]), false)
})

test('the register covers all phases and preserves both independent volume decisions', () => {
  const source = readFileSync(new URL('../docs/acceptance.md', import.meta.url), 'utf8')
  const phases = parseRegister(source)
  assert.equal(phases.length, 10)
  assert.throws(() => parseRegister(source.replace('P9.B', 'P9.A')))
  assert.throws(() => parseRegister(source.replace('| P1.A |', '| P1.X |')))
})
