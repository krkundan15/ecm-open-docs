import assert from 'node:assert/strict'
import { createHash,randomUUID } from 'node:crypto'
import { mkdirSync,readdirSync,readFileSync,writeFileSync } from 'node:fs'
import { catalogue } from './review/catalog.js'
import { execute } from './review/execute.js'
import { operationsWorker } from '../apps/api/operations/worker.js'
import { singleScans } from './phase6-scans.js'

function fingerprint() {
  const hash=createHash('sha256')
  function add(dir) {
    for(const entry of readdirSync(dir,{withFileTypes:true}).sort((a,b)=>a.name.localeCompare(b.name,'en'))) {
      const path=dir+'/'+entry.name
      if(entry.isDirectory() && entry.name!=='node_modules')add(path)
      if(entry.isFile() && /\.(m?js|html|css)$/.test(entry.name))hash.update(path).update(readFileSync(path))
    }
  }
  for(const dir of ['apps','tests','scripts'])add(dir)
  return hash.update(readFileSync('docs/acceptance.md')).digest('hex')
}
const build=fingerprint()
const started=new Date().toISOString()
const cases=catalogue().filter(c=>c.group==='Phase 6')
assert.equal(cases.filter(c=>c.file).length,13)
assert.equal(cases.filter(c=>c.flow).length,4)
assert.equal(cases.filter(c=>c.id==='volume').length,1)
const folder='.local/phase6/'+randomUUID()
mkdirSync(folder,{recursive:true})
const write=(file,value)=>writeFileSync(folder+'/'+file,JSON.stringify(value,null,2)+'\n',{flag:'wx'})
const results=[]
for(const c of cases) {
  let frames=0
  const result=await execute(c,()=>frames++)
  if(c.flow)assert.ok(frames>=2)
  if(c.file)assert.equal(result.details.status,'PASS')
  results.push({id:c.id,code:c.code,title:c.title,frames,...result})
  console.log('PASS',c.id,frames?'· '+frames+' captures':'')
}
const operations=await operationsWorker()
const scans=singleScans()
const summary=rows=>rows.map(({cases,...row})=>row)
const quality={original:summary(scans.original),partial:summary(scans.partial),paired:summary(scans.paired),streaks:summary(scans.streaks),
  ambiguity:scans.ambiguity,originalTargetMet:scans.original.every(r=>r.correct/r.n>=.98)}
assert.equal(fingerprint(),build,'Source changed during verification. Repeat the checks.')
write('scan-manifests.json',scans)
write('evidence.json',{started,finished:new Date().toISOString(),runtime:process.version,build,
  mode:'Automated local synthetic checks only',gate:'OPEN',monthObserved:false,independentSites:false,
  costsObserved:false,results,operations,quality})
console.log('Gate 6 OPEN ·',folder+'/evidence.json')
