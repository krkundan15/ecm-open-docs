import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync, readdirSync, mkdirSync, renameSync } from 'node:fs'
import { suites, required, suitePassed, custodyPassed, browserPassed, parseRegister } from './verification/checks.js'
import { browserCheck } from './verification/browser.js'
import { demonstrate } from './verify-phase2.js'

if (process.versions.node.split('.')[0] !== '24') throw Error('Run from the project root with Node 24.')
const phases = parseRegister(readFileSync('docs/acceptance.md', 'utf8'))
const closeout = readFileSync('docs/phase-1-closeout.md', 'utf8')
const actions = Object.fromEntries(closeout.split(/^### /m).slice(1).map(section => {
  const code = section.split(' ')[0]
  const steps = [...section.split(/^## /m)[0].matchAll(/^\d+\. (.+)$/gm)].map(m=>m[1])
  return [code,steps]
}))
for (const { code } of phases[0].rows.slice(8))
  if (!actions[code]?.length) throw Error('Missing closeout steps for ' + code)
const hash = createHash('sha256')
hash.update(closeout)
for (const path of ['apps/api','apps/web','tests','scripts','scripts/verification']) {
  for (const file of readdirSync(path).filter(f => /\.(js|html|css)$/.test(f)).sort())
    hash.update(path + '/' + file).update(readFileSync(path + '/' + file))
}
for (const path of ['docs/acceptance.md','pnpm-lock.yaml','package.json']) hash.update(readFileSync(path))
const fingerprint = hash.digest('hex')
const steps = []
function step(ok, command, observations) {
  const criterion = phases[0].rows[steps.length]
  const status = ok == null ? 'OPEN' : ok ? 'PASS' : 'FAIL'
  steps.push({ code: criterion.code, command, status, observations })
  console.log(status, criterion.code, criterion.label, '·', command)
  if (!ok) console.log(criterion.evidence)
}
function run(args) {
  return spawnSync(process.execPath, args, { encoding:'utf8', timeout:180000, maxBuffer:4*1024*1024 })
}
console.log('ContentDesk · verifying synthetic data locally ·', fingerprint.slice(0,12))
const reporter = '--test-reporter=./scripts/verification/reporter.js'
const phase1Files = readdirSync('tests').filter(f => f.endsWith('.test.js') && f !== 'phase2.test.js')
const suite = run(['--test', reporter, ...phase1Files.map(f => 'tests/' + f)])
let tests = []
try { tests = suite.stdout.trim().split(/\r?\n/).map(line => JSON.parse(line)) }
catch { console.error('No complete test report. Run node --test to diagnose.') }
for (const [index, group] of suites.entries()) {
  const files = group.map(([name]) => name + '.test.js')
  const rows = tests.filter(t => files.includes(t.file) || (index === 5 &&
    !suites.flat().some(([name]) => t.file === name + '.test.js')))
  const ok = suitePassed(group, rows) && (index !== 5 || suite.status === 0)
  step(ok, 'node --test ' + files.map(file => 'tests/' + file).join(' '), rows)
  console.log('    ', rows.filter(t => t.status === 'PASS').length, '/', rows.length, 'passed')
}
const drill = run(['scripts/qualify-local.js'])
let result = null
try { result = JSON.parse(drill.stdout) } catch { console.error('Recovery drill stopped. Rerun the command below.') }
step(drill.status === 0 && custodyPassed(result), 'node scripts/qualify-local.js', result)
if (result) console.table(Object.entries(required).map(([metric, target]) => ({ metric, target, observed:result[metric] })))
let observations = []
const skip = process.argv.includes('--no-browser')
if (!skip) {
  try { observations = await browserCheck() }
  catch (error) { console.error('Browser verification failed.', error.message) }
}
step(skip ? null : browserPassed(observations), 'node scripts/verify-phase1.js', observations)
const local = steps.some(s => s.status === 'FAIL') ? 'FAIL' : steps.every(s => s.status === 'PASS') ? 'PASS' : 'OPEN'
const report = { date:new Date().toISOString(), node:process.version, fingerprint, local, actions,
  gate:'OPEN', phases, required, steps, passed:tests.filter(t => t.status === 'PASS').length, total:tests.length }
if (process.argv.includes('--phase2')) {
  const attempt = run(['--test', reporter, 'tests/phase2.test.js'])
  let evidence = [], demo = []
  try {
    evidence = attempt.stdout.trim().split(/\r?\n/).map(line => JSON.parse(line))
    demo = await demonstrate()
  } catch (error) { console.error('Phase 2 verification incomplete.',error.message) }
  const workloadSteps = phases[1].rows.map(({ code, label },i) => {
    const observations = evidence.filter(t=>t.name.startsWith(code + ' ·'))
    const passed = suitePassed([['phase2',[5,2,3][i]]], observations) && !!demo[i]
    console.log(passed ? 'LOCAL PASS' : 'FAIL',code,label,observations.length,'checks')
    if (demo[i]) console.log('    ',demo[i])
    return { code, status:passed ? 'PARTIAL' : 'FAIL', command:'node --test tests/phase2.test.js',
      observations, demo:demo[i] }
  })
  const ok = attempt.status === 0 && evidence.every(t=>t.status==='PASS') &&
    workloadSteps.every(s=>s.status==='PARTIAL') &&
    workloadSteps.flatMap(s=>s.observations).length === evidence.length
  report.phase2 = { local:ok ? 'PASS' : 'FAIL', gate:'OPEN', steps:workloadSteps,
    passed:evidence.filter(t=>t.status==='PASS').length, total:evidence.length }
  console.log('Phase 2 local checks',report.phase2.local,'· Gate 2 OPEN')
  if (!ok) process.exitCode = 1
}
const json = JSON.stringify(report, null, 2)
mkdirSync('.local', { recursive:true })
writeFileSync('.local/phase-1.json', json + '\n')
// The static guide works from file:// without any server or account access.
writeFileSync('docs/verification-data.js.tmp', 'window.verification = ' + json + '\n')
renameSync('docs/verification-data.js.tmp', 'docs/verification-data.js')
console.log('Phase 1 local checks', local, '· Gate 1 OPEN · Open docs/verification.html')
if (local !== 'PASS') process.exitCode = 1
