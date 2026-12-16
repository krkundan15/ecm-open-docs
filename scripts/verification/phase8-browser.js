import assert from 'node:assert/strict'
import { once } from 'node:events'
import { playwright } from './browser.js'
import { sqlite } from '../../apps/api/sqlite.js'
import { repository } from '../../apps/api/documents.js'
import { features } from '../../apps/api/features.js'
import { server } from '../../apps/api/server.js'
import { customer } from '../../apps/api/evidence.js'

export async function phase8Browser({flow,width},show=async()=>{}) {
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
    if(flow==='readiness') {
      const endpoint=origin+'/api/admin/readiness'
      assert.equal((await fetch(endpoint,{method:'POST'})).status,401)
      await page.click('#adminLink')
      await page.locator('#code').waitFor()
      assert.ok(await page.isHidden('#readiness'))
      await page.fill('#code',tools.admin.code)
      await page.click('#signIn button')
      await page.locator('#compare').waitFor()
      assert.equal(await page.inputValue('#code'),'')
      assert.match(await page.innerText('#integrations'),/Replacement readiness/)
      await page.click('#compare')
      await page.locator('#comparison .metrics').waitFor()
      assert.deepEqual(await page.locator('#comparison b').allTextContents(),['4','67','96'])
      assert.match(await page.innerText('#comparison'),/Continue coexistence/)
      await capture('Local controls only · replacement stays open','#comparison .metrics')
      const open=async name=>page.getByText(name,{exact:true}).click()
      await open('Switch and reversal')
      assert.match(await page.innerText('#comparison'),/33 changes forward · 2 changes back · 0 missing · 0 duplicates/)
      await capture('Destination frozen before replay','#comparison ol')
      await open('Switch and reversal')
      await open('Compare a restored statement')
      const copies=page.locator('.proof pre')
      await page.locator('.proof').evaluate(el=>el.scrollIntoView({block:'center'}))
      const pixels=async element=>{
        const box=await element.boundingBox()
        const clip={x:Math.round(box.x),y:Math.round(box.y),width:box.width,height:box.height}
        assert.ok(clip.y>=0&&clip.y+clip.height<=page.viewportSize().height)
        return page.screenshot({clip,animations:'disabled'})
      }
      for(const n of [1,2,3]) {
        await page.selectOption('#comparison select',String(n))
        const [issued,restored]=await copies.allTextContents()
        assert.ok(issued.includes('Page '+n+' of 3'))
        assert.equal(restored,issued)
        const reference=await pixels(copies.first())
        const reprint=await pixels(copies.last())
        assert.ok(reference.equals(reprint),'Rendered page differs on page '+n+' · '+reference.length+' vs '+reprint.length)
      }
      await capture('All three restored pages match the issued reference','.proof')
      await open('Compare a restored statement')
      await open('Paired measurements')
      assert.equal(await page.locator('#comparison .item').filter({hasText:'Control only'}).count(),8)
      await capture('Fresh and warmed paired estimates','#comparison details:nth-of-type(3)')
      await open('Evidence still needed')
      assert.match(await page.innerText('#comparison ul'),/Equivalent cost/)
      await page.click('#logout')
      await page.locator('#code').waitFor()
      assert.equal(await page.textContent('#comparison'),'')
      assert.ok(await page.isHidden('#readiness'))
    } else {
      await page.click('#reviewLink')
      await page.locator('#work').waitFor()
      await page.selectOption('#page','2')
      await page.getByText('Verified · v2 · page 2').waitFor()
      const hash=await page.textContent('#checksum')
      await page.click('#run')
      await page.locator('#support:not(:empty)').waitFor()
      assert.match(await page.innerText('#support'),/0 of 7 rows visible · 9 compatible digits/)
      assert.match(await page.innerText('#fields'),/\?0 DAYS BEFORE RENEWAL/)
      assert.ok(await page.isHidden('#rescan'))
      assert.equal(await page.inputValue('#value'),'')
      await capture('Original scan · ambiguity retained','#support')
      await page.locator('#fields button').nth(1).click()
      assert.equal(await page.innerText('#support'),'')
      await page.locator('#fields button').first().click()
      await page.click('#run')
      await page.waitForFunction(()=>document.querySelectorAll('#layer option').length===2)
      assert.equal(await page.textContent('#checksum'),hash)
      assert.match(await page.innerText('#support'),/No automatic selection/)
      assert.equal(await page.locator('#notes p').count(),0)
      await capture('Same original, no guess and no recapture','#fields')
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
