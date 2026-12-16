import { randomUUID } from 'node:crypto'
import { S3Client, PutObjectCommand, GetObjectCommand } from '@aws-sdk/client-s3'
import { DynamoDBClient } from '@aws-sdk/client-dynamodb'
import { DynamoDBDocumentClient, QueryCommand, GetCommand, PutCommand, TransactWriteCommand } from '@aws-sdk/lib-dynamodb'
import { fromIni } from '@aws-sdk/credential-providers'
import { profile, region, storageConfig } from '../../scripts/aws.js'
import { digest } from './documents.js'

export function awsStore() {
  const { Bucket, Table: TableName } = storageConfig()
  const options = { region, credentials: fromIni({ profile }) }
  const s3 = new S3Client(options)
  const db = DynamoDBDocumentClient.from(new DynamoDBClient(options))
  return awsAdapter({ Bucket, TableName, s3, db })
}

// Separate construction allows the adapter tests to run without profiles or network access.
export function awsAdapter({ Bucket, TableName, s3, db }) {
  const readOptions = { TableName, ConsistentRead: true }
  const sideKey = (pk, kind, sk) => ({ pk: '~' + kind + '#' + pk, sk })
  const create = Item => ({ TableName, Item, ConditionExpression: 'attribute_not_exists(pk)' })

  async function query(pk, range) {
    const records = []
    let cursor
    do {
      const page = await db.send(new QueryCommand({
        ...readOptions, KeyConditionExpression: 'pk = :pk' + (range ? ' AND sk BETWEEN :start AND :end' : ''),
        ExpressionAttributeValues: { ':pk': pk, ...(range && { ':start': range.start, ':end': range.end }) },
        ...(range && { ScanIndexForward: false, Limit: range.limit - records.length }),
        ExclusiveStartKey: cursor
      }))
      records.push(...page.Items)
      cursor = page.LastEvaluatedKey
    } while (cursor && (!range || records.length < range.limit))
    return records
  }

  async function content(record) {
    if (!record.objectVersion || record.objectVersion === 'null') throw Error('Missing S3 version')
    const result = await s3.send(new GetObjectCommand({
      Bucket, Key: record.objectKey, VersionId: record.objectVersion, ChecksumMode: 'ENABLED'
    }))
    if (result.VersionId !== record.objectVersion) {
      result.Body?.destroy?.()
      throw Error('Wrong S3 version')
    }
    return Buffer.from(await result.Body.transformToByteArray())
  }

  return {
    list: pk => query(pk),
    history: (pk, start, end, limit) => query(pk, { start, end, limit }),
    content,
    async get(pk, sk) {
      return (await db.send(new GetCommand({ ...readOptions, Key: { pk, sk } }))).Item
    },
    async stage(record, bytes) {
      const Key = 'revisions/' + randomUUID()
      // Reserve the opaque location before put. Ambiguous failures remain discoverable.
      const pending = sideKey(record.pk, 'pending', record.receiptId)
      await db.send(new PutCommand(create({ ...pending, data: { ...record, objectKey: Key } })))
      const checksum = Buffer.from(record.sha256, 'hex').toString('base64')
      const result = await s3.send(new PutObjectCommand({
        Bucket, Key, Body: bytes, ChecksumSHA256: checksum, IfNoneMatch: '*'
      }))
      if (!result.VersionId || result.VersionId === 'null' || result.ChecksumSHA256 !== checksum)
        throw Error('Unverified S3 version. Catalogue write refused.')
      const staged = { objectKey: Key, objectVersion: result.VersionId }
      const stored = await content(staged)
      if (stored.length !== record.size || digest(stored) !== record.sha256)
        throw Error('Staged upload could not be verified.')
      return staged
    },
    async commit(record, staged, event, { check } = {}) {
      check?.()
      const saved = { ...record, ...staged }
      const { pk, receiptId } = record
      try {
        await db.send(new TransactWriteCommand({
          ClientRequestToken: receiptId,
          TransactItems: [
            { Put: create(saved) },
            { Put: create({ ...sideKey(pk, 'audit', event.eventId), data: event }) },
            { Put: create({ ...sideKey(pk, 'outbox', event.eventId), data: event }) },
            { Delete: { TableName, Key: sideKey(pk, 'pending', receiptId),
              ConditionExpression: '#data.objectKey = :key',
              ExpressionAttributeNames: { '#data': 'data' },
              ExpressionAttributeValues: { ':key': staged.objectKey } } }
          ]
        }))
        return saved
      } catch (error) {
        // Retain the losing S3 object and intake entry for reconciliation.
        if (error.name === 'TransactionCanceledException' &&
            error.CancellationReasons?.[0]?.Code === 'ConditionalCheckFailed') return null
        throw error
      }
    },
    audit(pk, event) {
      return db.send(new PutCommand(create({ ...sideKey(pk, 'audit', event.eventId), data: event })))
    },
    async entries(pk, kind) {
      return (await query(sideKey(pk, kind).pk)).map(row => row.data)
    },
    close() { s3.destroy(); db.destroy() }
  }
}
