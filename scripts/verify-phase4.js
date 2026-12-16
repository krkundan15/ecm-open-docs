import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { createHash,randomUUID } from 'node:crypto'
import { mkdirSync,readdirSync,readFileSync,writeFileSync } from 'node:fs'
import { benchmark } from './phase4-quality.js'
import { catalogue } from './review/catalog.js'
import { phase4Browser } from './verification/phase4-browser.js'
import { budgets } from '../apps/api/administration.js'

const cases=catalogue().filter(c=>c.group==='Phase 4')
const hash=createHash('sha256')
for(const dir of ['apps/api','apps/web','tests','scripts','scripts/verification','scripts/review']) {
  for(const file of readdirSync(dir).filter(f=>/\.(m?js|html|css)$/.test(f)).sort())
    hash.update(dir+'/'+file).update(readFileSync(dir+'/'+file))
}
hash.update(readFileSync('docs/acceptance.md'))
const build=hash.digest('hex')
const run=execFileSync(process.execPath,['--test','--test-reporter=./scripts/verification/reporter.js','tests/phase4.test.mjs'],
  {encoding:'utf8',timeout:120000,windowsHide:true})
const checks=run.trim().split(/\r?\n/).map(line=>JSON.parse(line))
assert.deepEqual(checks.map(r=>r.name).sort(),cases.filter(c=>c.file).map(t=>t.name).sort())
assert.ok(checks.length>=10 && checks.every(t=>t.status==='PASS'))
console.log('PASS',checks.length,'service and admin tests')
const browsers=[]
for(const entry of cases.filter(c=>c.flow)) {
  browsers.push(await phase4Browser(entry))
  console.log('PASS',entry.flow,entry.width)
}
assert.equal(new Set(browsers.map(b=>b.flow+'-'+b.width)).size,6)
const quality=[benchmark(0),benchmark(1)]
const recaptures=[2,3].map(n=>benchmark(n,{recapture:true}))
assert.equal(new Set(quality.flatMap(q=>q.labels.map(l=>l.sha256))).size,1000)
const manual=[...new Set(quality.flatMap(q=>q.results.filter(r=>r.disposition==='Manual only').map(r=>r.kind)))]
const folder='.local/phase4/'+randomUUID()
mkdirSync(folder,{recursive:true})
const report={time:new Date().toISOString(),runtime:process.version,build,mode:'Local synthetic',gate:'OPEN',
  threshold:0.98,budgets,manual,checks,browsers,quality,recaptures}
writeFileSync(folder+'/evidence.json',JSON.stringify(report,null,2)+'\n',{flag:'wx'})
console.log('Manual classes',manual.join(', '),'· All handwriting needs confirmation.')
console.log('Gate 4 OPEN ·',folder+'/evidence.json')
