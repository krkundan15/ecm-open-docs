import { randomUUID } from 'node:crypto'
import { S3Client, PutObjectCommand, GetObjectCommand } from '@aws-sdk/client-s3'
import { DynamoDBClient } from '@aws-sdk/client-dynamodb'
import { DynamoDBDocumentClient, QueryCommand, GetCommand, PutCommand } from '@aws-sdk/lib-dynamodb'
import { fromIni } from '@aws-sdk/credential-providers'
import { profile, region, storageConfig } from '../../scripts/aws.js'

export function awsStore() {
  const { Bucket, Table: TableName } = storageConfig()
  const options = { region, credentials: fromIni({ profile }) }
  const s3 = new S3Client(options)
  const db = DynamoDBDocumentClient.from(new DynamoDBClient(options))
  const readOptions = { TableName, ConsistentRead: true }
  return {
    async list(pk) {
      const records = []
      let cursor
      do {
        const page = await db.send(new QueryCommand({
          ...readOptions, KeyConditionExpression: 'pk = :pk',
          ExpressionAttributeValues: { ':pk': pk }, ExclusiveStartKey: cursor
        }))
        records.push(...page.Items)
        cursor = page.LastEvaluatedKey
      } while (cursor)
      return records
    },
    async get(pk, sk) {
      return (await db.send(new GetCommand({ ...readOptions, Key: { pk, sk } }))).Item
    },
    async insert(record, bytes) {
      const Key = 'revisions/' + randomUUID()
      const checksum = Buffer.from(record.sha256, 'hex').toString('base64')
      const result = await s3.send(new PutObjectCommand({
        Bucket, Key, Body: bytes, ChecksumSHA256: checksum, IfNoneMatch: '*'
      }))
      if (!result.VersionId || result.VersionId === 'null' || result.ChecksumSHA256 !== checksum)
        throw Error('Unverified S3 version. Catalogue write refused.')
      record.objectKey = Key
      record.objectVersion = result.VersionId
      try {
        await db.send(new PutCommand({ TableName, Item: record, ConditionExpression: 'attribute_not_exists(pk)' }))
        return true
      } catch (error) {
        // Never remove a potentially committed version on an ambiguous response.
        if (error.name === 'ConditionalCheckFailedException') return false
        throw error
      }
    },
    async content(record) {
      const result = await s3.send(new GetObjectCommand({
        Bucket, Key: record.objectKey, VersionId: record.objectVersion, ChecksumMode: 'ENABLED'
      }))
      if (result.VersionId !== record.objectVersion) throw Error('Wrong S3 version')
      return Buffer.from(await result.Body.transformToByteArray())
    },
    close() { s3.destroy(); db.destroy() }
  }
}
