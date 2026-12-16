// A word immediately following a recipient, location or reference cue could
// be a proper noun even in all-lowercase writing. Require the other reader
// to independently show the same cue and spelling in that position.
const cues=new Set('to from by for at via dear mr mrs ms dr attention ref reference name account holder recipient beneficiary payee customer client agent officer branch signed contact notify ask call'.split(' '))
export const recipientCue=word=>cues.has(word)
export function protectRecipient({value,readings,decoding}) {
  if(!decoding?.edits.length || decoding.withheld)return {value,readings,decoding}
  const raw=readings['PP-OCRv6'],words=raw.split(' ')
  const other=readings['TrOCR base'].toLowerCase().match(/[a-z]+/g)??[]
  for(const {index,to} of decoding.edits) {
    const prior=words[index-1]
    if(!recipientCue(prior))continue
    if(other.length===words.length && other[index-1]===prior && other[index]===to)continue
    return {value:raw,readings,decoding:{...decoding,edits:[],withheld:{reason:'possible name',proposal:value}}}
  }
  return {value,readings,decoding}
}
