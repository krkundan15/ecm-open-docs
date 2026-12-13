import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

export const region = process.env.AWS_REGION || 'ap-southeast-2'
export const profile = process.env.AWS_PROFILE || 'default'
export const stack = 'casedesk-dev'

function cli(...args) {
  const output = execFileSync('aws', [...args, '--profile', profile, '--region', region,
    '--no-cli-pager', '--output', 'json'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] })
  return output.trim() ? JSON.parse(output) : null
}

function identity() {
  const { Account } = cli('sts', 'get-caller-identity')
  console.log('AWS', profile, region, 'account ending', Account.slice(-4))
  return Account
}

export function storageConfig() {
  const { Stacks: [current] } = cli('cloudformation', 'describe-stacks', '--stack-name', stack)
  const outputs = Object.fromEntries(current.Outputs.map(o => [o.OutputKey, o.OutputValue]))
  if (!outputs.Bucket || !outputs.Table || !current.Tags.some(t => t.Key === 'Project' && t.Value === 'CaseDesk'))
    throw Error('Unexpected storage stack. Check the profile and region.')
  return outputs
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const account = identity()
  const cfn = (...args) => cli('cloudformation', ...args)
  const template = ['--template-body', 'file://infra/storage.yaml']
  cfn('validate-template', ...template)
  console.log('AWS template validation passed.')
  if (process.argv[2] === 'deploy') {
    if (account !== (process.env.CONTENTDESK_ACCOUNT || process.env.CASEDESK_ACCOUNT) || region !== 'ap-southeast-2')
      throw Error('Set CONTENTDESK_ACCOUNT to the intended account ID and target ap-southeast-2.')
    // Create only. Never change a pre-existing stack with the same name.
    const { StackId } = cfn('create-stack', '--stack-name', stack, ...template,
      '--tags', 'Key=Project,Value=CaseDesk', 'Key=Environment,Value=dev')
    try {
      cfn('wait', 'stack-create-complete', '--stack-name', StackId)
      storageConfig()
      console.log(stack, 'ready')
    } finally {
      const { OperationEvents } = cfn('describe-events', '--stack-name', StackId)
      for (const e of OperationEvents.filter(e => e.EventType === 'VALIDATION_ERROR' || e.ValidationStatus))
        console.log(e.LogicalResourceId, e.ValidationStatus, e.ValidationStatusReason)
    }
  }
}
