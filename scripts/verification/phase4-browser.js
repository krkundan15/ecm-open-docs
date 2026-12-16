import assert from 'node:assert/strict'
import { once } from 'node:events'
import { playwright } from './browser.js'
import { sqlite } from '../../apps/api/sqlite.js'
import { customers, repository } from '../../apps/api/documents.js'
import { server } from '../../apps/api/server.js'
import { features } from '../../apps/api/features.js'
import { prepareSamples } from '../../apps/api/samples.js'

export async function phase4Browser({flow,width},show=async()=>{}) {
  const browser=await playwright().chromium.launch({channel:'chrome',headless:true})
  const store=sqlite(':memory:')
  let app,tools
  try {
    const repo=repository(store,'demo',customers.map(c=>c.id))
    await prepareSamples(repo)
    tools=await features(repo,{recognition:flow!=='manual'})
    app=server(repo,'Local',tools)
    app.listen(0,'127.0.0.1')
    await once(app,'listening')
    const origin='http://127.0.0.1:'+app.address().port
    const page=await browser.newPage({viewport:{width,height:width===390?844:900}})
    page.setDefaultTimeout(6500)
    const errors=[]
    page.on('pageerror',error=>errors.push(error.message))
    await page.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort())
    await page.goto(origin)
    await page.locator('button.row').first().waitFor()
    async function capture(title,selector) {
      if(selector) await page.locator(selector).scrollIntoViewIfNeeded()
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
      await show(page,title)
    }
    if(width===390)await page.click('#menu')
    if(flow==='admin') {
      // This isolated synthetic window never touches the running operator's measurements.
      tools.admin.record('recognition',2300,true)
      await page.click('#adminLink')
      await page.locator('#code').waitFor()
      assert.ok(await page.isHidden('#console'))
      assert.equal((await page.request.get(origin+'/api/admin/overview')).status(),401)
      await capture('Admin sign-in required')
      await page.fill('#code',tools.admin.code)
      await page.click('#signIn button')
      await page.locator('#console').waitFor()
      assert.equal(await page.inputValue('#code'),'')
      assert.equal(await page.innerText('#pending'),'1')
      assert.equal(await page.innerText('#gate'),'On hold')
      assert.ok(await page.locator('#integrations .item').count()>=16)
      await capture('Synthetic administrator · integration inventory')
      await page.fill('#metrics input','Synthetic delay reviewed in isolated test')
      await capture('Simulated threshold miss requires a reason','#metrics form')
      await page.click('#metrics form .primary')
      await page.getByText('Exception',{exact:true}).waitFor()
      assert.match(await page.innerText('#decisions'),/local-admin/)
      await capture('Exception recorded for this synthetic window','#decisions')
      await page.click('#logout')
      await page.locator('#code').waitFor()
      assert.equal(await page.locator('#metrics').textContent(),'')
      assert.equal(await page.locator('#integrations').textContent(),'')
    } else {
      await page.click('#reviewLink')
      await page.locator('#work').waitFor()
      const hash=await page.textContent('#checksum')
      assert.match(hash,/^SHA-256 [a-f0-9]{64}$/)
      if(flow==='manual') {
        assert.ok(await page.isDisabled('#run'))
        await capture('Recognition disabled · original remains available')
      } else {
        await page.click('#run')
        await page.getByText('60 DAYS BEFORE RENEWAL',{exact:false}).first().waitFor()
        assert.match(await page.innerText('#notice'),/differs/)
        await capture('Original notice and conflicting amendment')
      }
      await page.locator('#fields button').last().click()
      await page.fill('#value','90')
      await page.fill('#reason','Checked against original pixels')
      await capture('Review original handwriting','#crop')
      await page.click('#save')
      await page.locator('#notes p').waitFor()
      assert.match(await page.innerText('#notes'),/local-operator/)
      assert.equal(await page.textContent('#checksum'),hash)
      await capture('Saved reviewer note separately','#notes')
      if(flow!=='manual') {
        await page.selectOption('#page','2')
        await page.getByText('Verified · v2 · page 2').waitFor()
        await page.click('#run')
        await page.getByText(/Partial coverage/).waitFor()
        assert.match(await page.innerText('#orientation'),/90°/)
        await capture('Rotated page with partial recognition','#scan')
        await page.selectOption('#page','1')
        await page.locator('#notes p').waitFor()
        await page.click('#run')
        await page.waitForFunction(()=>document.querySelectorAll('#layer option').length===2)
        await page.selectOption('#layer',{index:1})
        await page.waitForFunction(()=>document.querySelector('#save').disabled && !document.querySelector('#work').hidden)
        assert.equal(await page.textContent('#checksum'),hash)
        await page.selectOption('#version','1')
        await page.getByText('Verified · v1 · page 1').waitFor()
        assert.notEqual(await page.textContent('#checksum'),hash)
      }
    }
    assert.deepEqual(errors,[])
    return {flow,width,synthetic:true,verified:true}
  } finally {
    app?.close()
    await browser.close()
    tools?.close()
    store.close()
  }
}
