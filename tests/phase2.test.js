import test from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID, randomBytes } from 'node:crypto'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { unlinkSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import { sqlite } from '../apps/api/sqlite.js'
import { digest, repository } from '../apps/api/documents.js'
import { protect, restore } from '../apps/api/recovery.js'
import { agreementId as id, customer as c, agreement, batch, ref } from '../scripts/phase2-fixtures.js'

const pk = 'bank#' + c
const path = () => join(tmpdir(),'phase2-' + randomUUID() + '.sqlite')
function setup(t, file = ':memory:') {
  const store = sqlite(file,{ phase2:true })
  t.after(() => { store.close(); if (file !== ':memory:') unlinkSync(file) })
  const repo = repository(store,'bank',[c],{ actor:'editor' })
  const user = options => repository(store,'bank',[c],options).workflows
  return { store, repo, a:repo.workflows, b:user({ actor:'other' }), user }
}
async function publish(w, base = 0, value = agreement) {
  const cursor = w.checkout(c,id,base)
  return w.release(c,id,await w.edit(c,id,cursor,value))
}

test('P2.1 · a private draft leaves the released copy readable and cancellation fences old tokens', async t => {
  const { a,b,store,repo } = setup(t)
  const original = await publish(a)
  const checkout = a.checkout(c,id,1)
  assert.throws(() => b.checkout(c,id,1), { status:409 })
  const edit = await a.edit(c,id,checkout,{ ...agreement, body:'Private amendment' })
  assert.equal(a.workingCopy(c,id,edit).body,'Private amendment')
  assert.throws(() => b.workingCopy(c,id,edit), { status:409 })
  await assert.rejects(b.release(c,id,edit), { status:409 })
  assert.equal((await b.agreement(c,id)).receiptId,original.receiptId)
  assert.throws(() => a.cancel(c,id,checkout), { status:409 })
  a.cancel(c,id,edit)
  const newer = a.checkout(c,id,1)
  await assert.rejects(a.release(c,id,edit), { status:409 })
  a.cancel(c,id,newer)
  assert.equal(store.entries(pk,'audit').filter(e => e.action === 'agreement-released').length,1)
  assert.deepEqual(await repo.list(c),[])
})

test('P2.1 · modified working bytes cannot be released and a failed audit leaves the checkout intact', async t => {
  const file = path()
  const { a } = setup(t,file)
  const cursor = await a.edit(c,id,a.checkout(c,id,0),agreement)
  const db = new DatabaseSync(file)
  try {
    db.exec("CREATE TRIGGER stop BEFORE INSERT ON journal WHEN NEW.kind='audit' BEGIN SELECT RAISE(ABORT,'audit failed'); END")
    await assert.rejects(a.release(c,id,cursor), /audit failed/)
    db.exec('DROP TRIGGER stop')
    assert.equal(a.workingCopy(c,id,cursor).body,agreement.body)
    await assert.rejects(a.agreement(c,id), { status:404 })
    db.exec("UPDATE agreement_drafts SET draft='{}'")
    await assert.rejects(a.release(c,id,cursor), { status:422 })
    assert.throws(() => a.workingCopy(c,id,cursor), { status:422 })
  } finally { db.close() }
})

test('P2.1 · only one checkout and release win across independent SQLite connections', async t => {
  const file = path()
  const { a } = setup(t,file)
  const other = sqlite(file,{ phase2:true })
  const b = repository(other,'bank',[c],{ actor:'other' }).workflows
  try {
    const cursor = a.checkout(c,id,0)
    assert.throws(() => b.checkout(c,id,0), { status:409 })
    const edit = await a.edit(c,id,cursor,agreement)
    const results = await Promise.allSettled([a.release(c,id,edit),a.release(c,id,edit)])
    assert.equal(results.filter(r=>r.status==='fulfilled').length,1)
    assert.equal(results.find(r=>r.status==='rejected').reason.status,409)
    assert.throws(() => b.checkout(c,id,0), { status:409 })
    assert.equal((await b.agreement(c,id)).major,1)
  } finally { other.close() }
})

test('P2.1 · compound releases pin exact original bytes and recheck document and folder rights', async t => {
  const { a,repo,store,user } = setup(t)
  const file = { id:randomUUID(), filename:'item.txt', title:'Annex', category:'Legal', base:0 }
  const first = await repo.save(c,file,Buffer.from('First'))
  await publish(a,0,{ ...agreement, parts:[{ id:file.id, version:1 }] })
  await repo.save(c,{ ...file,base:1 },Buffer.from('Second'))
  await publish(a,1,{ ...agreement, body:'Updated agreement' })
  const old = await a.agreement(c,id,1)
  assert.equal(old.parts[0].sha256,first.sha256)
  assert.equal(old.parts[0].receiptId,first.receiptId)
  assert.equal((await a.agreement(c,id)).major,2)
  for (const deny of [r=>r.id===file.id,r=>r.context?.folder==='Contracts']) {
    const limited = user({ authorise:r=>!deny(r) })
    await assert.rejects(limited.agreement(c,id,1),{ status:404 })
  }
  store.content = () => Buffer.from('wrong')
  await assert.rejects(a.agreement(c,id,1),{ status:422 })
})

test('P2.1 · hold and revoked publishing rights are rechecked after a draft is saved', async t => {
  const { store,user } = setup(t)
  let allowed = true
  const editor = user({ authorise:({ action }) => action !== 'release' || allowed })
  await publish(editor)
  const draft = await editor.edit(c,id,editor.checkout(c,id,1),{ ...agreement, folder:'Filed' })
  store.maintenance.preserve(pk,id,{ retention:'extended',held:true },'records')
  await assert.rejects(editor.release(c,id,draft), { status:409 })
  store.maintenance.preserve(pk,id,{ retention:'extended',held:false },'records')
  allowed = false
  await assert.rejects(editor.release(c,id,draft), { status:404 })
  assert.equal((await editor.agreement(c,id)).major,1)
  allowed = true
  assert.equal((await editor.release(c,id,draft)).major,2)
})

test('P2.2 · invalid resources, duplicate accounts, page gaps and mismatched totals never publish', async t => {
  const { a,store } = setup(t)
  for (const change of [
    r=>delete r.layout.font, r=>delete r.layout.overlay, r=>r.controls[1].account='ACCOUNT-A',
    r=>r.pages.pop(), r=>r.pages[0].number=1, r=>r.pages[0].account='ACCOUNT-B',
    r=>r.controls[0].cents++, r=>r.totalCents++, r=>r.pages[0].cents=1.2,
    r=>r.pages[0].text='CONTENTDESK-SYNTHETIC-QUARANTINE'
  ]) {
    const input = batch()
    change(input)
    await assert.rejects(a.sealReport(c,input),{ status:422 })
    assert.throws(() => a.reprint(c,ref),{ status:404 })
  }
  assert.deepEqual(store.entries(pk,'audit'),[])
})

test('P2.2 · interrupted indexing rolls back the whole run and replay preserves one receipt', async t => {
  const file = path()
  const { a, store } = setup(t,file)
  const db = new DatabaseSync(file)
  try {
    db.exec("CREATE TRIGGER stop BEFORE INSERT ON statement_index WHEN NEW.position=1 BEGIN SELECT RAISE(ABORT,'interrupted'); END")
    await assert.rejects(a.sealReport(c,batch()),/interrupted/)
    assert.throws(() => a.reprint(c,ref), { status:404 })
    assert.equal(db.prepare('SELECT count(*) AS n FROM report_generations').get().n,0)
    db.exec('DROP TRIGGER stop')
    const first = await a.sealReport(c,batch())
    assert.equal(first.pageCount,3)
    assert.equal(first.totalCents,7600)
    assert.deepEqual(await a.sealReport(c,batch()),first)
    const altered = batch()
    altered.pages[0].text = 'Changed'
    await assert.rejects(a.sealReport(c,altered), { status:409 })
    assert.equal(store.entries(pk,'audit').filter(e=>e.action==='report-sealed').length,1)
  } finally { db.close() }
})

test('P2.3 · page two and whole reprints stay pinned after a new generation and reject corruption', async t => {
  const file = path()
  const { a } = setup(t,file)
  const input = batch()
  await a.sealReport(c,input)
  const first = a.reprint(c,ref)
  const secondPage = a.reprint(c,ref,2)
  assert.deepEqual(first.bytes.toString().split('\f')[1],secondPage.bytes.toString())
  assert.equal(secondPage.sha256,digest(secondPage.bytes))
  assert.doesNotMatch(secondPage.bytes.toString(),/ACCOUNT-B|Other account|Opening amount/)
  assert.throws(() => a.reprint(c,ref,3), { status:404 })
  input.layout.font = 'Replacement'
  input.layout.heading = 'New heading'
  input.generation++
  await a.sealReport(c,input)
  assert.deepEqual(a.reprint(c,ref),first)
  assert.notEqual(a.reprint(c,{ ...ref,generation:2 }).sha256,first.sha256)
  const db = new DatabaseSync(file)
  try { db.exec("UPDATE report_generations SET source='{}' WHERE generation=1") }
  finally { db.close() }
  assert.throws(() => a.reprint(c,ref),{ status:422 })
})

test('P2.3 · held statements survive expiry and protected restore without exposing expired neighbours', async t => {
  const { a,store } = setup(t)
  await a.sealReport(c,batch())
  const before = a.reprint(c,ref)
  a.holdStatement(c,ref,true)
  a.expireReport(c,ref)
  const key = randomBytes(32)
  const file = path()
  await restore(await protect(store,key),key,file)
  const { a:recovered } = setup(t,file)
  assert.deepEqual(recovered.reprint(c,ref),before)
  const neighbour = { ...ref,account:'ACCOUNT-B' }
  assert.throws(() => recovered.reprint(c,neighbour),{ status:404 })
  assert.throws(() => recovered.holdStatement(c,neighbour,true),{ status:404 })
  recovered.holdStatement(c,ref,false)
  assert.throws(() => recovered.reprint(c,ref),{ status:404 })
})

test('P2.3 · isolated mode, tenant, customer and account checks protect both workloads', async t => {
  const { store,a,user } = setup(t)
  const normal = sqlite(':memory:')
  try { assert.equal(repository(normal,'bank',[c]).workflows,undefined) } finally { normal.close() }
  await publish(a)
  await a.sealReport(c,batch())
  const other = repository(store,'other',[c]).workflows
  await assert.rejects(other.agreement(c,id),{ status:404 })
  assert.throws(() => other.reprint(c,ref),{ status:404 })
  assert.throws(() => a.reprint('CUST1002',ref),{ status:404 })
  const limited = user({ authorise:({ context,action })=>action==='reprint' && context.account==='ACCOUNT-A' })
  assert.equal(limited.reprint(c,ref,2).statement,'S-018')
  assert.throws(() => limited.reprint(c,{ ...ref,account:'ACCOUNT-B' }),{ status:404 })
  assert.throws(() => limited.expireReport(c,ref),{ status:404 })
  assert.throws(() => limited.holdStatement(c,ref,true),{ status:404 })
})
