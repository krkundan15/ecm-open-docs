import { spawn } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { cli, stack } from './aws.js'
import { destroy, targetAccount } from './aws-destroy.js'

function exerciseStack(stackId) {
  const interactive = process.argv.includes('--browser')
  const child = spawn(process.execPath, interactive ? ['apps/api/start.js','--aws'] : ['scripts/smoke.js'], {
    env:{ ...process.env, CONTENTDESK_RUN_STACK:stackId }, stdio:'inherit', timeout:interactive ? 3600000 : 180000
  })
  const stop = () => child.kill()
  process.once('SIGINT', stop)
  process.once('SIGTERM', stop)
  return new Promise((resolve,reject) => {
    child.once('error', reject)
    child.once('exit', code => code === 0 ? resolve() : reject(Error('AWS smoke test failed or interrupted.')))
  }).finally(() => {
    process.off('SIGINT', stop)
    process.off('SIGTERM', stop)
  })
}

export async function cycle(account, call = cli, exercise = exerciseStack, cleanup = destroy) {
  const cfn = (action,...args) => call('cloudformation',action,...args)
  const template = ['--template-body','file://infra/storage.yaml']
  cfn('validate-template',...template)
  // create-stack rejects an existing name. Never clean up a stack we did not create.
  const { StackId } = cfn('create-stack','--stack-name',stack,...template,'--tags',
    'Key=Project,Value=CaseDesk','Key=Environment,Value=dev','Key=Lifecycle,Value=Ephemeral')
  if (!StackId) throw Error('Missing creation receipt. Run the read-only inventory.')
  try {
    cfn('wait','stack-create-complete','--stack-name',StackId)
    await exercise(StackId)
  } finally {
    try { cleanup(account, { createdId:StackId }, call) }
    catch (error) {
      console.error('Cleanup incomplete. Storage may still incur costs. Run pnpm run aws:destroy for inventory.')
      throw error
    }
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await cycle(targetAccount())
