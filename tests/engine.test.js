import test from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { unlinkSync } from 'node:fs'
import { randomUUID } from 'node:crypto'
import { DatabaseSync } from 'node:sqlite'
import { sqlite } from '../apps/api/sqlite.js'
import { repository, digest, maxBytes, publicRecord } from '../apps/api/documents.js'
import { server } from '../apps/api/server.js'

const customer = 'CUST1001'
const scope = 'a#' + customer
const input = { id: randomUUID(), title: 'Synthetic agreement', category: 'Legal', filename: 'test.txt', base: 0 }
const body = Buffer.from('Synthetic test record')

function setup(t, options, path = ':memory:') {
  const store = sqlite(path)
  t.after(() => {
    store.close()
    if (path !== ':memory:') unlinkSync(path)
  })
  return { store, repo: repository(store, 'a', [customer], options) }
}

function database() {
  return join(tmpdir(), 'contentdesk-' + randomUUID() + '.sqlite')
}

test('a lost acknowledgement replays the durable receipt after restart without another event', async t => {
  const path = database()
  const original = sqlite(path)
  const repo = repository(original, 'a', [customer], { actor: 'synthetic-writer' })
  const commit = original.commit
  let saved
  original.commit = (...args) => {
    saved = commit(...args)
    throw Error('connection lost')
  }
  try {
    await assert.rejects(repo.save(customer, input, body), /connection lost/)
  } finally {
    original.close()
  }
  const { store, repo: reopened } = setup(t, {}, path)
  const replay = await reopened.save(customer, input, body)
  assert.ok(saved.receiptId)
  assert.equal(replay.receiptId, saved.receiptId)
  const events = store.entries(scope, 'audit')
  assert.equal(events.length, 1)
  assert.equal(events[0].actor, 'synthetic-writer')
  assert.equal(events[0].sha256, digest(body))
  assert.equal(events[0].receiptId, replay.receiptId)
  assert.deepEqual(store.entries(scope, 'outbox'), events)
  assert.deepEqual(store.entries(scope, 'pending'), [])
  await assert.rejects(reopened.save(customer, input, Buffer.from('conflict')), { status: 409 })
})

test('an outbox failure rolls back revision and audit together, leaving private intake for review', async t => {
  const path = database()
  const diagnostic = new DatabaseSync(path)
  t.after(() => diagnostic.close())
  const { repo, store } = setup(t, {}, path)
  diagnostic.exec("CREATE TRIGGER fail BEFORE INSERT ON journal WHEN NEW.kind='outbox' BEGIN SELECT RAISE(ABORT,'injected failure'); END")
  await assert.rejects(repo.save(customer, input, body), /injected failure/)
  assert.deepEqual(await repo.list(customer), [])
  await assert.rejects(repo.read(customer, input.id, 1), { status: 404 })
  assert.deepEqual(store.entries(scope, 'audit'), [])
  assert.deepEqual(store.entries(scope, 'outbox'), [])
  const pending = store.entries(scope, 'pending')
  assert.equal(pending.length, 1)
  assert.equal(pending[0].sha256, digest(body))
  diagnostic.exec('DROP TRIGGER fail')
  const retry = await repo.save(customer, input, body)
  assert.notEqual(pending[0].receiptId, retry.receiptId)
  assert.equal((await repo.list(customer)).length, 1)
  assert.deepEqual(store.entries(scope, 'pending'), pending)
})

test('stage mutation, inspection rejection and scanner outage never publish content', async t => {
  const { store, repo } = setup(t)
  await assert.rejects(repo.save(customer, input, Buffer.from('CONTENTDESK-SYNTHETIC-QUARANTINE')), { status: 422 })
  assert.equal(store.entries(scope, 'audit')[0].action, 'quarantine-rejected')
  const blocked = repository(store, 'a', [customer], { inspect: async () => { throw Error('unavailable') } })
  await assert.rejects(blocked.save(customer, input, body), /unavailable/)
  assert.deepEqual(store.entries(scope, 'pending'), [])
  const stage = store.stage
  store.stage = r => stage(r, Buffer.alloc(body.length))
  await assert.rejects(repo.save(customer, input, body), /could not be verified/)
  assert.deepEqual(await repo.list(customer), [])
  assert.deepEqual(store.entries(scope, 'outbox'), [])
})

test('revoking grants during staging or while verifying a 10 MiB record stops publication or release', async t => {
  let permitted = true
  const { store, repo } = setup(t, { authorise: () => permitted })
  const original = await repo.save(customer, input, Buffer.alloc(maxBytes, 17))
  const content = store.content
  store.content = r => { permitted = false; return content(r) }
  await assert.rejects(repo.read(customer, original.id, 1), { status: 404 })
  await assert.rejects(repo.history(customer, input.id), { status: 404 })
  assert.deepEqual(store.entries(scope, 'audit').map(e => e.action), ['committed'])
  permitted = true
  const stage = store.stage
  store.stage = (...args) => { permitted = false; return stage(...args) }
  await assert.rejects(repo.save(customer, { ...input, base: 1 }, body), { status: 404 })
  assert.equal(store.entries(scope, 'pending').length, 1)
  permitted = true
  assert.equal((await repo.list(customer)).length, 1)
})

test('the release decision is mandatory and a changed grant after the audit still blocks delivery', async t => {
  const grants = [customer]
  const { store } = setup(t)
  const repo = repository(store, 'a', grants)
  const record = await repo.save(customer, input, body)
  const audit = store.audit
  store.audit = () => { throw Error('audit unavailable') }
  await assert.rejects(repo.read(customer, record.id, 1), /audit unavailable/)
  store.audit = (...args) => { audit(...args); grants.length = 0 }
  await assert.rejects(repo.read(customer, record.id, 1), { status: 404 })
})

test('legacy rows retain their original identity and bytes without inventing a receipt', async t => {
  const path = database()
  const db = new DatabaseSync(path)
  db.exec('CREATE TABLE revisions (pk TEXT, sk TEXT, metadata TEXT, content BLOB, PRIMARY KEY(pk,sk))')
  const old = { ...input, pk: scope, sk: input.id + '#0000000001', version: 1, size: body.length, sha256: digest(body) }
  db.prepare('INSERT INTO revisions VALUES (?,?,?,?)').run(old.pk, old.sk, JSON.stringify(old), body)
  db.close()
  const { repo } = setup(t, {}, path)
  assert.deepEqual((await repo.read(customer, input.id, 1)).bytes, body)
  assert.equal((await repo.save(customer, input, body)).receiptId, undefined)
  assert.ok((await repo.save(customer, { ...input, base: 1 }, Buffer.from('v2'))).receiptId)
})

test('HTTP history is bounded, descending and stable across new writes, with no private fields', async t => {
  const { store, repo } = setup(t)
  const app = server(repo, 'Local')
  app.listen(0, '127.0.0.1')
  await once(app, 'listening')
  t.after(() => app.close())
  const url = 'http://127.0.0.1:' + app.address().port + '/api/' + customer + '/documents/' + input.id
  const session = await (await fetch(new URL('/api/session', url))).json()
  assert.deepEqual(session.customers.map(c => c.id), [customer])
  for (let base = 0; base < 4; base++) {
    const meta = { ...input, base, tenant: 'b', actor: 'other', receiptId: 'forged', objectKey: 'forged' }
    const result = await fetch(url, { method: 'PUT', headers: { 'X-Document': encodeURIComponent(JSON.stringify(meta)) }, body: 'v' + base })
    const record = await result.json()
    assert.equal(result.status, 200)
    assert.ok(record.receiptId && record.receiptId !== 'forged')
    assert.deepEqual(record, publicRecord(record))
    assert.equal('objectKey' in record, false)
  }
  assert.ok(store.entries(scope, 'audit').every(e => e.actor === 'local-operator'))
  const first = await (await fetch(url + '?limit=2')).json()
  assert.deepEqual(first.records.map(r => r.version), [4, 3])
  assert.equal(first.before, 3)
  await repo.save(customer, { ...input, base: 4 }, body)
  const last = await (await fetch(url + '?before=3&limit=2')).json()
  assert.deepEqual(last.records.map(r => r.version), [2, 1])
  assert.equal(last.before, null)
  for (const query of ['?limit=0', '?limit=101', '?limit=1&limit=2', '?before=NaN'])
    assert.equal((await fetch(url + query)).status, 400)
  assert.deepEqual((await repository(store, 'b', [customer]).history(customer, input.id)).records, [])
  assert.equal((await fetch(url.replace(customer, 'CUST1002'))).status, 404)
})

test('wrong catalogue scope blocks metadata, history and exact retrieval', async t => {
  const { repo, store } = setup(t)
  const record = await repo.save(customer, input, body)
  const misplaced = { ...record, pk: 'b#' + customer }
  store.list = () => [misplaced]
  store.history = () => [misplaced]
  store.get = () => misplaced
  await assert.rejects(repo.list(customer), { status: 422 })
  await assert.rejects(repo.history(customer, input.id), { status: 422 })
  await assert.rejects(repo.read(customer, input.id, 1), { status: 422 })
})

test('read restrictions apply to lists, write retries and new versions of an unreadable base', async t => {
  const { repo, store } = setup(t)
  await repo.save(customer, input, body)
  const limited = repository(store, 'a', [customer], { authorise: ({ action }) => action !== 'read' })
  assert.deepEqual(await limited.list(customer), [])
  await assert.rejects(limited.save(customer, input, body), { status: 404 })
  await assert.rejects(limited.save(customer, { ...input, base: 1 }, body), { status: 404 })
  await assert.rejects(limited.history(customer, input.id), { status: 404 })
})
