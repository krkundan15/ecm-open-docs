import profile from './pen-profile.json' with {type:'json'}
import {align,describe} from './pen.js'
import {recipientCue} from './recipient.js'
import {digest} from '../documents.js'

export const profileHash=digest(JSON.stringify(profile))
if(profileHash!=='a3da568e3ba3c9b86fd859839f741f039fcacdd6d8549d1250fa57c02afa72ec')
  throw Error('Stroke profile checksum mismatch')

// Only compete with substitutions observed in earlier connected-pen readings.
// Unlike the dictionary, shape evidence can suggest an unfamiliar name.
const alternatives={e:'ec',n:'nr',r:'rv',l:'ld'}
const scales=[.9,1,1.1,1.22,1.35]
const rounded=n=>+n.toFixed(4)

function views(page,text) {
  const fits=[]
  for(const scale of scales) {
    const frames=describe(page,text.length,scale)
    if(!frames)return []
    const path=align(profile,frames,text,alternatives)
    if(path && path.cost/text.length<2.1)fits.push({...path,frames,scale})
  }
  // Reject lines that don't resemble the training style, including script fonts.
  fits.sort((a,b)=>a.cost-b.cost)
  return fits.filter(v=>v.cost<=fits[0].cost+.22*text.length)
}

// Compare the full aligned line with each word restored. On a close visual tie
// allow one further substitution only for a unique common spelling. Never use
// that expansion on a name or a recognised word.
function chooseWord(view,words,index,other,{known,common}) {
  const from=words[index],trial=view.text.split(' ')
  let to=trial[index]
  const name=recipientCue(words[index-1])
  if(from===to || from.length<3 || from.length>22 || other===from)return
  const cost=word=>{
    trial[index]=word
    return align(profile,view.frames,trial.join(' '))?.cost??Infinity
  }
  const before=cost(from)
  if(!Number.isFinite(before))return
  if(!name && !known.has(from) && !known.has(to)) {
    const options=[]
    for(let i=0;i<to.length;i++)if(to[i]===from[i] && alternatives[to[i]]) {
      const candidate=to.slice(0,i)+alternatives[to[i]][1]+to.slice(i+1)
      if(common.has(candidate) && cost(candidate)<=view.cost+.08)options.push(candidate)
    }
    if(options.length===1)to=options[0]
  }
  if(known.has(from) && other!==to)return
  const changes=[...from].filter((c,i)=>c!==to[i])
  if(changes.includes('l') && (name || !common.has(to)))return
  if(changes.length>2)return
  const gain=before-cost(to)
  const floor=changes.some(c=>c!=='e') ? .7 : (name || !known.has(to) ? .18 : .06)
  if(gain<floor)return
  return {index,from,to,name,gain:rounded(gain)}
}

export function readStrokes(page,previous,english) {
  const {value,decoding,readings}=previous
  const raw=readings['PP-OCRv6'],second=readings['TrOCR base']
  const result={...previous,decoding:{...decoding,profile:profileHash}}
  if(!raw || raw===second || !/^[a-z]+(?: [a-z]+)+$/.test(value) ||
    value.length>64 || !/[enrl]/.test(value))return result
  const words=value.split(' '),other=second.toLowerCase().match(/[a-z]+/g)??[]
  const withheld=decoding.withheld?.proposal.split(' ')
  const blocked=index=>decoding.edits.some(edit=>edit.index===index) ||
    (withheld && (recipientCue(words[index-1]) || words[index]===withheld[index]))
  if(!words.some((word,i)=>!blocked(i) && /[enrl]/.test(word)))return result

  // Secondary views may only resolve an unknown word to a common spelling.
  // Reserve names and changes to known words for the best-fitting view.
  let bestRank=-1
  for(const [rank,view] of views(page,value).entries()) {
    if(view.text===value)continue
    const edits=[],trial=words.slice()
    let priority=0
    for(let i=0;i<words.length;i++) {
      if(blocked(i))continue
      const check=other.length===words.length?other[i]:null
      const edit=chooseWord(view,words,i,check,english)
      if(!edit)continue
      const resolved=!edit.name && !english.known.has(edit.from) && english.common.has(edit.to)
      if((rank || view.cost/value.length>=1.85) && !resolved)continue
      edits.push(edit)
      trial[i]=edit.to
      priority+=resolved?(check===edit.to?3:2):1
    }
    if(!edits.length || edits.length>2 || priority<=bestRank)continue
    const proposed=trial.join(' ')
    const original=align(profile,view.frames,value),revised=align(profile,view.frames,proposed)
    if(!original || !revised || revised.cost>=original.cost)continue
    bestRank=priority
    result.value=proposed
    result.decoding.stroke={before:value,edits,scale:view.scale,loss:rounded(revised.cost/value.length)}
  }
  return result
}
