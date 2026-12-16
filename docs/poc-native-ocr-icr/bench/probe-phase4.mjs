// Keep the existing Phase 4 fixed-grid workload separate from the 108 natural-font crops.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { benchmark } from '../../../scripts/phase4-quality.js'
import { recognise, scan } from '../../../apps/api/recognition.js'

const digest = value => createHash('sha256').update(Buffer.from(value,'base64')).digest('hex')
const reports=[]
for (const cohort of [0,1]) {
  const {labels,dataset,results} = benchmark(cohort)
  const target = results.find(row=>row.kind==='degraded')
  const cases = labels.filter(row=>row.kind==='degraded')
  const errors=[]
  for (const [i,row] of cases.entries()) {
    const input={
      notice:row.target, amount:(500+i*73+cohort*50000+3*9000)+' CENTS',
      hand:String(10+((i+cohort)*11)%89),rotation:i%4,skew:(i%3)-1,
      seed:i,noise:9,damage:i%10===0
    }
    const pixels=scan(input)
    assert.equal(digest(pixels),row.sha256,'Phase 4 changed. Reconcile the synthetic labels before comparing.')
    const reading=recognise(pixels).fields[0].value
    if (reading===row.target) continue
    const noDamage=scan({...input,damage:false})
    const clean=scan({...input,damage:false,noise:0})
    // A different first digit can become identical after the damaged cell is filled.
    const alt=(row.target[0]==='1'?'2':'1')+row.target.slice(1)
    const same=scan({...input,notice:alt})===pixels
    errors.push({family:row.family,sha256:row.sha256,expected:row.target,reading,
      filledCell:input.damage,alternativeWithIdenticalPixels:same?alt:null,
      noDamageExact:recognise(noDamage).fields[0].value===row.target,
      cleanExact:recognise(clean).fields[0].value===row.target})
  }
  assert.equal(target.n-target.correct,errors.length)
  reports.push({cohort,dataset,results,errors})
}
console.log(JSON.stringify(reports,null,2))
