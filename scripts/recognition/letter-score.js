import {score} from './score.js'

// Minimum-edit alignment for the directional diagnostic only. Case differences
// still count in the strict line and character metrics. Resolve ties in favour
// of the diagonal, then deletion, then insertion.
export function confusions(truth,text) {
  const a=[...truth.toLowerCase()],b=[...text.toLowerCase()]
  const d=Array.from({length:a.length+1},(_,i)=>Uint16Array.from({length:b.length+1},(_,j)=>i+j))
  for(let i=1;i<=a.length;i++)for(let j=1;j<=b.length;j++)
    d[i][j]=Math.min(d[i-1][j-1]+Number(a[i-1]!==b[j-1]),d[i-1][j]+1,d[i][j-1]+1)
  let ce=0,ec=0,i=a.length,j=b.length
  while(i && j) {
    if(d[i][j]===d[i-1][j-1]+Number(a[i-1]!==b[j-1])) {
      if(a[i-1]==='c' && b[j-1]==='e')ce++
      if(a[i-1]==='e' && b[j-1]==='c')ec++
      i--
      j--
    }else if(d[i][j]===d[i-1][j]+1)i--
    else j--
  }
  return {ce,ec}
}

export function linesOf(page) {
  return page.rows.map((truth,i)=>{
    const fields=page.fields.filter(({box})=>Math.floor((box[1]+box[3]/2)*page.rows.length/page.height)===i)
    const values=key=>fields.map(f=>f[key]).filter(Boolean)
    const old=values('baseline'),now=values('value')
    const exact=parts=>truth?parts.length===1 && parts[0]===truth:parts.length===0
    const status=exact(old)?(exact(now)?'Correct':'Regressed'):(exact(now)?'Fixed':'Unresolved')
    return {truth,i,fields,from:old.join(' '),to:now.join(' '),status}
  })
}

export function compare(pages) {
  const before=score(pages,'baseline'),after=score(pages)
  const stats={before,after,c:0,e:0,fixed:0,regressed:0,unresolved:0,changed:0}
  for(const s of [before,after])Object.assign(s,{ce:0,ec:0})
  for(const page of pages)for(const {truth,from,to,status} of linesOf(page)) {
    if(status!=='Correct')stats[status.toLowerCase()]++
    if(from!==to)stats.changed++
    stats.c+=truth.match(/c/gi)?.length??0
    stats.e+=truth.match(/e/gi)?.length??0
    for(const [s,output] of [[before,from],[after,to]]) {
      const {ce,ec}=confusions(truth,output)
      s.ce+=ce
      s.ec+=ec
    }
  }
  return stats
}
