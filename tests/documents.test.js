import test from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { once } from 'node:events'
import { unlinkSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { sqlite } from '../apps/api/sqlite.js'
import { server } from '../apps/api/server.js'
import { repository, customers, digest, maxBytes } from '../apps/api/documents.js'
import { prepareSamples, thumbnails } from '../apps/api/samples.js'

const customer = 'CUST1001'
const allowed = customers.map(c => c.id)
const data = { id: randomUUID(), title:'Test file', category:'Legal', base:0, filename:'file.txt' }
const one = Buffer.from([0,1,2,255])
const two = Buffer.from('Updated file')

function setup(t) {
  const store = sqlite(':memory:')
  t.after(() => store.close())
  return { store, repo:repository(store, 'bank-a', allowed) }
}

test('versions survive restart and preserve exact bytes', async t => {
  const path = join(tmpdir(), 'contentdesk-' + randomUUID() + '.sqlite')
  const store = sqlite(path)
  const repo = repository(store, 'bank-a', allowed)
  await repo.save(customer, data, one)
  await repo.save(customer, {...data, base:1}, two)
  store.close()
  const reopened = sqlite(path)
  t.after(() => { reopened.close(); unlinkSync(path) })
  const reader = repository(reopened, 'bank-a', allowed)
  assert.deepEqual((await reader.read(customer,data.id,1)).bytes, one)
  assert.deepEqual((await reader.read(customer,data.id,2)).bytes, two)
})

test('replaying a request and submitting identical bytes create no extra version', async t => {
  const {repo} = setup(t)
  const r = await repo.save(customer,data,one)
  assert.deepEqual(await repo.save(customer,data,one),r)
  assert.deepEqual(await repo.save(customer,{...data,base:1},one),r)
  assert.equal((await repo.list(customer)).length,1)
})
test('two writers with a single base have one winner', async t => {
  const {repo} = setup(t)
  await repo.save(customer,data,one)
  const results = await Promise.allSettled([two,Buffer.from('other')].map(b=>repo.save(customer,{...data,base:1},b)))
  assert.equal(results.filter(r=>r.status==='fulfilled').length,1)
  assert.equal(results.find(r=>r.status==='rejected').reason.status,409)
  assert.equal((await repo.list(customer)).length,2)
})
test('wrong customer, missing grants and another tenant cannot read', async t => {
  const {repo,store} = setup(t)
  await repo.save(customer,data,one)
  await assert.rejects(repo.read('CUST1002',data.id,1), {status:404})
  for (const other of [repository(store,'bank-b',allowed),repository(store,'bank-a',[])])
    await assert.rejects(other.read(customer,data.id,1), {status:404})
})
test('same length corruption blocks the download', async t => {
  const {repo,store} = setup(t)
  await repo.save(customer,data,one)
  store.content = () => Buffer.alloc(one.length)
  await assert.rejects(repo.read(customer,data.id,1), {status:422})
})
test('bad metadata, empty and oversized uploads are rejected', async t => {
  const {repo} = setup(t)
  for (const change of [{base:-1},{filename:'../bad'},{category:'unknown'},{title:' '},{id:'invalid'}])
    await assert.rejects(repo.save(customer,{...data,...change},one),{status:400})
  for (const bytes of [Buffer.alloc(0),Buffer.alloc(maxBytes+1)])
    await assert.rejects(repo.save(customer,data,bytes),{status:400})
  await assert.rejects(repo.save(customer,{...data,base:12},one),{status:404})
})
test('seeding is repeatable and includes historical PDFs', async t => {
  const {repo} = setup(t)
  await prepareSamples(repo)
  await prepareSamples(repo)
  const entries = await repo.list(customer)
  assert.equal(entries.length,10)
  const v = await repo.read(customer,entries[0].id,1)
  assert.match(v.bytes.toString(), /^%PDF/)
  assert.match(v.bytes.toString(), /ContentDesk banking demonstration/)
  assert.match(thumbnails.get(digest(v.bytes)), /ContentDesk banking demonstration/)
  const originalHash = '63c9dc4305ecad763bd4dc50e734b8e85d7929b2aa657ea5204e5cb8ad74349d'
  assert.match(thumbnails.get(originalHash), /CaseDesk banking demonstration/)
})
test('HTTP upload, revision, filtered catalogue and verified prior download', async t => {
  const {repo} = setup(t)
  const app = server(repo,'Local')
  app.listen(0,'127.0.0.1')
  await once(app,'listening')
  t.after(()=>app.close())
  const origin = 'http://127.0.0.1:'+app.address().port
  const path = origin+'/api/'+customer+'/documents'
  const doc = path+'/'+data.id
  for (const [base,body] of [one,two].entries()) {
    const result = await fetch(doc,{method:'PUT',body,headers:{Origin:origin,'X-Document':encodeURIComponent(JSON.stringify({...data,base}))}})
    assert.equal(result.status,200)
    assert.equal((await result.json()).version,base+1)
  }
  const rows = await (await fetch(path)).json()
  assert.equal(rows.length,2)
  assert.equal('pk' in rows[0],false)
  const res = await fetch(doc+'/1')
  assert.equal(res.headers.get('x-sha256'),digest(one))
  assert.deepEqual(Buffer.from(await res.arrayBuffer()),one)
  assert.equal((await fetch(path,{headers:{Origin:'https://example.org'}})).status,403)
  assert.equal((await fetch(origin+'/package.json')).status,404)
})
