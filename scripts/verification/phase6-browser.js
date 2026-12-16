import assert from 'node:assert/strict'
import { once } from 'node:events'
import { playwright } from './browser.js'
import { sqlite } from '../../apps/api/sqlite.js'
import { repository } from '../../apps/api/documents.js'
import { features } from '../../apps/api/features.js'
import { server } from '../../apps/api/server.js'
import { customer,documentId } from '../../apps/api/evidence.js'

export async function phase6Browser({flow,width},show=async()=>{}) {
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
    page.setDefaultTimeout(10000)
    await page.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort())
    const errors=[]
    page.on('pageerror',e=>errors.push(e.message))
    async function capture(label,selector) {
      if(selector)await page.locator(selector).scrollIntoViewIfNeeded()
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
      await show(page,label)
    }
    await page.goto(origin)
    await page.locator('button.row').first().waitFor()
    if(width===390)await page.tap('#menu')
    if(flow==='operations') {
      const path=origin+'/api/'+customer+'/documents/'+documentId+'/4'
      const info=await (await fetch(path+'/metadata')).json()
      const original=await fetch(path)
      assert.equal(original.headers.get('X-SHA256'),info.sha256)
      assert.equal((await original.arrayBuffer()).byteLength,info.size)
      assert.equal((await fetch(origin+'/api/admin/rehearse',{method:'POST'})).status,401)
      await page.click('#adminLink')
      await page.locator('#code').waitFor()
      assert.ok(await page.isHidden('#operations'))
      await page.fill('#code',tools.admin.code)
      await page.click('#signIn button')
      await page.locator('#console').waitFor()
      assert.equal(await page.inputValue('#code'),'')
      for(const kind of ['Original','Metadata']) {
        const row=page.locator('#metrics .item').filter({hasText:'UTC · '+kind})
        assert.match(await row.innerText(),/1 requests?/)
      }
      await capture('Admin session · monthly verified delivery', '#metrics .item:last-child')
      await page.click('#rehearse')
      await page.locator('#report details').waitFor()
      assert.deepEqual(await page.locator('#report b').allTextContents(),['8','0','0'])
      assert.match(await page.innerText('#report'),/1 hold · 1 revocation · 1 deletion/)
      await capture('Isolated recovery · eight restored, one intentionally disposed','#report')
      await page.click('#report summary')
      await capture('Five contained faults and two recovery routes','#report details')
      await page.click('#logout')
      await page.locator('#code').waitFor()
      assert.equal(await page.textContent('#report'),'')
      assert.ok(await page.isHidden('#operations'))
    } else {
      await page.click('#reviewLink')
      await page.locator('#work').waitFor()
      await page.selectOption('#version','4')
      await page.getByText('Verified · v4 · page 1').waitFor()
      await page.selectOption('#page','2')
      await page.getByText('Verified · v4 · page 2').waitFor()
      await page.click('#run')
      await page.locator('#samePage:not(:empty)').waitFor()
      assert.match(await page.innerText('#fields'),/\?0 DAYS BEFORE RENEWAL/)
      assert.match(await page.innerText('#samePage'),/60 DAYS BEFORE RENEWAL/)
      assert.ok(await page.isHidden('#rescan'))
      await capture('One raster · first digit obscured','#scan')
      await page.locator('#fields button').filter({hasText:'Notice in words'}).click()
      assert.match(await page.innerText('#region'),/Notice in words/)
      await capture('Read the words from the same page','#crop')
      assert.match(await page.innerText('#fields'),/Review required/)
      assert.equal(await page.locator('#notes p').count(),0)
      await capture('Human review required · no second image','#samePage')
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
