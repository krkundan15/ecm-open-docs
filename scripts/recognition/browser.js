import {once} from 'node:events'
import {mkdirSync} from 'node:fs'
import assert from 'node:assert/strict'
import {sqlite} from '../../apps/api/sqlite.js'
import {repository,customers} from '../../apps/api/documents.js'
import {server} from '../../apps/api/server.js'
import {features} from '../../apps/api/features.js'
import {playwright} from '../verification/browser.js'

const db=sqlite(':memory:')
const repo=repository(db,'demo',customers.map(c=>c.id))
const tools=await features(repo)
const app=server(repo,'Local',tools)
const browser=await playwright().chromium.launch({channel:'chrome',headless:true})
mkdirSync('.local/recognition',{recursive:true})
try {
  app.listen(0,'127.0.0.1')
  await once(app,'listening')
  const origin='http://127.0.0.1:'+app.address().port
  for(const [width,height,mode,letters] of [[1440,950,'print'],[390,844,'digits'],[1280,920,'cursive'],
    [1280,920,'cursive',16],[1280,920,'cursive',28]]) {
    const page=await browser.newPage({viewport:{width,height}})
    const errors=[]
    page.on('pageerror',e=>errors.push(e.message))
    page.on('console',e=>{if(e.type()==='error')errors.push(e.text())})
    await page.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort())
    page.setDefaultTimeout(125_000)
    const snapshot=async suffix=>{
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
      await page.screenshot({path:'.local/recognition/'+mode+'-'+suffix+'.png',fullPage:true})
    }
    try {
      await page.goto(origin)
      await page.locator('button.row').first().waitFor()
      await page.click('#upload')
      const filename=letters===28?'cursive-transfer':letters?'cursive-blind':mode==='cursive'?'cursive-stress':mode
      await page.setInputFiles('#file','examples/recognition/'+filename+'.pdf')
      await page.fill('#title','Synthetic '+mode+' sample')
      await page.locator('#modal form button').click()
      await page.click('#scanLink')
      await page.waitForSelector('#desk:not([inert]):visible')
      if(letters) {
        await page.selectOption('#page',String(letters))
        await page.waitForFunction(n=>document.querySelector('#source').textContent.includes('Page '+n+' '),letters)
      }
      await page.selectOption('#mode',mode)
      await page.click('#run')
      await page.waitForSelector('#fields button')
      assert.equal(await page.locator('#fields button').count(),5)
      if(letters===28) {
        await page.locator('#fields button').nth(2).click()
        assert.equal(await page.inputValue('#value'),'')
        assert.ok(await page.locator('#value:invalid').count())
        const options=page.locator('#nameOptions button')
        assert.deepEqual(await options.allTextContents(),['eliza black','cliza black'])
        await snapshot('initial')
        await page.setViewportSize({width:390,height:844})
        await snapshot('initial-phone')
        await options.first().click()
        assert.equal(await page.inputValue('#value'),'eliza black')
        assert.equal(await page.textContent('#progress'),'0 / 5 reviewed')
        await page.fill('#reason','Confirmed against the original letters')
        await page.click('#save')
        await page.waitForFunction(()=>document.querySelector('#state').textContent==='Manually reviewed')
        assert.ok(await page.isHidden('#initialChoices'))
        assert.deepEqual(errors,[])
        console.log('PASS explicit name initial review 1280 and 390')
        continue
      }
      if(letters) {
        assert.equal(await page.inputValue('#value'),'dear beatrice')
        assert.equal(await page.textContent('#letterChanges'),'beatriee → beatrice')
        assert.equal(await page.locator('#letterChanges mark').count(),2)
        assert.equal(await page.textContent('#state'),'Check possible name')
        assert.equal(await page.textContent('#progress'),'0 / 5 reviewed')
        await snapshot('letters')
        await page.setViewportSize({width:390,height:844})
        await snapshot('letters-phone')
        await page.locator('#fields button').nth(1).click()
        assert.ok(await page.isHidden('#letterCheck'))
        assert.deepEqual(errors,[])
        console.log('PASS c/e name review 1280 and 390')
        continue
      }
      const first=await page.inputValue('#value')
      assert.equal(first,{print:'10 calendar days before renewal',digits:'00083',cursive:'approve the amount'}[mode])
      if(mode==='cursive') {
        assert.ok(await page.isHidden('#spelling'))
        await page.locator('#fields button').nth(2).click()
        assert.equal(await page.inputValue('#value'),'cancel the request')
        assert.equal(await page.textContent('#changes'),'caneel → cancel')
        assert.match(await page.innerText('#readings'),/caneel the request/)
        assert.equal(await page.textContent('#progress'),'0 / 5 reviewed')
        await page.setViewportSize({width:390,height:844})
        await snapshot('phone')
        await page.setViewportSize({width,height})
      }
      await snapshot('read')
      await page.fill('#reason','Checked the original scan')
      await page.click('#save')
      await page.waitForFunction(()=>document.querySelector('#state').textContent==='Manually reviewed')
      await page.click('#run')
      await page.waitForFunction(()=>document.querySelector('#layer').length===2)
      assert.equal(await page.textContent('#progress'),'0 / 5 reviewed')
      await page.selectOption('#layer',{index:1})
      await page.waitForFunction(()=>document.querySelector('#save').disabled)
      if(mode==='cursive')await page.locator('#fields button').nth(2).click()
      assert.equal(await page.textContent('#state'),'Manually reviewed')
      await page.selectOption('#page','2')
      await page.waitForFunction(()=>document.querySelector('#source').textContent.includes('Page 2 '))
      const rect=await page.locator('#pageView').boundingBox()
      await page.mouse.move(rect.x+2,rect.y+3)
      await page.mouse.down()
      await page.mouse.move(rect.x+.9*rect.width,rect.y+rect.height/6)
      await page.mouse.up()
      assert.equal(await page.textContent('#run'),'Read selected line')
      await page.click('#run')
      await page.waitForSelector('#fields button')
      assert.equal(await page.locator('#fields button').count(),1)
      await snapshot('region')
      if(mode==='cursive') {
        await page.click('#run')
        await page.waitForFunction(()=>document.querySelectorAll('#fields button').length===5)
        await page.locator('#fields button').nth(3).click()
        assert.equal(await page.inputValue('#value'),'check the renewal')
        assert.equal(await page.textContent('#shapeChanges'),'cheek → check')
        assert.equal(await page.textContent('#state'),'Check letter shapes')
        assert.match(await page.innerText('#readings'),/cheek the renewal/)
        assert.equal(await page.textContent('#progress'),'0 / 5 reviewed')
        await snapshot('shapes')
        await page.setViewportSize({width:390,height:844})
        await snapshot('shapes-phone')
        await page.locator('#fields button').first().click()
        assert.ok(await page.isHidden('#strokes'))
      }
      assert.deepEqual(errors,[])
      console.log('PASS',mode,width)
    }catch(error) {
      console.error(errors,await page.locator('body').innerText())
      await snapshot('failed')
      throw error
    }finally{await page.close()}
  }
} finally {
  await browser.close()
  app.close()
  tools.close()
  db.close()
}
