import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

export const region = process.env.AWS_REGION || 'ap-southeast-2'
export const profile = process.env.AWS_PROFILE || 'default'
export const stack = 'casedesk-dev'

export function cli(...args) {
  try {
    const output = execFileSync('aws', [...args, '--profile', profile, '--region', region,
      '--no-cli-pager', '--output', 'json'], { encoding: 'utf8', stdio: ['ignore','pipe','pipe'], maxBuffer: 16 * 1024 * 1024 })
    return output.trim() ? JSON.parse(output) : {}
  } catch (error) {
    const message = String(error.stderr || '')
    const code = message.match(/\(([A-Za-z]+)\)/)?.[1] || error.code || 'CLIError'
    const absent = code === 'ValidationError' && /Stack .* does not exist/.test(message)
    throw Object.assign(Error(args.slice(0,2).join(' ') + ' failed (' + code + ')'), { code: absent ? 'NoStack' : code })
  }
}

export function identity() {
  const { Account } = cli('sts', 'get-caller-identity')
  console.log('AWS', profile, region, 'account ending', Account.slice(-4))
  return Account
}

export function storageConfig() {
  if (!process.env.CONTENTDESK_RUN_STACK || region !== 'ap-southeast-2' ||
      !process.env.CONTENTDESK_RUN_STACK.startsWith('arn:aws:cloudformation:' + region + ':' +
        process.env.CONTENTDESK_ACCOUNT + ':stack/' + stack + '/'))
    throw Error('Start a temporary test with pnpm run aws:cycle or pnpm run start:aws.')
  const { Stacks: [current] } = cli('cloudformation', 'describe-stacks', '--stack-name', stack)
  const outputs = Object.fromEntries(current.Outputs.map(o => [o.OutputKey, o.OutputValue]))
  if (!outputs.Bucket || !outputs.Table || !current.Tags.some(t => t.Key === 'Project' && t.Value === 'CaseDesk'))
    throw Error('Unexpected storage stack. Check the profile and region.')
  if (current.StackId !== process.env.CONTENTDESK_RUN_STACK ||
      !current.Tags.some(t => t.Key === 'Lifecycle' && t.Value === 'Ephemeral'))
    throw Error('The disposable stack changed during this run.')
  return outputs
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  identity()
  const cfn = (...args) => cli('cloudformation', ...args)
  const template = ['--template-body', 'file://infra/storage.yaml']
  cfn('validate-template', ...template)
  console.log('AWS template validation passed.')
  if (process.argv[2] === 'deploy') throw Error('Use pnpm run aws:cycle for temporary storage with teardown.')
}
