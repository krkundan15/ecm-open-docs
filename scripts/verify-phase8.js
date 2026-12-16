import assert from 'node:assert/strict'
import { createHash,randomUUID } from 'node:crypto'
import { mkdirSync,readdirSync,readFileSync,writeFileSync } from 'node:fs'
import { catalogue } from './review/catalog.js'
import { execute } from './review/execute.js'
import { protocol } from '../apps/api/operations/comparison.js'
import { inspectLoss } from './phase8-scans.js'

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
const cases=catalogue().filter(c=>c.group==='Phase 8')
assert.equal(cases.filter(c=>c.file).length,10)
assert.equal(cases.filter(c=>c.flow).length,4)
assert.equal(cases.filter(c=>c.kind==='SQLite drill').length,1)
const folder='.local/phase8/'+randomUUID()
mkdirSync(folder,{recursive:true})
const write=(file,value)=>writeFileSync(folder+'/'+file,JSON.stringify(value,null,2)+'\n',{flag:'wx'})
const results=[]
const plan=protocol()
write('protocol.json',{build,started,plan})
for(const c of cases) {
  let frames=0
  const result=await execute(c,()=>frames++).catch(error=>{
    write('failure.json',{build,started,failed:c.id,previous:results.map(r=>r.id),message:error.message.slice(0,500),gate:'OPEN'})
    throw error
  })
  if(c.id==='paired-trials')assert.deepEqual(result.details.plan,plan)
  if(c.flow)assert.ok(frames>=2)
  if(c.file)assert.equal(result.details.status,'PASS')
  results.push({id:c.id,code:c.code,title:c.title,frames,...result})
  console.log('PASS',c.id,frames?'· '+frames+' captures':'')
}
const scans=inspectLoss()
const quality={gate:scans.gate,recaptures:scans.recaptures,ambiguous:scans.loss.length,
  original:scans.original.map(({cases,failed,...row})=>row),
  sensitivity:scans.sensitivity.map(({rows,...row})=>row)}
assert.equal(fingerprint(),build,'Source changed during verification. Repeat the checks.')
write('scan-manifests.json',scans)
write('evidence.json',{started,finished:new Date().toISOString(),runtime:process.version,build,
  mode:'Automated local synthetic self-comparison',gate:'OPEN',incumbentMeasured:false,
  costsObserved:false,results,quality})
console.log('Gate 8 OPEN ·',folder+'/evidence.json')
