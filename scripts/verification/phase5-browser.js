import assert from 'node:assert/strict'
import { once } from 'node:events'
import { DatabaseSync } from 'node:sqlite'
import { playwright } from './browser.js'
import { sqlite } from '../../apps/api/sqlite.js'
import { repository,customers } from '../../apps/api/documents.js'
import { server } from '../../apps/api/server.js'
import { features } from '../../apps/api/features.js'
import { renewals,syntheticAgreement } from '../../apps/api/renewals.js'

async function session(browser,width,tenant='demo') {
  const store=sqlite(':memory:')
  let permitted=true
  const repo=repository(store,tenant,customers.map(c=>c.id),{authorise:()=>permitted})
  const tools=await features(repo,{tenant})
  const app=server(repo,'Local',tools)
  app.listen(0,'127.0.0.1')
  await once(app,'listening')
  const origin='http://127.0.0.1:'+app.address().port
  const page=await browser.newPage({viewport:{width,height:width===390?844:900},hasTouch:width===390})
  page.setDefaultTimeout(8000)
  await page.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort())
  const errors=[]
  page.on('pageerror',error=>errors.push(error.message))
  const admin='Bearer '+tools.admin.login(tools.admin.code).token
  const key=tools.admin.access(admin,'delegate').key
  async function mcp(method,params={}) {
    const response=await fetch(origin+'/mcp',{method:'POST',headers:{Authorization:'Bearer '+key,
      'Content-Type':'application/json',Accept:'application/json, text/event-stream'},
      body:JSON.stringify({jsonrpc:'2.0',id:1,method,params})})
    assert.equal(response.status,200)
    return (await response.json()).result
  }
  const tool=(name,args)=>mcp('tools/call',{name,arguments:args})
  const hello=await mcp('initialize',{protocolVersion:'2025-06-18',clientInfo:{name:'Local test',version:'1'},capabilities:{}})
  assert.equal(hello.protocolVersion,'2025-06-18')
  assert.equal((await mcp('tools/list')).tools.length,3)
  return {repo,page,origin,tools,tool,errors,revoke(value=true){permitted=!value},
    async close(){await page.close();app.close();app.closeAllConnections();tools.close();store.close()}}
}

export async function phase5Browser({flow,width},show=async()=>{}) {
  const browser=await playwright().chromium.launch({channel:'chrome',headless:true})
  let s
  try {
    s=await session(browser,width)
    const {page,origin,tool}=s
    const mobile=width===390
    async function capture(title,selector) {
      if(selector) await page.locator(selector).scrollIntoViewIfNeeded()
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
      await show(page,title)
    }
    async function activate(selector) {
      const el=page.locator(selector)
      await el.waitFor()
      if(mobile)return el.tap()
      for(let n=0;n<25;n++) {
        if(await el.evaluate(e=>e===document.activeElement))return page.keyboard.press('Enter')
        await page.keyboard.press('Tab')
      }
      throw Error('Keyboard focus did not reach '+selector)
    }
    await page.goto(origin)
    await page.locator('button.row').first().waitFor()
    if(mobile)await page.tap('#menu')
    if(flow==='rescan') {
      await activate('#reviewLink')
      await page.locator('#work').waitFor()
      await page.selectOption('#version','3')
      await page.getByText('Verified · v3 · page 1').waitFor()
      await page.selectOption('#page','2')
      await page.getByText('Verified · v3 · page 2').waitFor()
      await activate('#run')
      await page.locator('#rescan').waitFor()
      assert.match(await page.innerText('#fields'),/\?0 DAYS/)
      assert.match(await page.innerText('#candidate'),/60 DAYS BEFORE RENEWAL/)
      assert.match(await page.innerText('#fields'),/Review required/)
      await capture('Degraded first capture · unresolved quantity','#scan')
      await capture('Second source image · verify before accepting','#rescan')
      assert.equal(await page.locator('#notes p').count(),0)
    } else {
      await activate('#renewalLink')
      await activate('#ask')
      await page.getByText('Proposed',{exact:true}).waitFor()
      await capture('Proposed · 60 calendar days in writing')
      await activate('#open')
      await page.locator('mark').waitFor()
      assert.match(await page.innerText('mark'),/60 calendar days of written notice/)
      await capture('Version 3 · page 4 · clause 7.2','#page')
      if(mobile) {
        await page.tap('#initials')
        await page.fill('#reason','Verified original clause and initials')
      } else {
        for(let i=0;i<18&&!await page.locator('#initials').evaluate(e=>e===document.activeElement);i++)
          await page.keyboard.press('Tab')
        await page.keyboard.press('Space')
        await page.keyboard.press('Tab')
        await page.keyboard.type('Verified original clause and initials')
      }
      await activate('#confirm button')
      await page.getByText('Confirmed',{exact:true}).waitFor()
      assert.equal(await page.isVisible('#publish'),false)
      await activate('#open')
      await page.locator('#publish').waitFor()
      await capture('Confirmation alone does not publish','#publish')
      await activate('#publish')
      await page.getByText('Published',{exact:true}).waitFor()
      await capture('Published once to the local outbox','#state')
      const id='AGR-204'
      const api=()=>fetch(origin+'/api/renewal/fact?id='+id)
      const record=await (await api()).json()
      assert.equal(record.review.state,'Published')
      assert.equal(record.answer,await page.innerText('#answer'))
      assert.deepEqual(JSON.parse((await tool('renewal_find',{id})).content[0].text),record)
      const citation=JSON.parse((await tool('renewal_cite',{id,version:3,evidenceId:record.evidenceId})).content[0].text)
      assert.match(citation.pageText,/7.2/)
      s.revoke()
      assert.equal((await api()).status,404)
      assert.ok((await tool('renewal_find',{id})).isError)
      await activate('#ask')
      await page.locator('#error:not(:empty)').waitFor()
      assert.equal(await page.innerText('#answer'),'')
      assert.equal(await page.isVisible('#open'),false)
      await capture('Access revoked · all channels deny the request')
    }
    assert.deepEqual(s.errors,[])
    return {flow,width,verified:true}
  } finally {await s?.close();await browser.close()}
}

async function checkBatch(s,ids,expected) {
  const {origin,page,tool}=s
  const [api,mcp,ui]=await Promise.all([
    fetch(origin+'/api/renewal/batch',{method:'POST',body:JSON.stringify({ids})}).then(r=>r.json()),
    tool('renewal_batch',{ids}).then(r=>JSON.parse(r.content[0].text)),
    page.evaluate(async list=>{
      document.getElementById('ids').value=list.join(',')
      const cases=document.getElementById('cases')
      await new Promise((resolve,reject)=>{
        const timer=setTimeout(()=>reject(Error('List did not render.')),8000)
        const observer=new MutationObserver(()=>{
          if(cases.children.length===list.length) {
            observer.disconnect();clearTimeout(timer);resolve()
          }
        })
        observer.observe(cases,{childList:true})
        document.getElementById('load').click()
      })
      return [...cases.children].map(b=>{
        const row=JSON.parse(b.dataset.record)
        if(!row.unavailable && !b.textContent.includes(row.answer))throw Error('Text mismatch')
        if(row.unavailable && (!b.disabled || b.textContent!=='Agreement unavailable'))throw Error('Disclosure')
        return row
      })
    },ids)
  ])
  assert.deepEqual(ui,expected)
  assert.deepEqual(api,expected)
  assert.deepEqual(mcp,expected)
}
export async function parity(show=async()=>{}) {
  const browser=await playwright().chromium.launch({channel:'chrome',headless:true})
  const databases=[new DatabaseSync(':memory:'),new DatabaseSync(':memory:')]
  const [original,restored]=databases.map(db=>renewals(db))
  const result={tenants:2,documents:0,allowed:0,denied:0,restored:0,restoredDenials:0}
  try {
    for(const [tenant,days] of [['north',60],['south',45]]) {
      const s=await session(browser,1440,tenant)
      try {
        const scope=tenant+'#CUST1001'
        const ids=Array.from({length:5000},(_,i)=>'AGR-'+(204+i))
        const ref=original.bind(s.repo)
        const expected=ids.map((id,i)=>{
          const source=syntheticAgreement(id)
          source.pages[3]=source.pages[3].replace('60 calendar',days+' calendar')
          original.ingest(scope,source)
          const fact=ref.read(id)
          assert.equal(fact.fact.minimum,days)
          if(i%10===0) {
            const {ticket,revision}=ref.open(id,3,fact.evidenceId)
            return ref.decide('confirm',{id,ticket,revision,initials:true,reason:'Synthetic parity check'})
          }
          return fact
        })
        result.documents+=ids.length
        await s.page.goto(s.origin+'/renewals')
        await s.page.click('#batch summary')
        for(const [jobs,key,blocked] of [[original,'allowed','denied'],[restored,'restored','restoredDenials']]) {
          if(jobs===restored) {
            const packet=original.pack(scope)
            restored.restore(scope,packet,packet.publicKey)
          }
          s.tools.renewal=jobs
          for(const deny of [false,true]) {
            s.revoke(deny)
            for(let i=0;i<ids.length;i+=100) {
              const list=ids.slice(i,i+100)
              await checkBatch(s,list,deny?list.map(()=>({unavailable:true})):expected.slice(i,i+100))
              result[deny?blocked:key]+=list.length
            }
            await show(s.page,tenant+' · '+(deny?blocked:key)+' · 5,000 records')
          }
          s.revoke(false)
        }
        assert.deepEqual(s.errors,[])
      } finally {await s.close()}
    }
    for(const key of ['documents','allowed','denied','restored','restoredDenials'])assert.equal(result[key],10000)
    return result
  } finally {databases.forEach(db=>db.close());await browser.close()}
}
