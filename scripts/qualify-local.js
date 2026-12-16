// Reproducible custody drill. Never opens the development database or contacts AWS.
import assert from 'node:assert/strict'
import { randomUUID, randomBytes } from 'node:crypto'
import { existsSync, unlinkSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { repository, digest } from '../apps/api/documents.js'
import { sqlite } from '../apps/api/sqlite.js'
import { protect, restore } from '../apps/api/recovery.js'

const path = join(tmpdir(), 'contentdesk-restore-' + randomUUID() + '.sqlite')
const customer = 'CUST1001'
const tenants = ['synthetic-a', 'synthetic-b']
const perTenant = 5000
const manifest = new Map()
const auditCheckpoints = new Map()
const scopes = tenant => tenant + '#' + customer
const makeRepo = (db, tenant) => repository(db, tenant, [customer], { actor: 'test-operator' })
const workload = id => Number(id.at(-1)) % 2
  ? { title: 'Synthetic issued statement', category: 'Financial' }
  : { title: 'Synthetic working agreement', category: 'Legal' }
const payload = (tenant, id, version) => Buffer.from([tenant, id, version, workload(id).title].join('/'))
const idFor = index => 'cd000000-0000-4000-8000-' + String(index).padStart(12, '0')
let replays = 0
let conflicts = 0
let denied = 0
const verified = { documents: 0, workingDocuments: 0, issuedStatements: 0, restoredRevisions: 0,
  receipts: 0, authorisedReads: 0, auditCheckpoints: 0, delivered: 0, pendingUploads: 0,
  unmatchedReceipts: 0, byteMismatches: 0, wrongVersions: 0, duplicateReceipts: 0, crossTenantDisclosures: 0 }

async function populate(store) {
  for (const [number, tenant] of tenants.entries()) {
    const repo = makeRepo(store, tenant)
    // Half of the IDs collide by design. Both tenants also have private IDs.
    for (let i = 0; i < perTenant; i++) {
      const id = idFor(i + (number && i >= perTenant / 2 ? perTenant : 0))
      for (let base = 0; base < (i % 2 ? 1 : 2); base++) {
        const input = { id, base, filename: 'sample.txt', ...workload(id) }
        const bytes = payload(tenant, id, base + 1)
        const saved = await repo.save(customer, input, bytes)
        assert.ok(saved.receiptId && !manifest.has(saved.receiptId))
        manifest.set(saved.receiptId, { tenant, id, version: base + 1, sha256: digest(bytes) })
        if (i % 100 === 0 && !base) {
          assert.equal((await repo.save(customer, input, bytes)).receiptId, saved.receiptId)
          replays++
          await assert.rejects(repo.save(customer, input, Buffer.from('Competing edit')), { status: 409 })
          conflicts++
        }
        const check = await repo.read(customer, id, base + 1)
        assert.deepEqual(check.bytes, bytes)
        assert.equal(check.record.receiptId, saved.receiptId)
      }
    }
  }
}

async function reconcile(store) {
  const seen = new Set()
  for (const [number, tenant] of tenants.entries()) {
    const pk = scopes(tenant)
    const repo = makeRepo(store, tenant)
    const records = await repo.list(customer)
    verified.documents += new Set(records.map(r => r.id)).size
    verified.workingDocuments += records.filter(r => r.category === 'Legal' && r.version === 2).length
    verified.issuedStatements += records.filter(r => r.category === 'Financial' && r.version === 1).length
    assert.equal(new Set(records.map(r => r.id)).size, perTenant)
    assert.equal(records.filter(r => r.category === 'Financial' && r.version === 1).length, perTenant / 2)
    assert.equal(records.filter(r => r.category === 'Legal' && r.version === 2).length, perTenant / 2)
    const events = store.entries(pk, 'audit')
    assert.equal(digest(JSON.stringify(events)), auditCheckpoints.get(pk))
    verified.auditCheckpoints++
    const commits = events.filter(e => e.action === 'committed')
    const authorised = events.filter(e => e.action === 'release-authorised')
    const outbox = store.entries(pk, 'outbox')
    verified.pendingUploads += store.maintenance.review(pk).length
    assert.equal(verified.pendingUploads, 0)
    assert.deepEqual(outbox, commits)
    assert.equal(commits.length, records.length)
    assert.equal(authorised.length, records.length)
    const byReceipt = new Map(commits.map(e => [e.receiptId, e]))
    const released = new Set(authorised.map(e => e.receiptId))
    verified.authorisedReads += released.size
    verified.receipts += byReceipt.size
    for (const record of records) {
      const { receiptId, id, version, sha256 } = record
      if (seen.has(receiptId)) verified.duplicateReceipts++
      if (!byReceipt.has(receiptId) || !released.has(receiptId) || !manifest.has(receiptId))
        verified.unmatchedReceipts++
      if (manifest.get(receiptId)?.version !== version) verified.wrongVersions++
      assert.ok(!seen.has(receiptId) && released.has(receiptId))
      seen.add(receiptId)
      assert.deepEqual(manifest.get(receiptId), { tenant, id, version, sha256 })
      assert.deepEqual({ title:record.title, category:record.category }, workload(id))
      const event = byReceipt.get(receiptId)
      assert.equal(event.id, id)
      assert.equal(event.version, version)
      assert.equal(event.sha256, sha256)
      const bytes = store.content(record)
      if (record.size !== bytes.length || digest(bytes) !== sha256 || !bytes.equals(payload(tenant, id, version)))
        verified.byteMismatches++
      assert.equal(verified.byteMismatches, 0)
      verified.restoredRevisions++
    }
    const delivered = new Set()
    while (await store.maintenance.deliver(pk, 'recovery-drill', event => {
      assert.ok(!delivered.has(event.eventId))
      delivered.add(event.eventId)
    }, 1000)) {}
    assert.deepEqual(delivered, new Set(commits.map(e => e.eventId)))
    verified.delivered += delivered.size
    // Verify the restored repository read path as well as the full storage inventory.
    for (const v of [1, 2]) {
      const { bytes } = await repo.read(customer, idFor(0), v)
      assert.deepEqual(bytes, payload(tenant, idFor(0), v))
    }
    for (let i = perTenant / 2; i < perTenant; i++) {
      await assert.rejects(repo.read(customer, idFor(i + (number ? 0 : perTenant)), 1)
        .then(() => { verified.crossTenantDisclosures++ }), { status: 404 })
      denied++
    }
  }
  assert.equal(seen.size, manifest.size)
  assert.equal(seen.size, 15000)
}

try {
  const primary = sqlite(':memory:')
  const key = randomBytes(32)
  let copy
  try {
    await populate(primary)
    for (const tenant of tenants) {
      const pk = scopes(tenant)
      auditCheckpoints.set(pk, digest(JSON.stringify(primary.entries(pk, 'audit'))))
    }
    copy = await protect(primary, key)
  } finally { primary.close() }
  const start = performance.now()
  await restore(copy, key, path)
  key.fill(0)
  const recovered = sqlite(path)
  try {
    recovered.promote()
    await reconcile(recovered)
  } finally { recovered.close() }
  console.log(JSON.stringify({
    result: 'PASS', environment: 'local SQLite, synthetic only', tenants: tenants.length,
    ...verified, replays, conflicts, crossTenantDenials: denied,
    restoreAndReconcileMs: Math.round(performance.now() - start)
  }, null, 2))
} finally {
  if (existsSync(path)) unlinkSync(path)
}
