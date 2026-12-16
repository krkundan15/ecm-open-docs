import assert from 'node:assert/strict'
import { execFile } from 'node:child_process'
import { once } from 'node:events'
import { readFile } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'
import { resolve } from 'node:path'
import { promisify } from 'node:util'
import { setTimeout as delay } from 'node:timers/promises'
import { server } from '../../apps/api/server.js'
import { customers, digest, repository } from '../../apps/api/documents.js'
import { prepareSamples } from '../../apps/api/samples.js'
import { sqlite } from '../../apps/api/sqlite.js'
import { browserCheck, playwright } from '../verification/browser.js'
import { browserTransfer } from '../migration/check.js'
import { phase4Browser } from '../verification/phase4-browser.js'
import { phase5Browser, parity } from '../verification/phase5-browser.js'
import { phase6Browser } from '../verification/phase6-browser.js'
import { phase7Browser } from '../verification/phase7-browser.js'
import { phase8Browser } from '../verification/phase8-browser.js'
import { phase9Browser } from '../verification/phase9-browser.js'
import { phase10Browser } from '../verification/phase10-browser.js'
import { custodyPassed, required } from '../verification/checks.js'
import { examples } from '../../docs/poc-content-identity/verify.mjs'

const exec = promisify(execFile)
async function node(args) {
  const timeout=args[0]==='scripts/phase9-campaign.js'?600000:180000
  try {
    const { stdout } = await exec(process.execPath,args,{ timeout, windowsHide:true })
    return stdout
  } catch (error) {
    throw Error(error.killed ? 'The test timed out after '+timeout/1000+' seconds.' :
      'The isolated check failed (exit '+error.code+'). '+ (error.stderr || error.stdout || error.message).trim().slice(-640))
  }
}

// Each process receives exactly one anchored test name from the local catalogue.
export async function singleTest(test) {
  const pattern = '^' + RegExp.escape(test.name) + '$'
  const output = await node(['--test','--test-reporter=./scripts/verification/reporter.js',
    '--test-name-pattern='+pattern,'tests/'+test.file])
  const rows = output.trim().split(/\r?\n/).map(line=>JSON.parse(line))
  const active = rows.filter(r=>r.status!=='SKIP')
  if (active.length !== 1 || active[0].name !== test.name ||
      active[0].file !== test.file || active[0].status !== 'PASS')
    throw Error('Expected exactly one matching passing test. No result accepted.')
  return active[0]
}

async function workspace(page, test, show) {
  const store = sqlite(':memory:')
  const repo = repository(store,'review',customers.map(c=>c.id))
  const app = server(repo,'Local')
  try {
    await prepareSamples(repo)
    app.listen(0,'127.0.0.1')
    await once(app,'listening')
    const origin = 'http://127.0.0.1:'+app.address().port
    await page.route('**/*',r=>new URL(r.request().url()).origin===origin ? r.continue() : r.abort())
    await page.goto(origin)
    await page.locator('button.row').first().waitFor()
    if (test.id === 'original') {
      await page.fill('#query','Power of Attorney')
      await page.locator('button.row').filter({hasText:'Power of Attorney'}).click()
      await page.locator('[data-v="3"] em').waitFor()
      await show(page,'Power of Attorney · current version 3')
      await page.click('[data-v="1"]')
      await page.click('#integrity')
      const expected = await page.locator('dialog code').innerText()
      await show(page,'Inspect the exact version 1 checksum')
      const [download] = await Promise.all([page.waitForEvent('download'),page.click('#get')])
      const bytes = await readFile(await download.path())
      const original = (await repo.list('CUST1001')).find(r=>r.title==='Power of Attorney' && r.version===1)
      assert.equal(expected,original.sha256)
      assert.equal(digest(bytes),original.sha256)
      assert.deepEqual(bytes,(await repo.read('CUST1001',original.id,1)).bytes)
      await page.locator('[data-v="3"] em').waitFor()
      assert.equal((await page.locator('#download').innerText()).trim(),'Download v1')
      await show(page,'Original download verified · version 3 remains current')
      return { summary:'Downloaded version 1 and verified all '+bytes.length+' bytes.', details:{ sha256:expected } }
    }
    const title = 'Synthetic authority'
    for (const version of test.id==='revision' ? [1,2] : [1]) {
      await page.click(version===1?'#upload':'#revise')
      await page.setInputFiles('#file',{name:'authority-'+version+'.txt',mimeType:'text/plain',
        buffer:Buffer.from('Synthetic authority v'+version)})
      if (version===1) await page.fill('#title',title)
      await show(page,'Choose synthetic document · version '+version)
      await page.click('form button')
      await page.locator('dialog').waitFor({ state:'hidden' })
      await page.locator('.summary h3').filter({hasText:title}).waitFor()
      await page.locator('[data-v="'+version+'"] em').waitFor()
      await show(page,'Filed version '+version+' for CUST1001')
    }
    if (test.id === 'revision') {
      await page.reload()
      await page.locator('button.row').filter({hasText:title}).click()
      assert.equal(await page.locator('[data-v]').count(),2)
      await page.click('[data-v="1"]')
      await page.locator('[data-v="2"] em').waitFor()
      assert.equal((await page.locator('#download').innerText()).trim(),'Download v1')
      await show(page,'Both versions survived the reload')
      return { summary:'Two versions available. Version 1 is selectable and version 2 remains current.' }
    }
    for (const [id,count] of [['CUST1002',0],['CUST1001',1]]) {
      const loaded = page.waitForResponse(r=>r.url().endsWith('/api/'+id+'/documents'))
      await page.click('[data-customer="'+id+'"]')
      await loaded
      await page.locator('button.row').first().waitFor()
      await page.fill('#query',title)
      assert.equal(await page.locator('button.row').count(),count)
      await show(page,id+' · '+count+' matching documents')
    }
    return { summary:'The file was visible only for its original customer.' }
  } finally { app.close(); store.close() }
}

async function browserJourney(test,show) {
  const browser = await playwright().chromium.launch({ channel:'chrome', headless:true })
  try {
    const page = await browser.newPage({ viewport:{width:1280,height:820} })
    page.setDefaultTimeout(10000)
    if (!test.media) return await workspace(page,test,show)
    const url = pathToFileURL(resolve('docs/poc-content-identity/index.html')).href
    await page.route('**/*',r=>r.request().url().split('#')[0]===url ? r.continue() : r.abort())
    await page.goto(url+'#lab')
    await page.click('[data-file="'+test.media+'"]')
    await page.locator('#verdict[data-state="pass"]').waitFor()
    assert.ok((await page.locator('#outcome').innerText()).includes(examples[test.media]))
    await show(page,'Verified original '+test.media+' filing', '.workbench')
    if (test.altered) {
      await page.click('[data-case="edit"]')
      await page.locator('#verdict[data-state="fail"]').waitFor()
      assert.equal(await page.locator('#digest').innerText(),'SHA-256 mismatch')
      await show(page,'Changed bytes rejected', '.workbench')
    }
    return { summary:await page.locator('#outcome').innerText() }
  } finally { await browser.close() }
}

export async function execute(test, capture) {
  const show = async (page,title,selector) => {
    const target = selector ? page.locator(selector) : page
    const bytes = await target.screenshot({type:'jpeg',quality:82,animations:'disabled'})
    capture({ title, image:'data:image/jpeg;base64,'+bytes.toString('base64') })
    await delay(850)
  }
  if(test.group==='Phase 10' && test.width) {
    const details=await phase10Browser(test,show)
    return {summary:'Verified '+test.flow+' and signed out. Training and promotion remain disabled.',details}
  }
  if(test.group==='Phase 9' && test.width) {
    const details=await phase9Browser(test,show)
    return {summary:test.flow==='noticeProof'?'Source shown separately, wrong revision rejected.':
      'Verified the physical sample and separate projection. Admin signed out.',details}
  }
  if(['inventory-A','inventory-B'].includes(test.id)) {
    const id=test.id.at(-1)
    const details=JSON.parse(await node(['scripts/phase9-campaign.js',id]))
    assert.equal(details.plan.id,id)
    assert.equal(details.totals.documents,id==='A'?1000000:1250000)
    assert.equal(details.totals.revisions,id==='A'?1200000:1500000)
    assert.equal(details.withinLocalTargets,true)
    assert.equal(details.plan.qualified,false)
    if(id==='B')assert.equal(details.movement.pages,96)
    return {summary:'Local sample reconciled. Full campaign 9'+id+' remains '+details.plan.gate.toLowerCase()+'.',details}
  }
  if(test.group==='Phase 8' && test.width) {
    const details=await phase8Browser(test,show)
    return {summary:test.flow==='readiness'?'Three pages matched exactly. The authority returned to source and sign-out cleared the report.':
      'Original preserved. All nine first digits remain possible.',details}
  }
  if(test.id==='paired-trials') {
    const details=JSON.parse(await node(['scripts/phase8-trials.js']))
    assert.equal(details.rows.length,12)
    assert.equal(details.assessment.eligible,false)
    assert.equal(details.cutover.verified,67)
    assert.equal(details.cutover.reverse.replayed,2)
    return {summary:'24 local control runs completed. Matched incumbent evidence remains outstanding.',details}
  }
  if(test.group==='Phase 7' && test.width) {
    const details=await phase7Browser(test,show)
    return {summary:test.flow==='capacity'?'Verified capacity evidence, both moves and sign-out.':
      'Full occlusion flagged. No guess or recapture was accepted.',details}
  }
  if(test.id==='restore-million') {
    const details=JSON.parse(await node(['scripts/phase6-volume.js','--restore']))
    assert.equal(details.recovery.restored,1000000)
    assert.ok(details.cohorts.every(c=>c.withinLocalTargets))
    return {summary:'Verified one million restored revisions on a single host.',details}
  }
  if(test.id==='four-cells') {
    const details=JSON.parse(await node(['scripts/phase7-capacity.js']))
    assert.equal(details.withinTargets,true)
    assert.equal(details.nightly.verified,210)
    assert.equal(details.moves.length,2)
    assert.equal(details.inventory.reduce((s,c)=>s+c.revisions,0),10440)
    return {summary:'Four local cells reconciled. Production capacity remains unmeasured.',details}
  }
  if(test.id==='volume') {
    const details=JSON.parse(await node(['scripts/phase6-volume.js']))
    assert.equal(details.inventory.verified,1000000)
    assert.equal(details.cohorts.length,2)
    assert.ok(details.cohorts.every(c=>c.withinLocalTargets))
    return {summary:'One million encrypted revisions verified. The month-long service gate remains open.',details}
  }
  if(test.group==='Phase 6' && test.width) {
    const details=await phase6Browser(test,show)
    return {summary:test.flow==='operations'?'Both isolated recovery routes reconciled. Admin signed out.':
      'The original and its wording are visible on one scan. Human review remains required.',details}
  }
  if(test.id==='parity')return {summary:'Matching decisions and denials before and after signed re-import.',details:await parity(show)}
  if(test.group==='Phase 5' && test.width) {
    const details=await phase5Browser(test,show)
    return {summary:test.flow==='rescan'?'Both original captures preserved. Human review remains required.':
      'Verified the cited clause, separate publication and revocation on all channels.',details}
  }
  if (test.group==='Phase 4' && test.width) {
    const details=await phase4Browser(test,show)
    return {summary:test.flow==='admin'?'Verified an isolated admin decision and sign-out.':'Verified the exact original and saved a separate reviewer note.',details}
  }
  if (test.group==='Phase 3' && test.width) {
    const {report,copy,evidence,status}=await browserTransfer(test.width,show)
    return {summary:'Both links verified on the reopened copy and again after rollback.',details:{report,copy,evidence,status}}
  }
  if (test.id === 'windows') {
    const {stdout} = await exec(process.env.ComSpec,['/d','/c','tests\\windows-pnpm.cmd'],{windowsHide:true,timeout:60000})
    return { summary:'The launcher located Node 24 and forwarded the expected exit code.', details:{pnpm:stdout.trim()} }
  }
  if (test.id === 'phase2-demo') {
    const lines = (await node(['scripts/verify-phase2.js'])).trim().split(/\r?\n/)
    assert.ok(['P2.1','P2.2','P2.3'].every((code,i)=>lines[i]?.startsWith(code+' ')))
    return { summary:lines.at(-1), details:lines.slice(0,3) }
  }
  if (test.id === 'population') {
    const result = JSON.parse(await node(['scripts/qualify-local.js']))
    if (!custodyPassed(result)) throw Error('The measured population did not meet every custody requirement.')
    return { summary:'All 18 counters matched after the protected restore.', details:{ measured:result, required } }
  }
  if (test.id === 'desktop' || test.id === 'phone') {
    const [details] = await browserCheck({viewports:[test.id==='phone' ? [390,844] : [1440,900]], show})
    return { summary:'Resumed from the last saved offset and verified one revision.', details }
  }
  const visual = test.kind.startsWith('Playwright') ? await browserJourney(test,show) : null
  if (!test.file) return visual
  const row = await singleTest(test)
  return { summary:visual?.summary || 'One matching test passed with all assertions satisfied.', details:row }
}
