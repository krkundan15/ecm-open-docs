import assert from 'node:assert/strict'
import { once } from 'node:events'
import { playwright } from './browser.js'
import { sqlite } from '../../apps/api/sqlite.js'
import { repository } from '../../apps/api/documents.js'
import { features } from '../../apps/api/features.js'
import { server } from '../../apps/api/server.js'
import { customer } from '../../apps/api/evidence.js'

export async function phase10Browser({flow,width,browser:shared},show=async()=>{}) {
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
    await page.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort())
    const errors=[]
    page.on('pageerror',e=>errors.push(e.message))
    const button='#'+flow,endpoint=origin+'/api/admin/'+flow
    const panel=page.locator('#learningResult')
    async function capture(label) {
      await page.locator('#learning').evaluate(el=>el.scrollIntoView({block:'center'}))
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
      await show(page,label,'#learning')
    }
    await page.goto(origin)
    await page.locator('button.row').first().waitFor()
    if(width===390)await page.tap('#menu')
    assert.equal((await fetch(endpoint,{method:'POST'})).status,401)
    await page.click('#adminLink')
    await page.locator('#code').waitFor()
    assert.ok(await page.isHidden(button))
    await page.fill('#code',tools.admin.code)
    await page.click('#signIn button')
    await page.locator(button).waitFor()
    assert.equal(await page.inputValue('#code'),'')
    assert.match(await page.innerText('#integrations'),/Private model controls/)
    await capture('Local controls · no training')
    const response=page.waitForResponse(r=>r.url()===endpoint)
    await page.click(button)
    const report=await (await response).json()
    assert.equal(report.training,false)
    assert.equal(report.promoted,false)
    await panel.locator('.item').first().waitFor()
    const result=await panel.innerText()
    if(flow==='dataset') {
      assert.equal(report.reproduced,true)
      assert.equal(report.entries,32)
      assert.equal(report.job.staged,0)
      assert.match(result,/32 checked/)
      assert.ok(result.includes(report.root))
    } else if(flow==='withdrawal') {
      assert.equal(report.before.staged,2)
      assert.equal(report.after.staged,0)
      assert.equal(report.after.active,'base')
      assert.ok(report.after.quarantined)
      assert.notEqual(report.root,report.rebuildRoot)
      assert.match(result,/31 permitted examples/)
      assert.match(result,/Shadow quarantined/)
    } else {
      assert.equal(report.comparison.pairs.length,24)
      assert.equal(report.comparison.promoted,false)
      assert.equal(report.unsafe.decision,'Quarantined')
      assert.match(result,/Promotion disabled/)
      assert.match(result,/12 disclosures/)
      assert.match(result,/192 \/ 256 input tokens/)
    }
    await page.locator('#metrics .item').filter({hasText:'Private model controls'}).filter({hasText:'1 request'}).waitFor()
    await capture('Verified '+flow+' · promotion disabled')
    await page.click('#logout')
    await page.locator('#code').waitFor()
    assert.equal(await panel.textContent(),'')
    assert.ok(await page.isHidden(button))
    assert.deepEqual(errors,[])
    return {flow,width,report}
  } finally {
    app?.close()
    if(shared)await page?.context().close()
    else await browser.close()
    tools?.close()
    store.close()
  }
}
