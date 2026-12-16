function distance(a,b) {
  let prev=Array.from({length:b.length+1},(_,i)=>i)
  for(const c of a) {
    const row=[prev[0]+1]
    for(let j=1;j<=b.length;j++)
      row.push(Math.min(prev[j]+1,row[j-1]+1,prev[j-1]+Number(c!==b[j-1])))
    prev=row
  }
  return prev[b.length]
}
export function score(records,reader='proposed') {
  let count=0,present=0,correct=0,proposed=0,missed=0,invented=0,extra=0,edits=0,chars=0,exact=0
  for(const {fields,rows,height,width,columns=1} of records) {
    // Associate by box centre only. No choice based on the label or on edit distance.
    const slots=rows.map(()=>[])
    for(const f of fields) {
      const value=reader==='proposed'?f.value:reader==='baseline'?f.baseline:
        reader==='agreement'?(f.agreement?f.value:''):f.readings[reader]
      if(!value)continue
      const column=columns===1?0:Math.floor((f.box[0]+f.box[2]/2)*columns/width)
      const index=Math.floor((f.box[1]+f.box[3]/2)*rows.length/(height*columns))*columns+column
      slots[index].push(value)
      proposed++
    }
    rows.forEach((truth,i)=>{
      const values=slots[i],prediction=values.join(' ')
      count++
      if(values.length>1)extra+=values.length-1
      if(!truth) {
        if(!values.length)exact++
        invented+=values.length
        return
      }
      present++;chars+=truth.length
      if(!values.length)missed++
      if(values.length===1 && prediction===truth){correct++; exact++}
      edits+=distance(truth,prediction)
    })
  }
  return {count,present,proposed,correct,exact,missed,invented,extra,edits,chars,
    precision:proposed?correct/proposed:null,recall:present?correct/present:null,cer:chars?edits/chars:null}
}
export function summarise(records) {
  const keys=new Set(records.flatMap(r=>r.fields.flatMap(f=>Object.keys(f.readings))))
  return Object.fromEntries(['proposed','agreement',...keys].map(key=>[key,score(records,key)]))
}
