import test from 'node:test'
import assert from 'node:assert/strict'
import { randomBytes, randomUUID } from 'node:crypto'
import { existsSync, unlinkSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { sqlite } from '../apps/api/sqlite.js'
import { protect, restore } from '../apps/api/recovery.js'
import { digest, repository } from '../apps/api/documents.js'

const customer = 'CUST1001'
const pk = 'a#' + customer
const id = randomUUID()
const bytes = Buffer.from('Synthetic recovery sample')
const input = { id, base: 0, filename:'sample.txt', category:'Legal', title:'Synthetic',
  size:bytes.length, sha256:digest(bytes) }
const day = 86400000
const repo = store => repository(store, 'a', [customer])
const pathFor = () => join(tmpdir(), randomUUID() + '.sqlite')

test('age, hold changes and explicit review gate abandoned transfers and prevent delayed reuse', async t => {
  let now = Date.now()
  const store = sqlite(':memory:', { clock: () => now })
  t.after(() => store.close())
  const { review, preserve, discard } = store.maintenance
  const key = randomUUID()
  const run = (...args) => repo(store).upload(customer, id, key, ...args)
  await run('start', input)
  preserve(pk, id, { retention:'extended', held:false }, 'records')
  now += 2 * day
  assert.equal(review(pk)[0].status, 'retained')
  assert.deepEqual(review('b#' + customer), [])
  now += 30 * day
  const candidate = review(pk)[0]
  assert.equal(candidate.status, 'eligible')
  preserve(pk, id, { retention:'extended', held:true }, 'records')
  assert.equal(review(pk)[0].status, 'held')
  assert.throws(() => discard(candidate, 'reviewer'), { status:409 })
  preserve(pk, id, { retention:'extended', held:false }, 'records')
  await run('append', bytes, 0)
  assert.throws(() => discard(candidate, 'reviewer'), { status:409 })
  now += 31 * day
  assert.throws(() => discard(review(pk)[0], ''), /Operator required/)
  assert.equal(review(pk).length, 1)
  discard(review(pk)[0], 'reviewer')
  assert.deepEqual(review(pk), [])
  assert.equal(store.entries(pk, 'audit').filter(e => e.action === 'intake-discarded').length, 1)
  await assert.rejects(run('start', input), { status:409 })
  await assert.rejects(run('status'), { status:404 })
})

test('an abandoned stage can be removed but a competing receipt is retained for investigation', async t => {
  let now = Date.now()
  const store = sqlite(':memory:', { clock: () => now })
  t.after(() => store.close())
  const { review, discard } = store.maintenance
  const commit = store.commit
  store.commit = () => { throw Error('interrupted') }
  for (const doc of [input, { ...input, id:randomUUID() }])
    await assert.rejects(repo(store).save(customer, doc, bytes), /interrupted/)
  store.commit = commit
  const saved = await repo(store).save(customer, input, bytes)
  now += 2 * day
  const ambiguous = review(pk).find(r => r.id === id)
  assert.equal(ambiguous.status, 'investigate')
  assert.throws(() => discard({ ...ambiguous, status:'eligible' }, 'operator'), { status:409 })
  discard(review(pk).find(r => r.id !== id), 'operator')
  assert.deepEqual(review(pk), [ambiguous])
  assert.deepEqual((await repo(store).read(customer, saved.id, 1)).bytes, bytes)
})

test('outbox replays a failed batch after restart, then advances each consumer independently', async t => {
  const path = pathFor()
  let store = sqlite(path)
  t.after(() => { store.close(); unlinkSync(path) })
  await repo(store).save(customer, input, bytes)
  await repo(store).save(customer, { ...input, base:1 }, Buffer.from('v2'))
  const attempts = []
  const applied = new Set()
  const consume = event => { attempts.push(event.version); applied.add(event.eventId) }
  await assert.rejects(store.maintenance.deliver(pk, 'index', e => {
    consume(e)
    if (e.version === 2) throw Error('consumer unavailable')
  }), /consumer unavailable/)
  store.close()
  store = sqlite(path)
  const { deliver } = store.maintenance
  assert.equal(await deliver(pk, 'index', consume, 1), 1)
  assert.equal(await deliver(pk, 'index', consume), 1)
  assert.equal(await deliver(pk, 'index', consume), 0)
  assert.deepEqual(attempts, [1, 2, 1, 2])
  assert.equal(applied.size, 2)
  assert.equal(await deliver('b#' + customer, 'index', consume), 0)
  assert.equal(await deliver(pk, 'second', consume), 2)
  store.close()
  store = sqlite(path)
  assert.equal(await store.maintenance.deliver(pk, 'index', consume), 0)
})

test('writer takeover between stage and commit leaves a private orphan and fences the old handle', async t => {
  const path = pathFor()
  const first = sqlite(path)
  const second = sqlite(path)
  t.after(() => { first.close(); second.close(); unlinkSync(path) })
  const stage = first.stage
  first.stage = (...args) => { const receipt = stage(...args); second.promote(); return receipt }
  await assert.rejects(repo(first).save(customer, input, bytes), /superseded/)
  assert.equal(second.entries(pk, 'pending').length, 1)
  assert.deepEqual(second.list(pk), [])
  assert.throws(() => first.promote(), /superseded/)
  await assert.rejects(repo(first).save(customer, input, bytes), /superseded/)
  await repo(second).save(customer, input, bytes)
  assert.equal(second.entries(pk, 'outbox').length, 1)
  await assert.rejects(repo(first).read(customer, id, 1), /superseded/)
})

test('protected recovery rejects tampering, truncated tags, wrong keys and existing destinations', async t => {
  const destination = pathFor()
  const key = randomBytes(32)
  const source = sqlite(':memory:')
  const receipt = await repo(source).save(customer, input, bytes)
  await repo(source).upload(customer, randomUUID(), randomUUID(), 'start', input)
  const pending = source.maintenance.review(pk)[0]
  source.maintenance.preserve(pk, pending.id, { retention:'standard', held:true }, 'records')
  const audit = source.entries(pk, 'audit')
  const copy = await protect(source, key)
  source.close()
  const changed = Buffer.from(copy.ciphertext)
  changed[0] ^= 1
  await assert.rejects(restore({ ...copy, ciphertext:changed }, key, destination))
  await assert.rejects(restore({ ...copy, tag:copy.tag.subarray(0, 8) }, key, destination))
  await assert.rejects(restore(copy, randomBytes(32), destination))
  assert.equal(existsSync(destination), false)
  await restore(copy, key, destination)
  await assert.rejects(restore(copy, key, destination), { code:'EEXIST' })
  const recovered = sqlite(destination)
  t.after(() => { recovered.close(); unlinkSync(destination) })
  assert.deepEqual(recovered.entries(pk, 'audit'), audit)
  assert.equal(recovered.maintenance.review(pk)[0].status, 'held')
  const saved = await repo(recovered).read(customer, id, 1)
  assert.deepEqual(saved.record, receipt)
  assert.deepEqual(saved.bytes, bytes)
})
