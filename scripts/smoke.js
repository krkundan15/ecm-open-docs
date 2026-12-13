import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { awsStore } from '../apps/api/aws.js'
import { repository } from '../apps/api/documents.js'

const store = awsStore()
try {
  const allowed = ['TEST1001']
  const a = repository(store, 'smoke-a', allowed)
  const b = repository(store, 'smoke-b', allowed)
  const input = { id: randomUUID(), base: 0, title: 'Synthetic check', category: 'Legal', filename: 'sample.txt' }
  const v1 = Buffer.from('Synthetic sample v1')
  const v2 = Buffer.from('Synthetic sample v2')
  const save = (base, bytes) => a.save(allowed[0], { ...input, base }, bytes)
  const first = await save(0, v1)
  const next = await save(1, v2)
  assert.ok(first.objectVersion && next.objectVersion)
  assert.equal((await save(1, v2)).objectVersion, next.objectVersion)
  await assert.rejects(save(1, Buffer.from('stale')), { status: 409 })
  assert.deepEqual((await a.read(allowed[0], input.id, 1)).bytes, v1)
  assert.deepEqual((await a.read(allowed[0], input.id, 2)).bytes, v2)
  assert.equal((await a.list(allowed[0])).filter(r => r.id === input.id).length, 2)
  await assert.rejects(b.read(allowed[0], input.id, 1), { status: 404 })
  assert.equal((await b.list(allowed[0])).length, 0)
  console.log('PASS: two verified S3 versions, conditional catalogue, retry, stale write, tenant isolation')
} finally {
  store.close()
}
