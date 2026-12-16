const $=id=>document.getElementById(id)
let current,ticket,busy=false
async function post(action,data) {
  const response=await fetch('/api/renewal-ui/'+action,{method:'POST',headers:{'Content-Type':'application/json','X-ContentDesk':'review'},body:JSON.stringify(data)})
  const result=await response.json()
  if(!response.ok)throw Error(result.error)
  return result
}
function reset(){
  current=undefined
  ticket=undefined
  for(const id of ['open','approval','details','page'])$(id).hidden=true
  for(const id of ['error','warning','answer','identity','page','cases'])$(id).replaceChildren()
  $('state').textContent='Ready'
  $('version').textContent='Awaiting selection'
  $('hint').hidden=false
  $('confirm').reset()
}
async function run(work) {
  if(busy)return
  busy=true
  try{await work()}
  catch(error){reset();$('error').textContent=error.message}
  finally{busy=false}
}
function show(record){
  reset()
  current=record
  const c=record.citation
  $('agreement').textContent=record.id
  $('state').textContent=record.review?.state??'Manual review'
  $('guide').textContent=record.manual?record.reason:record.review.state==='Published'?
    'Recorded once in the local outbox. No external update was sent.':record.review.state==='Confirmed'?
    'Check the evidence again before publishing.':'Verify all conditions before confirming.'
  $('answer').textContent=record.answer??'No verified answer. Inspect the source.'
  $('open').textContent='Open v'+c.version+' · page '+c.page+' · clause '+c.clause
  $('open').hidden=$('details').hidden=false
  $('identity').textContent=record.evidenceId+' / '+c.sha256
  $('open').focus()
}
$('search').onsubmit=e=>{
  e.preventDefault()
  run(async()=>{
    const id=$('agreement').textContent
    reset()
    show(await post('ask',{id,question:$('question').value}))
  })
}
$('open').onclick=()=>run(async()=>{
  const {id,version,evidenceId,manual}=current
  const evidence=await post(manual?'cite':'open',{id,version,evidenceId})
  if(!manual && evidence.revision!==current.revision)throw Error('The review changed. Ask again.')
  ticket=evidence.ticket
  const [start,end]=evidence.citation.span
  const page=$('page')
  page.replaceChildren()
  for(const [tag,text] of [['p',evidence.pageText.slice(0,start)],['mark',evidence.pageText.slice(start,end)],['p',evidence.pageText.slice(end)]]) {
    const line=document.createElement(tag)
    line.textContent=text
    page.append(line)
  }
  $('hint').hidden=true
  $('version').textContent='Version '+version+' · page 4'
  $('warning').textContent='The margin initials are unclear. Verify them before confirming the clause.'
  page.hidden=false
  const state=evidence.review.state
  $('approval').hidden=manual||!evidence.fact||state==='Published'
  $('confirm').hidden=state!=='Proposed'
  $('publish').hidden=state!=='Confirmed'
  $('heading').focus()
})
function decide(action,extra={}) {
  return run(async()=>show(await post(action,{id:current.id,revision:current.revision,ticket,...extra})))
}
$('confirm').onsubmit=e=>{e.preventDefault();decide('confirm',{initials:$('initials').checked,reason:$('reason').value})}
$('publish').onclick=()=>decide('publish')
$('load').onclick=()=>run(async()=>{
  reset()
  const ids=$('ids').value.split(',').map(id=>id.trim())
  for(const record of await post('batch',{ids})) {
    const button=document.createElement('button')
    button.disabled=!!record.unavailable
    button.textContent=record.unavailable?'Agreement unavailable':record.id+' · '+record.answer+' · '+record.review.state
    button.dataset.record=JSON.stringify(record)
    button.onclick=()=>show(record)
    $('cases').append(button)
  }
})
window.addEventListener('pagehide',reset)
