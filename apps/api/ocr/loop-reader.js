import profile from './loop-profile.json' with {type:'json'}
import {letterViews,margin} from './loops.js'
import {recipientCue} from './recipient.js'
import {digest} from '../documents.js'

export const loopHash=digest(JSON.stringify(profile))
if(loopHash!=='16e6321fddd4d54f3901adce328056f6d3ec8c28bd306c2abeea0b11554e2c49')
  throw Error('Letter classifier checksum mismatch')

// Positive margins favour the first letter of each class. Multiple scales
// are correlated observations of one crop, not independent probabilities.
export function evidence(scores,from) {
  const support=scores.map(s=>from==='c'?-s:s).sort((a,b)=>a-b)
  if(support.length<2 || !support.every(Number.isFinite))return
  const n=support.length,mid=Math.floor(n/2)
  const median=(support[mid]+support[Math.floor((n-1)/2)])/2
  const votes=support.filter(s=>s>0).length
  if(votes*4<3*n || median<.5)return
  return {votes,median:+median.toFixed(4)}
}

const pairs={e:['ce','c'],c:['ce','e'],n:['rnm','r'],m:['rnm','r'],a:['oa','o']}

// Repeated c/e strokes can be ambiguous outside the closest profile. Consider
// only unique same-length completions in ordinary English context. Require
// TrOCR support or a plausible local alternative for every changed position.
export function repeatedWord(from,start,views,other,{known,common}) {
  if(known.has(from) || !/(cc|ee)/.test(from) || !/^[a-z]{5,22}$/.test(from))return
  const positions=[...from].flatMap((c,i)=>/[ce]/.test(c)?[i]:[])
  if(positions.length>7)return
  const choices=[]
  for(let mask=1;mask<1<<positions.length;mask++) {
    const pick=positions.filter((_,i)=>mask&(1<<i))
    if(pick.length>3 || !pick.some(i=>from[i]===from[i-1] || from[i]===from[i+1]))continue
    const chars=[...from]
    for(const i of pick)chars[i]=from[i]==='c'?'e':'c'
    const to=chars.join('')
    if(common.has(to))choices.push({to,pick})
  }
  if(choices.length!==1)return
  const [{to,pick}]=choices
  const letters=pick.map(at=>{
    const scores=profile.models.flatMap(m=>views.map(v=>margin(m.ce,v.patches[start+at])))
    const support=Math.max(...scores.map(s=>from[at]==='e'?s:-s))
    return {at,replacement:to[at],support:+support.toFixed(4)}
  })
  if(other!==to && (views.length<2 || letters.some(l=>l.support< -1)))return
  return {from,to,name:false,letters,reason:other===to?'second reader':'repeated letters'}
}

function propose(from,start,views,other,name,{known,common}) {
  const changes=[]
  for(const [i,c] of [...from].entries()) {
    if(!pairs[c])continue
    const [group,replacement]=pairs[c]
    const check=evidence(views.map(v=>margin(profile.models[v.id][group],v.patches[start+i])),c)
    if(!check || (group!=='ce' && check.median<2.2))continue
    changes.push({at:i,replacement,...check})
  }
  if(!changes.length || changes.length>3)return
  const word=from.toLowerCase(),recognised=known.has(word)
  const choices=[]
  for(let mask=1;mask<1<<changes.length;mask++) {
    const letters=changes.filter((_,i)=>mask&(1<<i))
    if(letters.length>2)continue
    const chars=[...from]
    for(const l of letters)chars[l.at]=l.replacement
    const to=chars.join(''),candidate=to.toLowerCase()
    const corroborated=other===candidate
    const ordinary=!name && common.has(candidate)
    // A dictionary can disambiguate running text. A possible name must be
    // supported by the whole visual proposal, with no dictionary expansion.
    if(!ordinary && !corroborated && letters.length!==changes.length)continue
    if(recognised && !known.has(candidate) && !corroborated)continue
    if(!corroborated && letters.some(l=>from[l.at]==='c' && (views[0].cost>1.1 || l.median<1.1)))continue
    if(!ordinary && !corroborated && (views[0].cost>1.65 ||
        letters.some(l=>l.median<.7 || (l.median<1.4 && l.votes!==views.length))))continue
    if(recognised && !corroborated && letters.some(l=>l.median<.85))continue
    if(other===word && !ordinary && !letters.every(l=>l.median>=1.5))continue
    choices.push({to,letters,rank:corroborated?3:ordinary?2:1})
  }
  choices.sort((a,b)=>b.rank-a.rank)
  if(!choices.length || choices[0].rank===choices[1]?.rank)return
  const {to,letters}=choices[0]
  return {from,to,name:name || !common.has(to.toLowerCase()),letters}
}

export function readLoops(page,previous,english) {
  const {value,decoding,readings}=previous
  const result={...previous,decoding:{...decoding,loopProfile:loopHash}}
  if(!readings['PP-OCRv6'] || decoding.withheld || value.length>64 ||
    !/^[A-Za-z][a-z]*(?: [A-Za-z][a-z]*)*$/.test(value) || !/[cenma]/.test(value))return result
  const words=value.split(' '),lower=words.map(w=>w.toLowerCase())
  const second=readings['TrOCR base'].toLowerCase().match(/[a-z]+/g)??[]
  const eligible=lower.map(w=>w.length>=3 && w.length<=22 && /[cenma]/.test(w))
  if(!eligible.some(Boolean))return result
  const views=letterViews(page,value.toLowerCase(),profile.profiles)
  if(!views.length)return result
  const edits=[]
  let offset=0
  for(const [index,from] of words.entries()) {
    const start=offset
    offset+=from.length+1
    if(!eligible[index])continue
    const name=lower.length===1 || (lower.length===2 && !lower.some(w=>english.common.has(w))) ||
      lower[index]!==from || recipientCue(lower[index-1]) ||
      (index>=2 && recipientCue(lower[index-2]) && !english.common.has(lower[index-1]))
    const other=second.length===words.length?second[index]:null
    let edit=views.length>=2 && views[0].cost<=1.85?propose(from,start,views,other,name,english):null
    if(!name && (!edit || !english.known.has(edit.to)) && words.some((w,i)=>i!==index && english.common.has(w)))
      edit=repeatedWord(from,start,views,other,english)??edit
    if(edit)edits.push({index,...edit})
  }
  if(!edits.length || edits.length>2)return result
  for(const e of edits)words[e.index]=e.to
  result.value=words.join(' ')
  result.decoding.loop={before:value,edits,profile:views[0].id,scales:views.map(v=>v.scale)}
  return result
}
