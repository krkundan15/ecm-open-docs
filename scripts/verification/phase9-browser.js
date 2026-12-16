import assert from 'node:assert/strict'
import { once } from 'node:events'
import { playwright } from './browser.js'
import { sqlite } from '../../apps/api/sqlite.js'
import { repository } from '../../apps/api/documents.js'
import { features } from '../../apps/api/features.js'
import { server } from '../../apps/api/server.js'
import { customer } from '../../apps/api/evidence.js'

export async function phase9Browser({flow,width,browser:shared},show=async()=>{}) {
  const browser=shared??await playwright().chromium.launch({channel:'chrome',headless:true})
  const store=sqlite(':memory:')
  let app,tools,page
  try {
    const repo=repository(store,'demo',[customer])
    tools=await features(repo)
    app=server(repo,'Local',tools)
    app.listen(0,'127.0.0.1')
    await once(app,'listening')
    const origin='http://127.0.0.1:'+app.address().port
    page=await browser.newPage({viewport:{width,height:width===390?844:900},hasTouch:width===390})
    page.setDefaultTimeout(60000)
    await page.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort())
    const errors=[]
    page.on('pageerror',e=>errors.push(e.message))
    async function capture(label,selector) {
      await page.locator(selector).evaluate(el=>el.scrollIntoView({block:'center'}))
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
      await show(page,label)
    }
    await page.goto(origin)
    await page.locator('button.row').first().waitFor()
    if(width===390)await page.tap('#menu')
    const source=flow==='noticeProof'
    const panel=source?'#sourceResult':'#sampleResults'
    const button=source?'#checkSource':'#sample'+flow.at(-1)
    const endpoint=origin+'/api/admin/'+flow
    assert.equal((await fetch(endpoint,{method:'POST'})).status,401)
    await page.click('#adminLink')
    await page.locator('#code').waitFor()
    assert.ok(await page.isHidden(button))
    await page.fill('#code',tools.admin.code)
    await page.click('#signIn button')
    await page.locator(button).waitFor()
    assert.equal(await page.inputValue('#code'),'')
    assert.match(await page.innerText('#integrations'),/Scale campaigns/)
    const response=page.waitForResponse(r=>r.url()===endpoint)
    await page.click(button)
    const report=await (await response).json()
    if(source) {
      await page.locator('#sourceResult canvas').waitFor()
      assert.equal(report.without.raw,'?0 DAYS BEFORE RENEWAL')
      assert.equal(report.withSource.raw,report.without.raw)
      assert.equal(report.withSource.pageHash,report.without.pageHash)
      assert.equal(report.withSource.source,'10 DAYS BEFORE RENEWAL')
      assert.equal(report.mismatched.source,null)
      assert.match(await page.innerText(panel),/Review required/)
      await capture('Same image · hidden first digit','#sourceResult canvas')
      await capture('Signed notice shown separately · mismatched revision denied','#sourceResult code')
    } else {
      await page.locator(panel+' .alert').waitFor()
      const a=flow==='campaignA'
      assert.equal(report.plan.qualified,false)
      assert.equal(report.plan.gate,a?'OPEN':'DEFERRED')
      assert.equal(report.withinLocalTargets,true)
      assert.equal(await page.locator(panel+' meter').count(),4)
      assert.deepEqual(await page.locator(panel+' b').allTextContents(),a?['1,600','1,920','480']:['2,400','2,880','720'])
      assert.match(await page.innerText(panel),/Projection only/)
      if(!a)assert.match(await page.innerText(panel),/34 revisions · 32 reprints · 96 pages/)
      await capture('Stored documents and restored revisions',panel+' .metrics')
      await page.click(panel+' summary')
      assert.equal(await page.locator(panel+' code').count(),4)
      await capture('Signed roots and tenant reads',panel+' details')
      await capture('Full campaign remains unqualified',panel+' .alert')
    }
    await page.click('#logout')
    await page.locator('#code').waitFor()
    assert.equal(await page.textContent(panel),'')
    assert.ok(await page.isHidden(button))
    assert.deepEqual(errors,[])
    return {flow,width,verified:true}
  } finally {
    app?.close()
    if(shared)await page?.context().close()
    else await browser.close()
    tools?.close()
    store.close()
  }
}
