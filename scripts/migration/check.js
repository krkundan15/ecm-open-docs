import assert from 'node:assert/strict'
import { playwright } from '../verification/browser.js'
import { openDesk } from './desk.js'

export async function browserTransfer(width,show=async()=>{},persist=false) {
  const browser=await playwright().chromium.launch({headless:true,channel:'chrome'})
  let desk
  try {
    const page=await browser.newPage({viewport:{width,height:width===390?844:900}})
    page.setDefaultTimeout(7000)
    desk=await openDesk(page,{persist})
    await page.click('#next')
    assert.match(await page.innerText('#error'),/Select a destination/)
    await page.selectOption('#legal','Counsel')
    for (const step of ['interrupt','restart','approve','switch','reverse','complete']) {
      await page.click('#next')
      await page.locator('[data-step="'+step+'"]').waitFor()
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
      if (step==='restart') assert.match(await page.innerText('#checkpoint'),/3 of 10/)
      if (step==='approve') assert.match(await page.innerText('#details'),/Counsel, Officers/)
      if (step==='reverse') assert.match(await page.innerText('#route'),/destination/)
      if (step==='complete') assert.match(await page.innerText('#route'),/source/)
      await show(page,await page.innerText('#task'))
    }
    const result=desk.summary()
    assert.equal(result.report.differences,0)
    assert.deepEqual(result.copy,{copied:8,reused:2})
    assert.deepEqual(result.evidence,{agreement:true,statement:true,unchanged:true})
    return {width,...result}
  } finally { desk?.close(); await browser.close() }
}
