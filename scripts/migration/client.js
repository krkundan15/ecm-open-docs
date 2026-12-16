const $=id=>document.getElementById(id)
const steps={
  mapping:['Map source groups','Two groups already have destination roles. Choose a role for Legal before copying. The preview leaves the source and staging records unchanged.','Preview transfer'],
  interrupt:['Ready to copy','All group mappings resolve. This exercise stops the files partition after the three agreement versions have been saved.','Copy and simulate interruption'],
  restart:['Copy interrupted','The files partition failed. Restart from the last checkpoint and check the source again. The exercise will remove Operations access to agreement version 3.','Restart and check changes'],
  approve:['Review a permission change','The transfer is paused. Only Legal may read AGR-204 version 3 after the change. Approve this exact difference to resume and reopen the signed export in an empty database.','Approve change and resume'],
  switch:['Copy reconciled','The reopened copy matches the signed source. Switch reads to the copy and compare both historical references with their original bytes.','Verify destination reads'],
  reverse:['Both references match','The reopened copy served both historical references. Return reads to the original repository and verify them again.','Return reads to source'],
  complete:['Original route restored','Both historical references still resolve to the original bytes. The source database is unchanged.']
}
function add(parent,tag,value,cls) {
  const el=document.createElement(tag)
  el.textContent=value
  if (cls) el.className=cls
  parent.append(el)
  return el
}
function render({step,preview,status,report,copy,exportId,evidence}) {
  const [title,description,button]=steps[step]
  const number=Object.keys(steps).indexOf(step)+1
  $('stage').textContent='Step '+number+' of 7'
  $('task').textContent=title
  $('description').textContent=description
  $('editor').hidden=step!=='mapping'
  $('route').textContent=status.route==='source'?'Reading from source':'Reading from destination'
  for (const name of ['source','destination']) $(name).classList.toggle('live',status.route===name)
  $('progress').max=preview.records
  $('progress').value=status.checkpoints
  $('checkpoint').textContent=status.checkpoints+' of '+preview.records+' saved'
  $('target').textContent=report?'Verified read-only copy':status.quarantine?'Quarantined':'Read-only staging'
  $('inventory').replaceChildren()
  for (const [key,label] of Object.entries({records:'Records',bytes:'Original bytes',links:'Pinned links',members:'Statement members',pages:'Statement pages',heldRecords:'Records on hold'})) {
    const line=add($('inventory'),'div','')
    add(line,'dt',label)
    add(line,'dd',preview[key])
  }
  $('watermark').textContent=preview.watermark
  const details=$('details')
  details.replaceChildren()
  function row(label,value) {
    const line=add(details,'div','','row')
    add(line,'span',label)
    add(line,'b',value)
  }
  if (status.quarantine) add(details,'div',status.quarantine,'alert')
  if (step==='interrupt') row('Unresolved groups',preview.unresolved.length)
  if (step==='approve') {
    const change=preview.access[0]
    row('Historical reference',change.ref)
    row('Before',change.from.join(', '))
    row('After',change.to.join(', ') || 'Access removed')
  }
  if (report) {
    row('Reused / written',copy.reused+' / '+copy.copied)
    row('Differences',report.differences)
  }
  if (evidence) {
    row('AGR-204 · version 3',evidence.agreement?'Verified':'Failed')
    row('S-018 · page 2',evidence.statement?'Verified':'Failed')
  }
  if (exportId) add(details,'code','.local/phase3/'+exportId+'/')
  $('error').textContent=''
  $('next').hidden=!button
  $('next').textContent=button || ''
  $('next').disabled=false
  $('next').onclick=async event=>{
    if (event.detail>1) return
    $('next').disabled=true
    try {
      if (step==='mapping' && !$('legal').value) {
        $('error').textContent='Select a destination role for Legal.'
        $('next').disabled=false
        return
      }
      render(await window.transfer(step,step==='mapping'?$('legal').value:preview.review))
    } catch (error) {
      $('error').textContent=error.message
    }
  }
  document.body.dataset.step=step
}
if (window.transfer) window.transfer('state').then(render)
