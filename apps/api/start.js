import { existsSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { homedir } from 'node:os'
import { sqlite } from './sqlite.js'
import { customers, repository } from './documents.js'
import { prepareSamples } from './samples.js'
import { server } from './server.js'

const cloud = process.argv.includes('--aws')
function localStorage() {
  const root = process.env.LOCALAPPDATA || homedir()
  const override = process.env.CONTENTDESK_HOME || process.env.CASEDESK_HOME
  const dir = override || join(root, '.contentdesk')
  const current = join(dir, 'contentdesk.sqlite')
  const previous = join(override || join(root, '.casedesk'), 'casedesk.sqlite')
  if (!existsSync(current) && existsSync(previous)) return sqlite(previous)
  mkdirSync(dir, { recursive: true })
  return sqlite(current)
}
const store = cloud ? (await import('./aws.js')).awsStore() : localStorage()
const repo = repository(store, 'demo', customers.map(c => c.id))
await prepareSamples(repo)
const app = server(repo, cloud ? 'AWS' : 'Local')
app.listen(Number(process.env.PORT || (cloud ? 4174 : 4173)), '127.0.0.1', () =>
  console.log('ContentDesk', cloud ? 'AWS' : 'Local', 'http://127.0.0.1:' + app.address().port))
