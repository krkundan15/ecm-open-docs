import assert from 'node:assert/strict'

import { normalise, proposal } from './guard.mjs'
const ratio = (n,d) => d ? Math.round(10000*n/d)/10000 : null
export function distance(expected,observed) {
  const b=[...observed]
  let prev=Array.from({length:b.length+1},(_,i)=>i)
  for (const x of expected) {
    const curr=[prev[0]+1]
    for (let j=0;j<b.length;j++) curr.push(Math.min(curr[j]+1,prev[j+1]+1,prev[j]+Number(x!==b[j])))
    prev=curr
  }
  return prev.at(-1)
}

export function score(labels,results) {
  const all = new Map(results.map(row=>[row.id,row]))
  assert.equal(all.size,results.length)
  assert.equal(all.size,labels.length)
  assert.equal(new Set(labels.map(row=>row.id)).size,labels.length)
  const groups={}
  for (const {id,kind,truth,sha256,family} of labels) {
    const row=all.get(id)
    assert.equal(row?.sha256,sha256,'Missing or mismatched crop '+id)
    const ref=normalise(truth)
    const names=[kind]
    if (['clean','scan','blank'].includes(kind)) names.push('print',family)
    else names.push('proxy')
    if (['clean','scan'].includes(kind)) names.push('printedValues')
    for (const name of names) {
      const group=groups[name]??={}
      for (const model of ['tess','paddle','trocr','agree','guard']) {
        const out = model==='guard' ? proposal(row)
          : model==='agree' ? (normalise(row.tess)===normalise(row.paddle) ? normalise(row.paddle) : null)
          : normalise(row[model])
        const counter=group[model]??={total:0,exact:0,expected:0,proposed:0,correct:0,missed:0,invented:0,abstained:0,edits:0,characters:0}
        counter.total++
        if (out===ref) counter.exact++
        if (out===null) counter.abstained++
        if (ref) counter.expected++
        if (out) counter.proposed++
        if (ref && ref===out) counter.correct++
        if (ref && !out) counter.missed++
        if (!ref && out) counter.invented++
        if (ref) {
          counter.edits+=distance(ref,out??'')
          counter.characters+=[...ref].length
        }
      }
    }
  }
  for (const group of Object.values(groups)) for (const m of Object.values(group)) {
    m.exactRate=ratio(m.exact,m.total)
    m.precision=ratio(m.correct,m.proposed)
    m.recall=ratio(m.correct,m.expected)
    m.coverage=ratio(m.proposed,m.total)
    m.cer=ratio(m.edits,m.characters)
  }
  return groups
}
