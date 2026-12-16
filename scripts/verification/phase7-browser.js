import assert from 'node:assert/strict'
import { once } from 'node:events'
import { playwright } from './browser.js'
import { sqlite } from '../../apps/api/sqlite.js'
import { repository } from '../../apps/api/documents.js'
import { features } from '../../apps/api/features.js'
import { server } from '../../apps/api/server.js'
import { customer } from '../../apps/api/evidence.js'

export async function phase7Browser({flow,width},show=async()=>{}) {
  const browser=await playwright().chromium.launch({channel:'chrome',headless:true})
  const store=sqlite(':memory:')
  let app,tools
  try {
    const repo=repository(store,'demo',[customer])
    tools=await features(repo)
    app=server(repo,'Local',tools)
    app.listen(0,'127.0.0.1')
    await once(app,'listening')
    const origin='http://127.0.0.1:'+app.address().port
    const page=await browser.newPage({viewport:{width,height:width===390?844:900},hasTouch:width===390})
    page.setDefaultTimeout(30000)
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
    if(flow==='capacity') {
      assert.equal((await fetch(origin+'/api/admin/capacity',{method:'POST'})).status,401)
      await page.click('#adminLink')
      await page.locator('#code').waitFor()
      assert.ok(await page.isHidden('#capacity'))
      await page.fill('#code',tools.admin.code)
      await page.click('#signIn button')
      await page.locator('#exercise').waitFor()
      assert.equal(await page.inputValue('#code'),'')
      assert.match(await page.innerText('#integrations'),/Cell capacity/)
      await capture('Admin-only four-cell exercise','#capacity')
      await page.click('#exercise')
      await page.locator('#capacityReport details').waitFor()
      assert.equal(await page.locator('#capacityReport meter').count(),4)
      assert.deepEqual(await page.locator('#capacityReport b').allTextContents(),['823','42','14'])
      assert.match(await page.innerText('#capacityReport'),/Gate 7 remains open/)
      await capture('Document skew and search coverage','#capacityReport .cellrow:nth-of-type(3)')
      await page.click('#capacityReport summary')
      assert.equal(await page.locator('#capacityReport details .item').filter({hasText:'Old writer fenced'}).count(),2)
      assert.match(await page.innerText('#capacityReport'),/generation 3/)
      await capture('Both old writers fenced and second copy verified','#capacityReport details')
      await page.click('#logout')
      await page.locator('#code').waitFor()
      assert.equal(await page.textContent('#capacityReport'),'')
      assert.ok(await page.isHidden('#capacity'))
    } else {
      await page.click('#reviewLink')
      await page.locator('#work').waitFor()
      await page.selectOption('#page','2')
      await page.getByText('Verified · v2 · page 2').waitFor()
      const hash=await page.textContent('#checksum')
      await page.click('#run')
      await page.locator('#loss:not(:empty)').waitFor()
      assert.match(await page.innerText('#fields'),/\?0 DAYS BEFORE RENEWAL/)
      assert.match(await page.innerText('#loss'),/35 pixels/)
      assert.ok(await page.isHidden('#rescan'))
      assert.equal(await page.inputValue('#value'),'')
      await capture('Original revision · first digit fully obscured','#loss')
      await page.fill('#value','?0 DAYS BEFORE RENEWAL')
      await page.fill('#reason','Synthetic review check')
      await page.click('#save')
      assert.match(await page.textContent('#error'),/Unresolved notice/)
      await capture('Unresolved notice cannot be confirmed','#error')
      assert.equal(await page.locator('#notes p').count(),0)
      assert.equal(await page.textContent('#checksum'),hash)
      await page.locator('#fields button').nth(1).click()
      assert.ok(await page.isHidden('#loss'))
    }
    assert.deepEqual(errors,[])
    return {flow,width,verified:true}
  } finally {
    app?.close()
    await browser.close()
    tools?.close()
    store.close()
  }
}
