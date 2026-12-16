import assert from 'node:assert/strict'
import { createHash,createPublicKey,randomUUID } from 'node:crypto'
import { mkdirSync,readdirSync,readFileSync,writeFileSync } from 'node:fs'
import { catalogue } from './review/catalog.js'
import { execute } from './review/execute.js'
import { playwright } from './verification/browser.js'
import { planFor } from '../apps/api/operations/campaign-plan.js'
import { authenticate } from '../apps/api/operations/inventory.js'
import { scanAudit } from './phase9-scans.js'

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
const build=fingerprint(),started=new Date().toISOString()
const cases=catalogue().filter(c=>c.group==='Phase 9')
assert.equal(cases.filter(c=>c.file).length,10)
assert.equal(cases.filter(c=>c.flow).length,6)
assert.equal(cases.filter(c=>c.kind==='SQLite drill').length,2)
const folder='.local/phase9/'+randomUUID()
mkdirSync(folder,{recursive:true})
const write=(file,value)=>writeFileSync(folder+'/'+file,JSON.stringify(value,null,2)+'\n',{flag:'wx'})
const results=[],keys=new Set()
const plans=['A','B'].map(id=>planFor(id,true))
write('protocol.json',{build,started,plans})
console.log('Evidence directory',folder)
let browser
try {
  for(const c of [...cases.filter(c=>!c.flow),...cases.filter(c=>c.flow)]) {
    let frames=0
    if(c.flow)browser??=await playwright().chromium.launch({channel:'chrome',headless:true})
    const result=await execute({...c,browser},()=>frames++)
    if(c.flow)assert.ok(frames>=2)
    if(c.file)assert.equal(result.details.status,'PASS')
    if(c.id.startsWith('inventory-')) {
      const {plan,signed,verificationKey,shards,totals}=result.details
      assert.deepEqual(plan,plans.find(p=>p.id===c.id.at(-1)))
      assert.ok(!keys.has(verificationKey))
      keys.add(verificationKey)
      const trusted=createPublicKey({key:Buffer.from(verificationKey,'base64'),format:'der',type:'spki'})
      const receipt=authenticate(signed,trusted)
      assert.equal(receipt.id,plan.id)
      assert.equal(receipt.documents,totals.documents)
      assert.equal(receipt.receipts.length,4)
      for(const m of receipt.receipts)for(const k of ['bytes','documents','revisions'])
        assert.equal(m[k],shards[m.shard][k])
      write('sample-'+plan.id+'.json',result.details)
    }
    results.push({id:c.id,code:c.code,title:c.title,frames,...result})
    console.log('PASS',c.id,frames?'· '+frames+' captures':'')
  }
  const scans=scanAudit()
  const quality={...scans,cohorts:scans.cohorts.map(({rows,...c})=>c)}
  assert.equal(fingerprint(),build,'Source changed during verification. Repeat the checks.')
  write('scan-manifests.json',scans)
  write('evidence.json',{started,finished:new Date().toISOString(),runtime:process.version,build,
    mode:'Local samples only',gate9A:'OPEN',gate9B:'DEFERRED',independentReview:false,incumbentMeasured:false,
    costsObserved:false,results,quality})
  console.log('9A OPEN · 9B DEFERRED ·',folder+'/evidence.json')
} catch(error) {
  write('failure.json',{build,started,previous:results.map(r=>r.id),message:error.message.slice(0,500),qualified:false})
  throw error
} finally {await browser?.close()}
