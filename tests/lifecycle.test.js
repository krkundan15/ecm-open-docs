import test from 'node:test'
import assert from 'node:assert/strict'
import { destroy, inventory } from '../scripts/aws-destroy.js'
import { cycle } from '../scripts/aws-cycle.js'

const account = '0'.repeat(12)
const stackId = 'arn:aws:cloudformation:ap-southeast-2:' + account + ':stack/casedesk-dev/test'
const tags = [{ Key:'Project', Value:'CaseDesk' }, { Key:'Environment', Value:'dev' }]
const bucket = 'casedesk-dev-documents-test'
const table = 'casedesk-dev-Catalogue-test'
const Key = 'revisions/00000000-0000-4000-8000-000000000000'
const missing = code => { throw Object.assign(Error('absent'), { code }) }

function fixture() {
  const writes = []
  const state = { bucket:true, table:true, Key, backups:[], tag:stackId }
  function call(service, action, ...args) {
    switch (action) {
      case 'describe-stacks': return { Stacks:[{ StackId:stackId, StackName:'casedesk-dev',
        StackStatus:'CREATE_COMPLETE', Tags:tags, Outputs:[{ OutputKey:'Bucket', OutputValue:bucket },
          { OutputKey:'Table', OutputValue:table }] }] }
      case 'list-stack-resources': return { StackResourceSummaries:[
        { ResourceType:'AWS::S3::Bucket', LogicalResourceId:'Documents', PhysicalResourceId:bucket },
        { ResourceType:'AWS::DynamoDB::Table', LogicalResourceId:'Catalogue', PhysicalResourceId:table }
      ] }
      case 'get-bucket-tagging': return state.bucket ? { TagSet:[...tags,
        { Key:'aws:cloudformation:stack-id', Value:state.tag },
        { Key:'aws:cloudformation:logical-id', Value:'Documents' }] } : missing('NoSuchBucket')
      case 'list-object-versions': return { Versions:[{ Key:state.Key, VersionId:'v1' }], DeleteMarkers:[{ Key, VersionId:'marker' }] }
      case 'list-multipart-uploads': return { Uploads:[{ Key, UploadId:'part' }] }
      case 'describe-table': return state.table ? { Table:{ TableId:'id', TableStatus:'ACTIVE',
        TableArn:'arn:aws:dynamodb:ap-southeast-2:'+account+':table/'+table } } : missing('ResourceNotFoundException')
      case 'list-tags-of-resource': return { Tags:tags }
      case 'list-backups': return { BackupSummaries:state.backups }
      case 'delete-bucket': state.bucket = false; break
      case 'delete-table': state.table = false; break
      case 'delete-object': assert.ok(args.includes('--version-id')); break
      case 'delete-stack': assert.ok(args.includes(stackId)); break
      case 'wait': return {}
      case 'abort-multipart-upload': break
      default: throw Error('Unexpected action ' + action)
    }
    writes.push(action)
    return {}
  }
  return { call, state, writes }
}

test('preview is read-only and the approved inventory removes versions before the retained resources', () => {
  const { call, writes } = fixture()
  const { confirmation } = destroy(account, {}, call)
  assert.deepEqual(writes, [])
  destroy(account, { confirmation }, call)
  assert.deepEqual(writes, ['abort-multipart-upload','delete-object','delete-object','delete-bucket','delete-table','delete-stack'])
})

test('changed identity, unrelated objects, separate backups and unowned stacks stop deletion', () => {
  for (const change of [{ tag:'wrong' }, { Key:'unrelated' }, { backups:[{ BackupType:'USER' }] }]) {
    const { state, call, writes } = fixture()
    const { confirmation } = inventory(account, call)
    Object.assign(state, change)
    assert.throws(() => destroy(account, { confirmation }, call), /Stopped/)
    assert.deepEqual(writes, [])
  }
  const { call, writes } = fixture()
  assert.throws(() => destroy(account, { createdId:stackId }, call), /identity/)
  assert.throws(() => destroy(account, { confirmation:'wrong' }, call), /identity/)
  assert.deepEqual(writes, [])
})

test('build cycle cleans only its own stack after success or failure and never adopts an existing stack', async () => {
  const cleanups = []
  const cleanup = (a, options) => cleanups.push([a,options.createdId])
  const create = () => ({ StackId:stackId })
  const fail = () => { throw Error('injected') }
  await cycle(account, create, () => {}, cleanup)
  await assert.rejects(cycle(account, create, fail, cleanup), /injected/)
  await assert.rejects(cycle(account, (service, action) => action === 'create-stack' ? fail() : {}, fail, cleanup), /injected/)
  assert.deepEqual(cleanups, [[account,stackId],[account,stackId]])
})
