const $=id=>document.getElementById(id)
let view,index=0
function draw(image=view.image,data=view.data,field=view.fields[index],retry=false) {
  const canvas=$('scan')
  const target=retry?document.createElement('canvas'):canvas
  const ctx=target.getContext('2d')
  target.width=image.width
  target.height=image.height
  const pixels=ctx.createImageData(target.width,target.height)
  const bitmap=atob(data)
  for(let i=0;i<bitmap.length;i++) {
    const ink=bitmap.charCodeAt(i)===1
    pixels.data.set(ink?[13,47,51,255]:[255,255,255,255],i*4)
  }
  ctx.putImageData(pixels,0,0)
  const pts=field.polygon
  const x=Math.min(...pts.map(p=>p[0])), y=Math.min(...pts.map(p=>p[1]))
  const w=Math.max(...pts.map(p=>p[0]))-x+1,h=Math.max(...pts.map(p=>p[1]))-y+1
  const crop=$(retry?'second':'crop')
  crop.width=image.rotation%2?h:w
  crop.height=image.rotation%2?w:h
  const region=crop.getContext('2d')
  region.translate(crop.width/2,crop.height/2)
  region.rotate(-image.rotation*Math.PI/2)
  region.drawImage(target,x,y,w,h,-w/2,-h/2,w,h)
  if(retry)return
  $('rescan').hidden=!view.retry || index!==0
  if(!$('rescan').hidden) {
    const r=view.retry
    draw(r.image,r.data,r.retry,true)
    $('candidate').textContent=r.recovered?'Candidate from second capture · '+r.value:'Unresolved or conflicting evidence. Check manually.'
    $('retryHash').textContent='Second capture SHA-256 '+r.secondHash
  }
  ctx.strokeStyle='#c77200'
  ctx.fillStyle='#ffa80029'
  ctx.beginPath()
  pts.forEach(([x,y])=>ctx.lineTo(x,y))
  ctx.closePath()
  ctx.fill()
  ctx.stroke()
  $('region').textContent=field.label+' · original pixels'
  $('orientation').textContent=image.rotation*90+'° · skew '+image.skew
  $('anchor').textContent=view.id+' / v'+view.version+' / page '+view.page+' / '+JSON.stringify(pts)
  $('checksum').textContent='SHA-256 '+view.sha256
}
function select(i) {
  index=i
  draw()
  $('fields').replaceChildren()
  view.fields.forEach((field,j)=>{
    const button=document.createElement('button')
    button.setAttribute('aria-pressed',String(j===index))
    const value=document.createElement('b')
    value.textContent=field.label+' · '+(field.confirmation?.value || field.value || '—')
    const detail=document.createElement('small')
    detail.textContent=field.confirmation?'Manually reviewed':!view.layer?'Manual entry':
      field.state+' · '+Math.round(field.confidence*100)+'% similarity'+(field.requiresReview?' · Review required':'')
    button.append(value,detail)
    button.onclick=()=>select(j)
    $('fields').append(button)
  })
  const selected=view.fields[index]
  const loss=selected.occlusions?.find(c=>c.total)
  $('loss').textContent=loss?'Digit '+(loss.position+1)+' is fully covered. All 35 pixels are black. Check an authoritative source before recording a value.':''
  const support=selected.evidence?.[0]
  const visible=support?.visibleColumns?support.visibleColumns+' of 5 columns':support?.visibleRows+' of 7 rows'
  $('support').textContent=support?visible+' visible · '+support.compatible+
    ' compatible digit'+(support.compatible===1?'':'s')+' in the two-digit notice range. '+(support.compatible===1?'Review the original before use.':'No automatic selection.'):''
  $('valueLabel').textContent='Reviewed '+selected.label.toLowerCase()
  $('value').value=selected.confirmation?.value??(loss?'':selected.value??'')
  $('reason').value=''
}
function render() {
  $('work').hidden=false
  $('layer').replaceChildren(...view.history.map(n=>new Option('#'+n,String(n))))
  if(!view.history.length)$('layer').add(new Option('Manual',''))
  $('layer').value=view.layer??''
  $('run').disabled=!view.enabled
  $('run').textContent=view.layer?'Reprocess page':'Recognise page'
  $('source').textContent='Verified · v'+view.version+' · page '+view.page
  $('engine').textContent=view.engine?view.engine+' · '+view.language:'Manual'
  $('samePage').textContent=!view.samePage?'':view.samePage.value?
    'Single scan · '+view.samePage.value+'. Verify the printed words against the visible digits.':
    'The two printed fields cannot be reconciled. Check the source manually.'
  $('notice').textContent=!view.enabled?'Recognition is disabled. Check the original and record a manual review.':
    view.samePage?.conflict?'Printed digits and words disagree.':
    view.conflict?'The handwritten amendment differs from the printed notice. Confirm both against the original.':
    view.partial?'Partial coverage. Inspect missing or uncertain fields.':view.layer?'Confirm handwritten values against the original.':'Run recognition or enter a manual observation.'
  $('notes').replaceChildren()
  for(const note of view.corrections) {
    const line=document.createElement('p')
    line.textContent=view.fields[note.field].label+' · '+note.value+' · '+note.reason+' · '+note.actor+' · '+(note.layer?'#'+note.layer:'Manual')
    $('notes').append(line)
  }
  if(!view.corrections.length)$('notes').textContent='No notes on this page.'
  $('save').disabled=!!view.layer && view.layer!==view.history[0]
  select(index)
}
async function load(action='',payload) {
  for(const id of ['page','version','layer','run','save']) $(id).disabled=true
  $('work').inert=true
  $('work').hidden=true
  $('error').textContent=''
  try {
    const query=new URLSearchParams({version:$('version').value,page:$('page').value})
    if(action!=='/run' && $('layer').value) query.set('layer',$('layer').value)
    const response=await fetch('/api/evidence'+action+'?'+query,{method:action?'POST':'GET',
      headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)})
    const data=await response.json()
    if(!response.ok)throw Error(data.error)
    view=data
    render()
  }catch(error){$('error').textContent=error.message}
  finally{
    $('work').inert=false
    for(const id of ['page','version','layer']) $(id).disabled=false
  }
}
$('version').onchange=$('page').onchange=()=>{index=0;$('layer').replaceChildren();load()}
$('layer').onchange=()=>load()
$('run').onclick=()=>load('/run')
$('note').onsubmit=event=>{
  event.preventDefault()
  if(index===0 && $('value').value.includes('?')) {
    $('error').textContent='Unresolved notice. Verify against an authoritative source before recording a value.'
    return
  }
  load('/note',{expected:view.key,field:index,layer:view.layer,value:$('value').value,reason:$('reason').value})
}
load()
