// Repeatable service-level demonstration. No AWS clients or persistent operator store.
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { fileURLToPath } from 'node:url'
import { repository, digest } from '../apps/api/documents.js'
import { sqlite } from '../apps/api/sqlite.js'
import { agreementId, agreement, customer, ref, batch } from './phase2-fixtures.js'

export async function demonstrate() {
  const store = sqlite(':memory:', { phase2:true })
  try {
    const editor = repository(store,'synthetic',[customer],{ actor:'editor' })
    const w = editor.workflows
    const reader = repository(store,'synthetic',[customer],{
      actor:'reader',
      authorise:({ action,context })=>action==='read' ||
        (action==='reprint' && context.account===ref.account)
    }).workflows
    const annex = await editor.save(customer,{
      id:randomUUID(), filename:'annex.txt', title:'Annex', category:'Legal', base:0
    },Buffer.from('Synthetic renewal conditions'))
    for (let base = 0; base < 3; base++) {
      const cursor = w.checkout(customer,agreementId,base)
      const edited = await w.edit(customer,agreementId,cursor,{
        ...agreement, body:base===2 ? agreement.body : 'Earlier terms ' + (base+1),
        parts:[{ id:annex.id, version:annex.version }]
      })
      assert.equal((await w.release(customer,agreementId,edited)).major,base+1)
    }
    const cursor = w.checkout(customer,agreementId,3)
    const draft = await w.edit(customer,agreementId,cursor,{ ...agreement, body:'Private proposed amendment' })
    const released = await reader.agreement(customer,agreementId,3)
    assert.equal(released.body,agreement.body)
    assert.equal(released.parts[0].sha256,annex.sha256)
    w.cancel(customer,agreementId,draft)
    const run = batch()
    const receipt = await w.sealReport(customer,run)
    const page = reader.reprint(customer,ref,2)
    assert.equal(page.sha256,digest(page.bytes))
    assert.equal(page.statement,'S-018')
    assert.throws(()=>reader.reprint(customer,{ ...ref, account:'ACCOUNT-B' }),{ status:404 })
    run.generation++
    run.layout.heading = 'Revised layout'
    await w.sealReport(customer,run)
    w.holdStatement(customer,ref,true)
    w.expireReport(customer,ref)
    assert.deepEqual(reader.reprint(customer,ref,2),page)
    assert.throws(()=>w.reprint(customer,{ ...ref,account:'ACCOUNT-B' }), { status:404 })
    return [
      agreementId + ' · Released v' + released.major + ' stayed readable during a private edit. ' + released.body,
      'Generation 1 · ' + receipt.statements + ' statements, ' + receipt.pageCount +
        ' reconciled pages and ' + receipt.totalCents + ' cents. The neighbouring account was denied.',
      page.statement + ' · Page 2 still matches its original SHA-256 after a layout change and expiry under hold. ' +
        'The unheld neighbour is unavailable.'
    ]
  } finally { store.close() }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const proof = await demonstrate()
  proof.forEach((message,i)=>console.log('P2.' + (i+1),message))
  console.log('Synthetic demonstration passed. Gate 1 and Gate 2 remain open.')
}
