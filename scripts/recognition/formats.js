// Optional end-to-end CPU check for individual image revisions and manual fallback.
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {DatabaseSync} from 'node:sqlite'
import {readFileSync} from 'node:fs'
import {sqlite} from '../../apps/api/sqlite.js'
import {repository,digest} from '../../apps/api/documents.js'
import {scans} from '../../apps/api/scans.js'
import {render,toImage} from '../../apps/api/ocr/render.js'
import {localReader} from '../../apps/api/ocr/client.js'

const db=new DatabaseSync(':memory:'),store=sqlite(':memory:')
const customer='CUST1002',id=randomUUID(),repo=repository(store,'demo',[customer])
const reader=localReader()
try {
  const service=scans(db,{reader}),manual=scans(db,{reader,enabled:false})
  const page=await render(readFileSync('examples/recognition/print.pdf'),1)
  const jpeg=await toImage(page).jpeg({quality:92}).toBuffer()
  let prior
  for(const [base,bytes,ext] of [[0,page.png,'png'],[1,jpeg,'jpg']]) {
    const ref={customer,id,version:base+1,page:1}
    await repo.save(customer,{id,base,category:'Legal',title:'Test scan',filename:'test.'+ext},bytes)
    const initial=await service.open(repo,ref)
    assert.equal(initial.sha256,digest(bytes))
    if(prior)await assert.rejects(service.open(repo,{...ref,layer:prior.layer}),{status:422})
    const layer=await service.open(repo,ref,'recognise',{expected:initial.key,mode:'print'})
    assert.equal(layer.fields.length,5)
    assert.equal(layer.fields[0].value,'10 calendar days before renewal')
    assert.deepEqual(layer.fields,(await manual.open(repo,ref)).fields)
    const saved=await manual.open(repo,ref,'annotate',{layer:layer.layer,expected:layer.key,field:0,
      value:layer.fields[0].value,reason:'Checked against synthetic original'})
    assert.ok(!saved.fields[0].requiresReview)
    assert.deepEqual((await repo.read(customer,id,ref.version)).bytes,bytes)
    await assert.rejects(service.open(repo,{...ref,page:2}),{status:422})
    await assert.rejects(service.open(repo,ref,'recognise',{mode:'print',expected:layer.key,region:[50,50,1000,80]}),{status:400})
    console.log('PASS',ext,ref.version,'verified original, live OCR, manual review and crop bounds')
    prior=layer
  }
  const blank=await toImage({gray:Buffer.alloc(100*100,255),width:100,height:100}).png().toBuffer()
  for(const mode of ['print','digits','cursive']) {
    const {result}=await reader.read({bytes:blank,page:1,mode})
    assert.equal(result.fields.length,0)
  }
  await assert.rejects(reader.read({bytes:Buffer.from('invalid'),page:1}),{status:422})
  console.log('PASS blank and malformed input')
} finally {reader.close();store.close();db.close()}
