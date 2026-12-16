import test from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { awsAdapter } from '../apps/api/aws.js'
import { repository, publicRecord } from '../apps/api/documents.js'

// Narrow deterministic command doubles. No SDK client, credential chain or remote connection.
function fixture() {
  const catalogue = new Map()
  const objects = new Map()
  const key = item => JSON.stringify([item.pk, item.sk])
  const s3 = {
    async send({ input }) {
      assert.equal(input.Bucket, 'synthetic-bucket')
      if (input.Body) {
        assert.equal(input.IfNoneMatch, '*')
        assert.ok(!objects.has(input.Key))
        const VersionId = randomUUID()
        objects.set(input.Key, { bytes: Buffer.from(input.Body), VersionId })
        return { VersionId, ChecksumSHA256: input.ChecksumSHA256 }
      }
      const obj = objects.get(input.Key)
      assert.equal(input.VersionId, obj.VersionId)
      return { VersionId: obj.VersionId, Body: { transformToByteArray: async () => obj.bytes } }
    }
  }
  const db = {
    async send(command) {
      const input = command.input
      switch (command.constructor.name) {
        case 'PutCommand':
          assert.ok(!catalogue.has(key(input.Item)))
          catalogue.set(key(input.Item), structuredClone(input.Item))
          return {}
        case 'GetCommand':
          assert.equal(input.ConsistentRead, true)
          return { Item: catalogue.get(key(input.Key)) }
        case 'TransactWriteCommand': {
          const [revision, audit, work, pending] = input.TransactItems
          assert.equal(revision.Put.Item.receiptId, input.ClientRequestToken)
          assert.equal(revision.Put.ConditionExpression, 'attribute_not_exists(pk)')
          assert.equal(catalogue.get(key(pending.Delete.Key)).data.objectKey, revision.Put.Item.objectKey)
          assert.equal(pending.Delete.ExpressionAttributeValues[':key'], revision.Put.Item.objectKey)
          if (catalogue.has(key(revision.Put.Item))) {
            throw Object.assign(Error('race'), { name: 'TransactionCanceledException',
              CancellationReasons: [{ Code: 'ConditionalCheckFailed' }] })
          }
          for (const { Put } of [revision, audit, work]) catalogue.set(key(Put.Item), structuredClone(Put.Item))
          catalogue.delete(key(pending.Delete.Key))
          return {}
        }
        case 'QueryCommand': {
          const values = input.ExpressionAttributeValues
          let items = [...catalogue.values()].filter(r => r.pk === values[':pk'])
          if (input.Limit) {
            assert.equal(input.ScanIndexForward, false)
            items = items.filter(r => r.sk >= values[':start'] && r.sk <= values[':end'])
              .sort((a,b) => b.sk.localeCompare(a.sk))
          }
          // Force a second page even for a two-item request.
          if (input.ExclusiveStartKey) items = items.slice(items.findIndex(r => key(r) === key(input.ExclusiveStartKey)) + 1)
          return { Items: items.slice(0, 1), LastEvaluatedKey: items.length > 1 ? items[0] : undefined }
        }
        default: throw Error('Unexpected command')
      }
    }
  }
  const store = awsAdapter({ s3, db, Bucket: 'synthetic-bucket', TableName: 'synthetic-table' })
  return { store, s3, db, repo: repository(store, 'bank', ['CUST1001']) }
}

const customer = 'CUST1001'
const pk = 'bank#' + customer
const input = { id: randomUUID(), title: 'Agreement', category: 'Legal', base: 0, filename: 'original.txt' }
const bytes = Buffer.from('Synthetic original')

test('offline AWS adapter declines unsupported chunk operations and rechecks before publication', async () => {
  const { store, repo } = fixture()
  assert.equal(repo.resumable, false)
  await assert.rejects(repo.upload(customer, input.id, randomUUID(), 'start', input), { status: 501 })
  let granted = true
  const restricted = repository(store, 'bank', [customer], { authorise: () => granted })
  const commit = store.commit
  store.commit = (...args) => { granted = false; return commit(...args) }
  await assert.rejects(restricted.save(customer, input, bytes), { status: 404 })
  assert.deepEqual(await repo.list(customer), [])
  assert.equal((await store.entries(pk, 'pending')).length, 1)
  assert.deepEqual(await store.entries(pk, 'outbox'), [])
})

test('offline AWS contract pins versions, isolates journals and pages history', async () => {
  const { repo, store } = fixture()
  const first = await repo.save(customer, input, bytes)
  assert.ok(first.objectVersion && first.receiptId)
  assert.ok(!first.objectKey.includes(input.filename))
  assert.equal('objectKey' in publicRecord(first), false)
  assert.equal('objectVersion' in publicRecord(first), false)
  assert.equal((await repo.save(customer, input, bytes)).receiptId, first.receiptId)
  for (const base of [1, 2]) await repo.save(customer, { ...input, base }, Buffer.from('Revision ' + base))
  assert.equal((await repo.list(customer)).length, 3)
  const page = await repo.history(customer, input.id, undefined, 2)
  assert.deepEqual(page.records.map(r => r.version), [3, 2])
  assert.equal(page.before, 2)
  assert.deepEqual((await repo.read(customer, input.id, 1)).bytes, bytes)
  assert.deepEqual(await store.entries(pk, 'pending'), [])
  assert.equal((await store.entries(pk, 'outbox')).length, 3)
  assert.equal((await store.entries(pk, 'audit')).length, 4)
  assert.deepEqual(await repository(store, 'other', [customer]).list(customer), [])
})

test('offline AWS contract leaves an intake record if final verification or publication fails', async () => {
  for (const failure of ['wrong bytes', 'interrupted commit']) {
    const { store, repo, s3, db } = fixture()
    const put = s3.send
    const send = db.send
    s3.send = async cmd => {
      const result = await put(cmd)
      if (failure === 'wrong bytes' && result.Body)
        result.Body.transformToByteArray = async () => Buffer.alloc(bytes.length)
      return result
    }
    db.send = cmd => {
      if (cmd.input.TransactItems) throw Error('interrupted commit')
      return send(cmd)
    }
    await assert.rejects(repo.save(customer, input, bytes), /could not be verified|interrupted commit/)
    assert.deepEqual(await repo.list(customer), [])
    assert.deepEqual(await store.entries(pk, 'outbox'), [])
    const pending = await store.entries(pk, 'pending')
    assert.equal(pending.length, 1)
    assert.ok(pending[0].objectKey.startsWith('revisions/'))
  }
})

test('offline AWS conditional conflict leaves a single receipt and a traceable losing upload', async () => {
  const { store, repo } = fixture()
  const results = await Promise.allSettled([bytes,Buffer.from('other')].map(b => repo.save(customer, input, b)))
  assert.equal(results.filter(result => result.status === 'fulfilled').length, 1)
  assert.equal(results.find(result => result.status === 'rejected').reason.status, 409)
  assert.equal((await store.entries(pk, 'audit')).length, 1)
  assert.equal((await store.entries(pk, 'pending')).length, 1)
  assert.equal((await repo.list(customer)).length, 1)
})
