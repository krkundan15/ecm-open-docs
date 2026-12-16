import { createHash } from 'node:crypto'
import { fileURLToPath } from 'node:url'
import { cli, identity, region, stack } from './aws.js'

function requireSafe(condition, message) {
  if (!condition) throw Error('Stopped. ' + message)
}

function optional(call, missing) {
  try { return call() } catch (error) {
    if (error.code !== missing) throw error
    return null
  }
}

const tagged = (tags, key, value) => tags?.some(t => t.Key === key && t.Value === value)
const project = tags => tagged(tags, 'Project', 'CaseDesk') && tagged(tags, 'Environment', 'dev')

export function targetAccount() {
  const account = identity()
  requireSafe(region === 'ap-southeast-2' && account === process.env.CONTENTDESK_ACCOUNT,
    'Set CONTENTDESK_ACCOUNT outside the repository to the intended Sydney development account.')
  return account
}

// Keep CloudFormation and its physical IDs until both retained resources are gone.
// A partially completed teardown can be inventoried again using the same stack.
export function inventory(account, call = cli) {
  requireSafe(region === 'ap-southeast-2' && /^\d{12}$/.test(account), 'Unexpected account or region.')
  const response = optional(() => call('cloudformation','describe-stacks','--stack-name',stack), 'NoStack')
  if (!response) return null
  const s = response.Stacks[0]
  const prefix = 'arn:aws:cloudformation:' + region + ':' + account + ':stack/' + stack + '/'
  requireSafe(s.StackId.startsWith(prefix) && s.StackName === stack && project(s.Tags) &&
    !s.EnableTerminationProtection && ['CREATE_COMPLETE','ROLLBACK_COMPLETE','CREATE_FAILED','DELETE_FAILED'].includes(s.StackStatus),
    'Unrecognised, protected or unstable development stack.')
  const resources = call('cloudformation','list-stack-resources','--stack-name',s.StackId).StackResourceSummaries
  const allowed = new Map([['Documents','AWS::S3::Bucket'],['Catalogue','AWS::DynamoDB::Table'],
    ['SecureTransport','AWS::S3::BucketPolicy']])
  requireSafe(resources.every(r => allowed.get(r.LogicalResourceId) === r.ResourceType), 'Unexpected stack resource.')
  const physical = logical => resources.find(r => r.LogicalResourceId === logical)?.PhysicalResourceId
  const bucket = physical('Documents')
  const table = physical('Catalogue')
  if (s.StackStatus === 'CREATE_COMPLETE') {
    const outputs = Object.fromEntries(s.Outputs.map(o => [o.OutputKey, o.OutputValue]))
    requireSafe(bucket && table && outputs.Bucket === bucket && outputs.Table === table, 'Stack outputs changed.')
  }
  const plan = { stackId:s.StackId, temporary:tagged(s.Tags,'Lifecycle','Ephemeral'),
    account, bucket:null, table:null, versions:[], uploads:[] }
  if (bucket) {
    requireSafe(bucket.startsWith(stack+'-documents-'), 'Unexpected bucket name.')
    const read = action => call('s3api',action,'--bucket',bucket,'--expected-bucket-owner',account)
    const response = optional(() => read('get-bucket-tagging'), 'NoSuchBucket')
    if (response) {
      const tags = response.TagSet
      requireSafe(project(tags) && tagged(tags,'aws:cloudformation:stack-id',s.StackId) &&
        tagged(tags,'aws:cloudformation:logical-id','Documents'), 'Bucket ownership mismatch.')
      plan.bucket = bucket
      const versions = read('list-object-versions')
      const uploads = read('list-multipart-uploads')
      requireSafe(!versions.IsTruncated && !uploads.IsTruncated, 'Incomplete bucket listing.')
      plan.versions = [...versions.Versions || [], ...versions.DeleteMarkers || []]
        .map(({ Key, VersionId }) => ({ Key, VersionId }))
      plan.uploads = (uploads.Uploads || []).map(({ Key, UploadId }) => ({ Key, UploadId }))
      requireSafe(plan.versions.every(v => v.VersionId) && plan.uploads.every(u => u.UploadId) &&
        [...plan.versions, ...plan.uploads].every(v => /^revisions\/[a-f0-9-]{36}$/.test(v.Key)),
        'Unknown object key or missing version. Review manually.')
    }
  }
  if (table) {
    requireSafe(table.toLowerCase().startsWith(stack+'-catalogue-'), 'Unexpected table name.')
    const t = optional(() => call('dynamodb','describe-table','--table-name',table), 'ResourceNotFoundException')?.Table
    if (t) {
      requireSafe(t.TableArn === 'arn:aws:dynamodb:'+region+':'+account+':table/'+table &&
        t.TableId && t.TableStatus === 'ACTIVE' && !t.DeletionProtectionEnabled && !t.Replicas?.length &&
        project(call('dynamodb','list-tags-of-resource','--resource-arn',t.TableArn).Tags),
        'Table is protected, replicated, unstable or incorrectly tagged.')
      const backups = call('dynamodb','list-backups','--table-name',table,'--backup-type','ALL')
      requireSafe(!(backups.BackupSummaries || []).some(b => b.BackupType !== 'SYSTEM'),
        'Separately managed backups exist. Review retention and cost before proceeding.')
      plan.table = table
      plan.tableId = t.TableId
    }
  }
  plan.confirmation = createHash('sha256').update(JSON.stringify(plan)).digest('hex').slice(0,20)
  return plan
}

export function destroy(account, { confirmation, createdId } = {}, call = cli) {
  const plan = inventory(account, call)
  if (!plan) {
    requireSafe(!createdId, 'Created stack is missing. Check for retained storage.')
    console.log('No managed stack found. This cannot rule out previously orphaned resources.')
    return
  }
  console.log(stack, '· bucket', !!plan.bucket, '· versions and markers', plan.versions.length,
    '· incomplete uploads', plan.uploads.length, '· catalogue', !!plan.table)
  if (!createdId && !confirmation) {
    console.log('Preview only. Permanent deletion requires --confirm=' + plan.confirmation)
    return plan
  }
  requireSafe(createdId ? plan.temporary && plan.stackId === createdId : confirmation === plan.confirmation,
    'Stack identity or inventory changed. Run the preview again.')
  if (plan.bucket) {
    const s3 = (action,...args) => call('s3api',action,'--bucket',plan.bucket,'--expected-bucket-owner',account,...args)
    for (const u of plan.uploads) s3('abort-multipart-upload','--key',u.Key,'--upload-id',u.UploadId)
    for (const v of plan.versions) s3('delete-object','--key',v.Key,'--version-id',v.VersionId)
    // S3 refuses to delete a non-empty versioned bucket.
    s3('delete-bucket')
    requireSafe(optional(() => s3('get-bucket-tagging'), 'NoSuchBucket') === null, 'Bucket removal unverified.')
  }
  if (plan.table) {
    const db = (action,...args) => call('dynamodb',action,...args,'--table-name',plan.table)
    requireSafe(db('describe-table').Table.TableId === plan.tableId, 'Catalogue identity changed.')
    db('delete-table')
    db('wait','table-not-exists')
    requireSafe(optional(() => db('describe-table'), 'ResourceNotFoundException') === null, 'Table removal unverified.')
  }
  call('cloudformation','delete-stack','--stack-name',plan.stackId)
  call('cloudformation','wait','stack-delete-complete','--stack-name',plan.stackId)
  console.log('Verified removal of managed S3 storage, catalogue and development stack. Billing monitor preserved.')
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2)
  requireSafe(args.length === 0 || (args.length === 1 && /^--confirm=[0-9a-f]{20}$/.test(args[0])), 'Invalid confirmation.')
  destroy(targetAccount(), { confirmation:args[0]?.slice('--confirm='.length) })
}
