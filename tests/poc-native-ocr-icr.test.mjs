import test from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { normalise, looksEmpty, proposal } from '../docs/poc-native-ocr-icr/bench/guard.mjs'
import { score, distance } from '../docs/poc-native-ocr-icr/bench/score.mjs'

const read = file => readFileSync(new URL('../docs/poc-native-ocr-icr/'+file,import.meta.url),'utf8')
const load = file => JSON.parse(read('bench/'+file+'.json'))
const {predictions,scores} = load('observed')
const report = JSON.parse(read('index.html').match(/<script type="application\/json" id="data">([^<]+)<\/script>/)[1])
const crops = load('crops')
const second = load('second')

test('Recognition trial · all 108 crop hashes, predictions, labels and saved inspector values agree', () => {
  const fixtures = [...crops,...second]
  assert.equal(new Set(fixtures.map(r=>r.id)).size,108)
  assert.equal(predictions.length,108)
  assert.equal(report.rows.length,108)
  assert.deepEqual(report.scores,scores)
  for (const [i,crop] of fixtures.entries()) {
    const {sha256,...fields}=crop
    const {sha256:digest,id,...values}=predictions[i]
    assert.equal(createHash('sha256').update(Buffer.from(crop.png,'base64')).digest('hex'),sha256)
    assert.equal(digest,sha256)
    assert.equal(id,crop.id)
    assert.deepEqual(report.rows[i],{...fields,...values,set:i<crops.length?'A':'B',guard:proposal(values)})
  }
})

test('Recognition trial · raw readings reproduce every score for each separate set and family', () => {
  for (const [name,rows] of [['first',crops],['second',second]]) {
    const ids = new Set(rows.map(c=>c.id))
    const readings = predictions.filter(c=>ids.has(c.id))
    assert.deepEqual(score(rows,readings),scores[name])
    assert.throws(()=>score(rows,readings.slice(1)))
    assert.throws(()=>score(rows,[...readings.slice(1),readings[1]]))
    assert.throws(()=>score(rows,[{...readings[0],sha256:'wrong'},...readings.slice(1)]))
  }
  assert.deepEqual([scores.first.print.paddle.exact,scores.second.print.paddle.exact],[36,36])
  assert.deepEqual([scores.second.print.guard.proposed,scores.second.print.guard.abstained],[27,6])
})

test('Recognition trial · invented, missing, wrong and withheld values cannot improve exact match', () => {
  const samples = ['007','60 days','A','Z','',''].map((truth,id)=>({truth,id,sha256:'f'+id,kind:'scan',family:'Form'}))
  const output = ['007','60','',null,'X',''].map((value,id)=>({id,sha256:'f'+id,tess:value,paddle:value,trocr:value}))
  const {tess:r}=score(samples,output).print
  assert.equal(r.exact,2)
  assert.equal(r.correct,1)
  assert.equal(r.proposed,3)
  assert.equal(r.invented,1)
  assert.equal(r.missed,2)
  assert.equal(r.abstained,1)
  assert.equal(r.recall,.25)
  assert.equal(r.precision,.3333)
  assert.equal(score(samples,output.map(row=>({...row,tess:null}))).print.tess.precision,null)
})

test('Recognition trial · preserve punctuation, case, units and leading zeros when comparing strings', () => {
  assert.equal(normalise('  A\n  007  '),'A 007')
  assert.equal(distance('A 007','A 07'),1)
  assert.equal(distance('e','é'),1)
  assert.equal(distance('','abc'),3)
  for (const [tess,paddle] of [['0','O'],['a','A'],['60 days','60'],['12.00','1200'],['','']])
    assert.equal(proposal({tess,paddle,empty:false}),null)
  assert.equal(proposal({tess:' 004021 ',paddle:'004021',empty:false}),'004021')
})

test('Recognition trial · a blank is provisional, a stray mark prevents a blank suggestion', () => {
  const image=new Uint8Array(100).fill(255)
  image.fill(15,20,30)
  assert.equal(looksEmpty(image,10,10),true)
  assert.equal(proposal({tess:'1',paddle:'1',empty:true}),'')
  image[56]=40
  assert.equal(looksEmpty(image,10,10),false)
  assert.throws(()=>looksEmpty(image,11,10))
})

test('Recognition trial · the two fixed-grid baselines distinguish obliterated digits from noise', () => {
  const reports=load('phase4-observed')
  assert.equal(reports.length,2)
  for(const {results,errors} of reports) {
    const degraded=results.find(row=>row.kind==='degraded')
    assert.equal(degraded.n,100)
    assert.equal(degraded.correct+errors.length,degraded.n)
    const lost=errors.filter(row=>row.filledCell)
    assert.equal(lost.length,10)
    for(const row of lost) {
      assert.notEqual(row.expected[0],row.alternativeWithIdenticalPixels[0])
      assert.equal(row.expected.slice(1),row.alternativeWithIdenticalPixels.slice(1))
      assert.ok(row.noDamageExact)
    }
    assert.equal(errors.filter(row=>!row.filledCell && row.cleanExact).length,2)
  }
})
