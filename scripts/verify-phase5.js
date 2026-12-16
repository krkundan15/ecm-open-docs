import assert from 'node:assert/strict'
import { createHash,randomUUID } from 'node:crypto'
import { mkdirSync,readdirSync,readFileSync,writeFileSync } from 'node:fs'
import { catalogue } from './review/catalog.js'
import { execute } from './review/execute.js'
import { benchmark } from './phase4-quality.js'
import { plan,score } from './phase5-trials.js'

const hash=createHash('sha256')
for(const dir of ['apps/api','apps/web','tests','scripts','scripts/verification','scripts/review']) {
  for(const name of readdirSync(dir).filter(n=>/\.(m?js|html|css)$/.test(n)).sort())
    hash.update(dir+'/'+name).update(readFileSync(dir+'/'+name))
}
hash.update(readFileSync('docs/acceptance.md'))
const build=hash.digest('hex')
const cases=catalogue().filter(c=>c.group==='Phase 5')
assert.ok(cases.length>=15 && cases.filter(c=>c.flow).length===4 && cases.some(c=>c.id==='parity'))
const folder='.local/phase5/'+randomUUID()
mkdirSync(folder,{recursive:true})
const write=(file,value)=>writeFileSync(folder+'/'+file,JSON.stringify(value,null,2)+'\n',{flag:'wx'})
write('trial-plan.json',plan)
const results=[]
for(const c of cases) {
  let frames=0
  const result=await execute(c,()=>frames++)
  if(c.kind==='Playwright')assert.ok(frames>=2)
  if(c.file)assert.equal(result.details.status,'PASS')
  results.push({id:c.id,code:c.code,title:c.title,frames,...result})
  console.log('PASS',c.id,frames?'· '+frames+' captures':'')
}
const recovery=[0,1,2,3].map(i=>benchmark(i,{recapture:true}))
const quality=recovery.map(({dataset,results},i)=>({cohort:i,dataset,...results.find(r=>r.kind==='degraded')}))
write('scan-manifests.json',recovery)
write('evidence.json',{time:new Date().toISOString(),runtime:process.version,build,gate:'OPEN',
  mode:'Synthetic SQLite, local Chrome, isolated MCP',results,quality,officers:score([])})
console.log('Gate 5 OPEN ·',folder+'/evidence.json')
console.log('Unaided usability trials have not been conducted.')
