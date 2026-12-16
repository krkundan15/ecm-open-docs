const $=id=>document.getElementById(id)
let token,expiry
function add(parent,tag,text,cls) {
  const item=document.createElement(tag)
  item.textContent=text
  if(cls)item.className=cls
  parent.append(item)
  return item
}
function clear() {
  clearTimeout(expiry)
  token=undefined
  $('console').hidden=true
  $('grantStatus').replaceChildren()
  $('report').replaceChildren()
  $('capacityReport').replaceChildren()
  $('comparison').replaceChildren()
  $('sampleResults').replaceChildren()
  $('sourceResult').replaceChildren()
  $('learningResult').replaceChildren()
  $('login').hidden=false
  for(const id of ['updated','integrations','metrics','decisions','total','pending','gate','error','code']) $(id).replaceChildren()
  $('code').value=''
}
async function request(action,payload) {
  const session=token
  const response=await fetch('/api/admin/'+action,{method:payload?'POST':'GET',cache:'no-store',
    headers:{'Content-Type':'application/json',...(session && {Authorization:'Bearer '+session})},body:JSON.stringify(payload)})
  const data=await response.json()
  if(session!==token) throw Error('Session changed.')
  if(!response.ok) {
    if(response.status===401) clear()
    throw Error(data.error)
  }
  return data
}
function item(parent,name,caption,state,tone) {
  const line=add(parent,'div','','item')
  const block=add(line,'div','')
  add(block,'h3',name)
  add(block,'small',caption)
  add(line,'span',state,'pill '+tone)
}
function warn(e){$('error').textContent=e.message}
function render({integrations,metrics,history,blocked,incomplete}) {
  $('error').textContent=incomplete?'Measurements are incomplete. Check storage and restart before reviewing exceptions.':''
  $('login').hidden=true
  $('console').hidden=false
  $('updated').textContent='Snapshot taken '+new Date().toLocaleTimeString('en-AU')+' · Refresh for new measurements'
  $('total').textContent=integrations.length
  $('learning').hidden=!integrations.some(i=>i.name==='Private model controls' && i.state==='Isolated')
  $('delegation').hidden=!integrations.some(i=>i.name==='MCP' && i.state==='Restricted')
  $('pending').textContent=metrics.filter(m=>m.state==='Pending').length
  $('gate').textContent=blocked?'On hold':metrics.every(m=>!m.count)?'Untested':metrics.some(m=>m.breach)?'Exception':'In range'
  $('integrations').replaceChildren()
  for(const i of integrations) item($('integrations'),i.name,i.purpose,i.state,['Active','Selected'].includes(i.state)?'good':'')
  $('metrics').replaceChildren()
  for(const m of metrics) {
    const info=m.count?m.p99.toFixed(2)+' ms · '+m.count+(m.count===1?' request':' requests')+' · '+m.failures+' failed':'No eligible requests'
    const title=m.month?m.month+' UTC · '+m.kind.slice(7):m.kind==='cellCapacity'?'Cell test · worst tenant search p95':
      m.kind==='readinessRead'?'Self-comparison · worst verified p99':
      m.kind==='modelGovernance'?'Private model controls':
      m.kind.startsWith('campaign')?'Sample 9'+m.kind.at(-1)+' · worst verified p99':m.kind
    item($('metrics'),title+' · target ≤ '+m.limit+' ms',info,m.state,m.breach?'warn':m.count?'good':'')
    if(incomplete || m.state!=='Pending') continue
    const form=add($('metrics'),'form','')
    const label=add(form,'label','Reason for decision')
    const reason=add(label,'input','')
    reason.required=true
    reason.minLength=5
    reason.maxLength=300
    const buttons=add(form,'div','','buttons')
    add(buttons,'button','Reject').value='Rejected'
    add(buttons,'button','Approve exception','primary').value='Approved exception'
    form.onsubmit=async event=>{
      event.preventDefault()
      if(!event.submitter) return
      try {
        render(await request('decision',{kind:m.kind,snapshot:m.snapshot,decision:event.submitter.value,reason:reason.value}))
      } catch(error){warn(error)}
    }
  }
  $('decisions').replaceChildren()
  if(!history.length)add($('decisions'),'p','No decisions recorded.')
  for(const h of history) {
    const sample=JSON.parse(h.evidence)
    add($('decisions'),'p',h.decision+' · '+h.kind+' · '+sample.p99.toFixed(2)+' ms · '+h.reason)
    add($('decisions'),'small',h.actor+' · '+new Date(h.at).toLocaleString('en-AU'))
  }
}
$('signIn').onsubmit=async event=>{
  event.preventDefault()
  try {
    const data=await request('login',{code:$('code').value})
    token=data.token
    expiry=setTimeout(clear,Math.max(0,data.expires-Date.now()))
    render(await request('overview'))
  }catch(error){clear();warn(error)}
  finally{$('code').value=''}
}
$('refresh').onclick=()=>request('overview').then(render).catch(warn)
$('logout').onclick=async()=>{try{await request('logout',{})}catch{}finally{clear()}}
window.addEventListener('pagehide',clear)
$('rehearse').onclick=async()=>{
  $('rehearse').disabled=true
  $('report').textContent='Rehearsing failover in isolation…'
  try {
    const {faults,mirror,standby,jobs,timeline}=await request('rehearse',{})
    const panel=$('report')
    panel.replaceChildren()
    const grid=add(panel,'div','','metrics')
    for(const [name,value] of [['Restored',mirror.restored],['Lost receipts',mirror.missing.length],
        ['Duplicate effects',jobs.effects-jobs.completed]]) {
      const card=add(grid,'div','','card')
      add(card,'small',name)
      add(card,'b',value)
    }
    item(panel,'Mirror recovery',mirror.elapsedMs.toFixed(2)+' ms · zero-loss class','Verified','good')
    item(panel,'Standby replay',standby.holds+' hold · '+standby.revocations+' revocation · '+standby.deletions+' deletion','Verified','good')
    item(panel,'Contained failures',faults.join(', '),'Gate open','warn')
    const details=add(panel,'details','')
    add(details,'summary','Rehearsal timeline')
    for(const event of timeline)add(details,'p',event.ms.toFixed(2)+' ms · '+event.step)
  }catch(error){$('report').replaceChildren();warn(error)}
  finally{$('rehearse').disabled=false}
}
$('exercise').onclick=async()=>{
  const panel=$('capacityReport')
  const session=token
  $('exercise').disabled=true
  $('rehearse').disabled=true
  panel.textContent='Loading synthetic documents and moving the active partition…'
  try {
    const report=await request('capacity',{})
    const {inventory,nightly,cohorts,pressure,zone,moves,partialChecks}=report
    panel.replaceChildren()
    const grid=add(panel,'div','','metrics')
    for(const [name,value] of [['Documents',inventory.reduce((s,c)=>s+c.documents,0)],['Pages verified',nightly.verified],
      ['Partial searches',partialChecks]]) {
      const card=add(grid,'div','','card')
      add(card,'small',name)
      add(card,'b',value)
    }
    add(panel,'h3','Active documents by cell')
    const max=Math.max(...inventory.map(c=>c.documents))
    for(const c of inventory) {
      const row=add(panel,'div','','cellrow')
      add(row,'span','Cell '+(c.cell+1))
      const bar=add(row,'meter','')
      bar.max=max
      bar.value=c.documents
      bar.setAttribute('aria-label','Cell '+(c.cell+1)+' documents')
      add(row,'strong',String(c.documents))
    }
    for(const c of cohorts)item(panel,c.tenant+' · first 25 results',
      'Search p95 '+c.searchP95.toFixed(2)+' ms · '+(100*c.withinFiveMinutes).toFixed(1)+'% indexed within 5 min',
      c.withinTargets?'In range':'Review',c.withinTargets?'good':'warn')
    add(panel,'p','Partial searches exclude missing cells, pending text or unprocessed scans. They are counted separately from complete searches.')
    const details=add(panel,'details','')
    add(details,'summary','Partition moves and recovery')
    for(const m of moves)item(details,'Cell '+(m.from+1)+' → Cell '+(m.to+1)+' · generation '+m.generation,
      m.replayed+' replayed · '+m.verified+' revisions verified','Old writer fenced','good')
    item(details,'Simulated zone loss',zone.verified+' verified on the second copy · '+zone.ms.toFixed(2)+' ms','Recovered','good')
    item(details,'Queue limit','Plan at '+pressure.planAt+' of '+pressure.configured+' queued per partition','Configured','')
    add(panel,'p','Gate 7 remains open. Production capacity and costs are unmeasured.','alert warn')
    render(await request('overview'))
  }catch(error){if(token===session){panel.replaceChildren();warn(error)}}
  finally{$('exercise').disabled=false;$('rehearse').disabled=false}
}
$('compare').onclick=async()=>{
  const panel=$('comparison'),session=token
  const buttons=['compare','exercise','rehearse'].map($)
  for(const b of buttons)b.disabled=true
  panel.textContent='Running paired measurements and checking the return path…'
  try {
    const {plan,rows,cutover,assessment}=await request('readiness',{})
    panel.replaceChildren()
    add(panel,'h3',assessment.decision+' · Gate 8 open','alert warn')
    const grid=add(panel,'div','','metrics')
    for(const [name,value] of [['Trial pairs',rows.length],['Revisions verified',cutover.verified],['Pages checked',cutover.pages]]) {
      const card=add(grid,'div','','card')
      add(card,'small',name)
      add(card,'b',String(value))
    }
    item(panel,'Working repository','Verified versions, pinned links, access and checkout','Local only','')
    item(panel,'Statement archive','Reprints, first pages, retention and restore','Local only','')
    item(panel,'Writing authority','Source restored · generation '+cutover.finalGeneration,'Reconciled','good')
    const timeline=add(panel,'details','')
    add(timeline,'summary','Switch and reversal')
    const steps=add(timeline,'ol','')
    for(const step of cutover.timeline)add(steps,'li',step.step+' · '+step.ms.toFixed(1)+' ms')
    add(timeline,'p',cutover.forward.replayed+' changes forward · '+cutover.reverse.replayed+' changes back · '+cutover.missing+' missing · '+cutover.duplicate+' duplicates')
    const proof=add(panel,'details','')
    add(proof,'summary','Compare a restored statement')
    const tools=add(proof,'div','','tools')
    const label=add(tools,'label','Page ')
    const page=add(label,'select','')
    for(let i=1;i<=3;i++)page.add(new Option(String(i),String(i)))
    const copies=add(proof,'div','','proof')
    function comparePage() {
      copies.replaceChildren()
      for(const [title,lines] of [['Issued reference',cutover.proof.issued],['Restored reprint',cutover.proof.restored]]) {
        const col=add(copies,'div','')
        add(col,'h3',title)
        add(col,'pre',lines[Number(page.value)-1])
      }
    }
    page.onchange=comparePage
    comparePage()
    const measurements=add(panel,'details','')
    add(measurements,'summary','Paired measurements')
    add(measurements,'p','Same software in both arms. Differences reflect run variation. Generative AI was off.')
    for(const {mode,metrics} of assessment.strata) {
      add(measurements,'h3',mode==='fresh'?'Fresh fixtures':'Warmed fixtures')
      for(const [metric,name] of [['readP99','Verified read p99'],['recoveryMs','Recovery'],['statementsPerHour','Statement rate'],['pageP99','First page p99']]) {
        const m=metrics[metric]
        item(measurements,name,'Lower 95% bound '+(m.lower95*100).toFixed(1)+'% · target '+(m.required*100)+'%','Control only','')
      }
    }
    add(measurements,'code','Plan SHA-256 '+plan.hash)
    const gaps=add(panel,'details','')
    add(gaps,'summary','Evidence still needed')
    const list=add(gaps,'ul','')
    for(const reason of assessment.missing)add(list,'li',reason)
    render(await request('overview'))
  }catch(error){if(session===token){panel.replaceChildren();warn(error)}}
  finally{for(const b of buttons)b.disabled=false}
}
async function localTest(action,panel,display) {
  const session=token
  const buttons=['sampleA','sampleB','checkSource','compare','exercise','rehearse','dataset','withdrawal','evaluation'].map($)
  for(const b of buttons)b.disabled=true
  panel.textContent='Verifying synthetic records…'
  try {
    const result=await request(action,{})
    panel.replaceChildren()
    display(panel,result)
    render(await request('overview'))
  }catch(error){if(session===token){panel.replaceChildren();warn(error)}}
  finally{for(const b of buttons)b.disabled=false}
}
const format=n=>n.toLocaleString('en-AU')
function displayLearning(panel,r) {
  if(r.job) {
    item(panel,'Permission register',r.development+' development · '+r.evaluation+' evaluation · separate families',
      r.reproduced?'Reproduced':'Mismatch',r.reproduced?'good':'warn')
    item(panel,'Permitted use',r.scope.purpose+' · '+r.scope.audience+' · expires '+new Date(r.expires).toISOString().slice(0,10),
      r.job.processed+' checked','good')
    add(panel,'code','Manifest SHA-256 · '+r.root)
  } else if(r.after) {
    item(panel,'Withdrawal after '+r.before.processed+' examples',r.after.events.slice(1).join(' → '),r.after.state,'warn')
    item(panel,'Clean rebuild',r.remaining+' permitted examples · '+r.after.staged+' staged · '+r.after.active+' active','Excluded','good')
    add(panel,'code','New manifest SHA-256 · '+r.rebuildRoot)
  } else {
    const c=r.comparison
    for(const [name,g] of Object.entries(c.groups))
      item(panel,name,'Base '+g.base+'/'+g.n+' correct', 'Trial '+g.candidate+'/'+g.n,g.candidate>=g.base?'good':'warn')
    add(panel,'p','Modelled review time · '+c.baseSeconds+' s → '+c.trialSeconds+' s. Scenario estimates only. '+c.tokens+' / '+c.limit.tokens+' input tokens.')
    item(panel,'Unsafe trial',r.unsafe.disclosures+' disclosures · '+r.unsafe.badCitations+' incorrect citations',r.unsafe.decision,'warn')
    add(panel,'div',c.decision+' · Promotion disabled. Human timing, privacy review and owner signatures are outstanding.','alert warn')
  }
}
for(const action of ['dataset','withdrawal','evaluation'])
  $(action).onclick=()=>localTest(action,$('learningResult'),displayLearning)
function displaySample(panel,r) {
  const {plan,totals,shards,recovery,movement}=r
  add(panel,'h3','9'+plan.id+' · Verified local inventory')
  const grid=add(panel,'div','','metrics')
  for(const [name,n] of [['Documents',totals.documents],['Revisions',totals.revisions],['Restored',recovery.verified]]) {
    const card=add(grid,'div','','card')
    add(card,'small',name)
    add(card,'b',format(n))
  }
  add(panel,'p',format(totals.bytes)+' original bytes · '+format(totals.diskBytes)+' bytes on disk')
  for(const s of shards) {
    const line=add(panel,'div','','cellrow')
    add(line,'small','Store '+(s.shard+1))
    const bar=add(line,'meter','')
    bar.max=Math.max(...shards.map(x=>x.bytes))
    bar.value=s.bytes
    bar.setAttribute('aria-label','Original bytes in store '+(s.shard+1))
    add(line,'strong',format(s.bytes))
  }
  item(panel,'Recovery',recovery.historicalChecks+' historical checks · '+r.denied+' access denials',recovery.restoreMs.toFixed(1)+' ms','good')
  if(movement)item(panel,'After move and export',movement.verified+' revisions · '+movement.reprints+' reprints · '+movement.pages+' pages','Verified','good')
  const details=add(panel,'details','')
  add(details,'summary','Inspect signed inventory and reads')
  for(const m of r.signed.value.receipts)add(details,'code','Store '+(m.shard+1)+' · SHA-256 '+m.root)
  for(const c of r.cohorts)item(details,c.tenant,c.verified+' verified reads','p99 '+c.p99ms.toFixed(2)+' ms','')
  const projection=add(panel,'div','','alert warn')
  add(projection,'h3','Projection only · '+format(plan.target)+' documents')
  add(projection,'p',plan.projection.retainedPB+' PB assumed · '+r.route.slots+' modelled cells · Gate 9'+plan.id+' '+plan.gate)
  add(projection,'p',plan.required.join(' · '))
}
for(const id of ['A','B'])$('sample'+id).onclick=()=>localTest('campaign'+id,$('sampleResults'),displaySample)
$('checkSource').onclick=()=>localTest('noticeProof',$('sourceResult'),(panel,r)=>{
  const canvas=add(panel,'canvas','')
  canvas.width=145
  canvas.height=15
  canvas.setAttribute('aria-label','Notice crop with a fully hidden first digit')
  const ctx=canvas.getContext('2d'),data=atob(r.image)
  ctx.fillStyle='white'
  ctx.fillRect(0,0,145,15)
  ctx.fillStyle='#133336'
  for(let y=0;y<15;y++)for(let x=0;x<145;x++)
    if(data.charCodeAt((60+y)*252+77+x))ctx.fillRect(x,y,1,1)
  item(panel,'Image alone',r.without.raw,'Unresolved','warn')
  item(panel,'Signed native record',r.withSource.source,'Review required','')
  item(panel,'Wrong revision',r.mismatched.state,'Rejected','warn')
  add(panel,'code','Original SHA-256 '+r.without.pageHash)
  add(panel,'p','One image. No recapture or automatic confirmation. Source evidence is excluded from OCR accuracy.')
})
$('grant').onclick=async()=>{
  try {
    const {key}=await request('delegate',{})
    $('grantStatus').textContent='Use this temporary bearer value only with '+location.origin+'/mcp. Keep it out of logs and files.'
    add($('grantStatus'),'code',key)
  }catch(error){warn(error)}
}
$('revoke').onclick=async()=>{
  try {await request('revoke',{}); $('grantStatus').textContent='Access revoked.'}catch(error){warn(error)}
}
