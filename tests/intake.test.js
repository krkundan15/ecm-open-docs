import test from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { once } from 'node:events'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { unlinkSync } from 'node:fs'
import { repository, digest, chunkBytes, maxBytes } from '../apps/api/documents.js'
import { operators } from '../apps/api/operators.js'
import { sqlite } from '../apps/api/sqlite.js'
import { server } from '../apps/api/server.js'

const customer = 'CUST1001'
const pk = 'a#' + customer
const id = randomUUID()
const op = randomUUID()
const bytes = Buffer.from('Synthetic bytes')
const input = { id, base: 0, filename: 'sample.txt', title: 'Sample', category: 'Legal',
  size: bytes.length, sha256: digest(bytes) }
const grants = { [customer]: ['read', 'write', 'list', 'history'] }

function setup(t) {
  const store = sqlite(':memory:')
  t.after(() => store.close())
  const repo = repository(store, 'a', [customer])
  return { store, repo, run: (...args) => repo.upload(customer, id, op, ...args) }
}

test('interrupted upload resumes after restart and lost commit acknowledgement replays the receipt', async t => {
  const path = join(tmpdir(), randomUUID() + '.sqlite')
  let store = sqlite(path)
  t.after(() => { store.close(); unlinkSync(path) })
  const run = (...args) => repository(store, 'a', [customer]).upload(customer, id, op, ...args)
  await run('start', input)
  await run('append', bytes.subarray(0, 5), 0)
  store.close()
  store = sqlite(path)
  assert.equal((await run('start', input)).offset, 5)
  assert.equal((await run('append', bytes.subarray(0, 5), 0)).offset, 5)
  assert.deepEqual(store.list(pk), [])
  await run('append', bytes.subarray(5), 5)
  const commit = store.commit
  store.commit = (...args) => { commit(...args); throw Error('lost acknowledgement') }
  await assert.rejects(run('finish'), /lost acknowledgement/)
  store.close()
  store = sqlite(path)
  assert.equal((await run('status')).version, 1)
  const saved = await run('finish')
  assert.equal(saved.receiptId, store.entries(pk, 'outbox')[0].receiptId)
  assert.deepEqual(store.content(saved), bytes)
  assert.equal(store.entries(pk, 'outbox').length, 1)
  assert.deepEqual(store.maintenance.review(pk), [])
})

test('operation binds immutable intent, actor, document and scope and rejects gaps or changed bytes', async t => {
  const { store, repo, run } = setup(t)
  for (const bad of [{ size: maxBytes+1 }, { sha256: 'invalid' }, { filename: '../file' }])
    await assert.rejects(run('start', { ...input, ...bad }), { status: 400 })
  await run('start', input)
  await assert.rejects(run('start', { ...input, title: 'Changed' }), { status: 409 })
  await assert.rejects(run('append', bytes, 1), { status: 409 })
  await run('append', bytes.subarray(0, 6), 0)
  await assert.rejects(run('append', Buffer.from('x'), 0), { status: 409 })
  await assert.rejects(run('finish'), { status: 409 })
  for (const other of [repository(store, 'a', [customer], { actor:'other' }), repository(store, 'b', [customer])])
    await assert.rejects(other.upload(customer, id, op, 'status'), { status: 404 })
  await assert.rejects(repo.upload(customer, randomUUID(), op, 'status'), { status: 404 })
  await run('append', Buffer.alloc(bytes.length - 6), 6)
  await assert.rejects(run('finish'), { status: 422 })
  assert.equal(store.maintenance.review(pk)[0].status, 'investigate')
  assert.deepEqual(store.list(pk), [])
})

test('simultaneous completion has one receipt and a substituted receipt cannot be replayed', async t => {
  const { store, run } = setup(t)
  await run('start', input)
  await run('append', bytes, 0)
  const [a, b] = await Promise.all([run('finish'), run('finish')])
  assert.equal(a.receiptId, b.receiptId)
  assert.equal(store.entries(pk, 'outbox').length, 1)
  const get = store.get
  store.get = (...args) => ({ ...get(...args), receiptId: randomUUID() })
  await assert.rejects(run('finish'), { status: 422 })
})

test('revocation during a 10 MiB transfer prevents additional chunks and publication', async t => {
  const { store } = setup(t)
  const auth = operators(store)
  auth.configure('a', 'operator', grants)
  const token = auth.issue('a', 'operator')
  const repo = auth.authenticate('Bearer ' + token)
  const run = (...args) => repo.upload(customer, id, op, ...args)
  await run('start', { ...input, size: maxBytes, sha256: digest(Buffer.alloc(maxBytes)) })
  await run('append', Buffer.alloc(chunkBytes), 0)
  auth.revoke(token)
  await assert.rejects(run('append', Buffer.alloc(chunkBytes), chunkBytes), { status:404 })
  await assert.rejects(run('finish'), { status:404 })
  assert.deepEqual(store.list(pk), [])
  assert.equal(store.maintenance.review(pk)[0].status, 'retained')
})

test('a no-change operation continues to resolve its exact original after newer edits', async t => {
  const { repo, run } = setup(t)
  const v1 = await repo.save(customer, input, bytes)
  await run('start', { ...input, base: 1 })
  await run('append', bytes, 0)
  assert.deepEqual(await run('finish'), v1)
  await repo.save(customer, { ...input, base: 1 }, Buffer.from('newer'))
  assert.deepEqual(await run('finish'), v1)
})

test('inspection rejects incomplete PDFs and a synthetic quarantine marker split across chunks', async t => {
  const { repo, run, store } = setup(t)
  await assert.rejects(repo.save(customer, { ...input, filename: 'sample.PDF' }, Buffer.from('%PDF-1.7')), { status: 422 })
  const blocked = Buffer.from('CONTENTDESK-SYNTHETIC-QUARANTINE')
  await run('start', { ...input, sha256: digest(blocked), size: blocked.length })
  await run('append', blocked.subarray(0, 10), 0)
  await run('append', blocked.subarray(10), 10)
  await assert.rejects(run('finish'), { status: 422 })
  assert.deepEqual(store.entries(pk, 'outbox'), [])
  assert.equal(store.entries(pk, 'audit').length, 2)
})

test('HTTP rechecks scoped sessions, expiry and grants between chunks and ignores forged identity', async t => {
  const { store } = setup(t)
  let now = 100
  const auth = operators(store, { clock: () => now })
  auth.configure('a', 'operator', grants)
  const session = auth.issue('a', 'operator', 100)
  const app = server(auth.authenticate, 'Local')
  app.listen(0, '127.0.0.1')
  await once(app, 'listening')
  t.after(() => app.close())
  const url = 'http://127.0.0.1:' + app.address().port + '/api/' + customer + '/documents/' + id + '/uploads/' + op
  const headers = { Authorization: 'Bearer ' + session, 'X-Document': encodeURIComponent(JSON.stringify(
    { ...input, actor:'other', tenant:'other', id:randomUUID() })) }
  const call = (suffix = '', method = 'GET', body) => fetch(url + suffix, { method, headers, body })
  assert.equal((await fetch(url)).status, 401)
  assert.equal((await call('', 'POST')).status, 200)
  assert.deepEqual(await (await call()).json(), { size: bytes.length, offset: 0, version: null })
  for (const suffix of ['', '?offset=-1', '?offset=0&offset=0'])
    assert.equal((await call(suffix, 'PUT', bytes)).status, 400)
  assert.equal((await call('?offset=0', 'PUT', Buffer.alloc(chunkBytes+1))).status, 413)
  assert.equal((await call('?offset=0', 'PUT', bytes)).status, 200)
  auth.configure('a', 'operator', { [customer]: ['read'] })
  assert.equal((await call('/commit', 'POST')).status, 404)
  auth.configure('a', 'operator', grants)
  const saved = await (await call('/commit', 'POST')).json()
  assert.equal(saved.id, id)
  assert.equal(saved.pk, undefined)
  assert.equal(store.entries(pk, 'audit')[0].actor, 'operator')
  assert.equal(store.entries(pk, 'audit')[0].policyVersion, 3)
  now += 100
  assert.equal((await call()).status, 401)
  const next = auth.issue('a', 'operator')
  auth.revoke(next)
  assert.throws(() => auth.authenticate('Bearer ' + next), { status: 401 })
})

test('a policy change and immediate reinstatement inside commit still fence the stale request', async t => {
  const { store } = setup(t)
  const auth = operators(store)
  auth.configure('a', 'operator', grants)
  const repo = auth.authenticate('Bearer ' + auth.issue('a', 'operator'))
  const commit = store.commit
  store.commit = (...args) => {
    auth.configure('a', 'operator', {})
    auth.configure('a', 'operator', grants)
    return commit(...args)
  }
  await assert.rejects(repo.save(customer, input, bytes), { status: 404 })
  assert.deepEqual(store.list(pk), [])
  assert.equal(store.entries(pk, 'pending').length, 1)
})
