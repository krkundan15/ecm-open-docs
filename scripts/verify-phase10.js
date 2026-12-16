import assert from 'node:assert/strict'
import { createHash,randomUUID } from 'node:crypto'
import { mkdirSync,readdirSync,readFileSync,writeFileSync } from 'node:fs'
import { catalogue } from './review/catalog.js'
import { execute } from './review/execute.js'
import { playwright } from './verification/browser.js'
import { originalTrial,columnTrial } from './phase10-scans.js'

function fingerprint() {
  const h=createHash('sha256')
  for(const dir of ['apps/api','apps/api/operations','apps/web','scripts','scripts/review','scripts/verification','tests']) {
    for(const file of readdirSync(dir).filter(f=>/\.(m?js|html|css)$/.test(f)).sort()) {
      const path=dir+'/'+file
      h.update(path).update(readFileSync(path))
    }
  }
  return h.update(readFileSync('docs/acceptance.md')).digest('hex')
}

const folder='.local/phase10/'+randomUUID()
mkdirSync(folder,{recursive:true})
console.log('Local evidence',folder)
const save=(file,value)=>writeFileSync(folder+'/'+file,JSON.stringify(value,null,2)+'\n',{flag:'wx'})
const build=fingerprint(),started=new Date().toISOString()
const cases=catalogue().filter(c=>c.group==='Phase 10')
assert.equal(cases.filter(c=>c.file).length,11)
assert.equal(new Set(cases.filter(c=>c.flow).map(c=>c.flow+c.width)).size,6)
const results=[]
let browser
try {
  for(const c of cases) {
    if(c.flow)browser??=await playwright().chromium.launch({channel:'chrome',headless:true})
    const captures=[]
    const result=await execute({...c,browser},frame=>{
      const path=c.id+'-'+captures.length+'.jpg'
      writeFileSync(folder+'/'+path,Buffer.from(frame.image.split(',')[1],'base64'),{flag:'wx'})
      captures.push({path,title:frame.title})
    })
    if(c.flow)assert.equal(captures.length,2)
    else assert.equal(result.details.status,'PASS')
    results.push({id:c.id,code:c.code,title:c.title,captures,...result})
    console.log('PASS',c.id)
  }
  const reports=results.filter(r=>r.details.report).map(r=>r.details.report)
  assert.equal(new Set(reports.map(r=>r.root)).size,1)
  for(let i=0;i<3;i++)assert.deepEqual(reports[i],reports[i+3])
  const {original,...quality}=originalTrial()
  const {trials,...partial}=columnTrial()
  assert.equal(fingerprint(),build,'Verification inputs changed during the run')
  save('original.json',original)
  save('columns.json',trials)
  save('evidence.json',{build,started,finished:new Date().toISOString(),runtime:process.version,
    mode:'Local synthetic developer checks',manualApproval:false,training:false,promoted:false,
    gate:'OPEN',results,quality,partial})
  console.log('PASS',results.length,'developer checks · release open',quality,partial)
} catch(error) {
  save('failure.json',{build,started,passed:results.map(r=>r.id),message:error.message.slice(0,500)})
  throw error
} finally {await browser?.close()}
