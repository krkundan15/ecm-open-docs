import { digest, Problem } from './documents.js'

// A bounded monochrome form alphabet. Each row is a five-bit stroke mask.
// The slanted digits are a separate synthetic handwriting alphabet.
const print={
 A:[14,17,17,31,17,17,17],B:[30,17,17,30,17,17,30],C:[15,16,16,16,16,16,15],
 D:[30,17,17,17,17,17,30],E:[31,16,16,30,16,16,31],F:[31,16,16,30,16,16,16],
 G:[15,16,16,23,17,17,15],H:[17,17,17,31,17,17,17],I:[14,4,4,4,4,4,14],
 J:[7,2,2,2,2,18,12],K:[17,18,20,24,20,18,17],L:[16,16,16,16,16,16,31],
 M:[17,27,21,21,17,17,17],N:[17,25,21,19,17,17,17],O:[14,17,17,17,17,17,14],
 P:[30,17,17,30,16,16,16],Q:[14,17,17,17,21,18,13],R:[30,17,17,30,20,18,17],
 S:[15,16,16,14,1,1,30],T:[31,4,4,4,4,4,4],U:[17,17,17,17,17,17,14],
 V:[17,17,17,17,17,10,4],W:[17,17,17,21,21,21,10],X:[17,17,10,4,10,17,17],
 Y:[17,17,10,4,4,4,4],Z:[31,1,2,4,8,16,31],
 0:[14,17,19,21,25,17,14],1:[4,12,4,4,4,4,14],2:[14,17,1,2,4,8,31],
 3:[30,1,1,14,1,1,30],4:[2,6,10,18,31,2,2],5:[31,16,16,30,1,1,30],
 6:[14,16,16,30,17,17,14],7:[31,1,2,4,8,8,8],8:[14,17,17,14,17,17,14],
 9:[14,17,17,15,1,1,14], ' ':[0,0,0,0,0,0,0]
}
const ink={
 0:[6,9,9,17,18,18,12],1:[2,6,10,2,4,4,4],2:[6,9,1,2,4,8,30],
 3:[14,1,2,6,1,17,14],4:[2,10,18,20,31,4,4],5:[15,8,16,14,1,18,12],
 6:[6,8,16,30,17,18,12],7:[31,1,2,15,4,8,8],8:[6,9,10,12,18,17,14],
 9:[6,9,17,15,2,4,8],' ':print[' ']
}
export const width=252, height=176
const fields=[
  {label:'Notice',y:64,length:26},
  {label:'Amount',y:98,length:26},
  {label:'Amendment',y:132,length:8,hand:true}
]
const spelled={label:'Notice in words',y:161,length:25}
const label='IN WORDS'
const units=['','ONE','TWO','THREE','FOUR','FIVE','SIX','SEVEN','EIGHT','NINE']
const teens='TEN ELEVEN TWELVE THIRTEEN FOURTEEN FIFTEEN SIXTEEN SEVENTEEN EIGHTEEN NINETEEN'.split(' ')
const tens='TWENTY THIRTY FORTY FIFTY SIXTY SEVENTY EIGHTY NINETY'.split(' ')
export function daysInWords(n) {
  if(!Number.isInteger(n)||n<10||n>99)throw RangeError('Unsupported notice period')
  return (n<20?teens[n-10]:[tens[Math.floor(n/10)-2],units[n%10]].filter(Boolean).join(' '))+' DAYS'
}
const periods=new Map(Array.from({length:90},(_,i)=>[daysInWords(i+10),String(i+10)]))
function transform(rotation,skew,x,y) {
  x+=Math.floor(y/32)*skew
  return [[x,y],[height-1-y,x],[width-1-x,height-1-y],[y,width-1-x]][rotation]
}
function pixel(rotation,skew,x,y) {
  const [a,b]=transform(rotation,skew,x,y)
  return b*(rotation%2?height:width)+a
}

// Generator is used only for synthetic originals and the labelled benchmark.
// Encoded pages contain pixels only. Labels and transform parameters stay outside.
export function scan({notice='',amount='',hand='',rotation=0,skew=0,noise=0,damage=false,seed=0,words='',streak=[]}={}) {
  const raster=Buffer.alloc(width*height)
  function dot(x,y){raster[pixel(rotation,skew,x,y)]=1}
  function write(text,x,y,font=print) {
    for(const letter of text) {
      font[letter].forEach((row,j)=>{for(let i=0;i<5;i++) if(row&(16>>i))dot(x+i,y+j)})
      x+=6
    }
  }
  dot(1,1); dot(2,1); dot(1,2)
  dot(10,150)
  write('NORTHLINE   SERVICE AGREEMENT',15,15)
  write('SYNTHETIC   REVIEW COPY',15,33)
  if(words) {
    write(label,18,spelled.y)
    write(words,83,spelled.y)
  }
  for(const y of [51,85,119,153]) for(let x=12;x<=239;x++)dot(x,y)
  for(const x of [12,80,239]) for(let y=51;y<=153;y++)dot(x,y)
  fields.forEach(({label,y,hand:script},i)=>{
    write(label.toUpperCase(),18,y)
    write([notice,amount,hand][i],83,y,script?ink:print)
  })
  for(let i=0;i<noise;i++) {
    const x=83+((seed*13+i*29)%150), y=64+(i%3)*34+((seed+i)%7)
    raster[pixel(rotation,skew,x,y)]^=1
  }
  if(damage) for(let y=64;y<71;y++)for(let x=83;x<88;x++)dot(x,y)
  for(const row of streak) {
    if(!Number.isInteger(row)||row<0||row>6)throw RangeError('Invalid streak row')
    for(let x=82;x<=88;x++)dot(x,64+row)
  }
  return raster.toString('base64')
}

export function inspectPage(data) {
  if(typeof data!=='string' || data.length!==width*height*4/3) throw new Problem(422,'Invalid image.')
  const bytes=Buffer.from(data,'base64')
  if(bytes.length!==width*height || bytes.some(b=>b>1)) throw new Problem(422,'Invalid pixels.')
  const rotation=[0,1,2,3].find(r=>[[1,1],[2,1],[1,2]].every(([x,y])=>bytes[pixel(r,0,x,y)]))
  if(rotation===undefined) throw new Problem(422,'Orientation marker missing.')
  const skew=[0,1,-1].find(s=>bytes[pixel(rotation,s,10,150)])
  if(skew===undefined) throw new Problem(422,'Skew marker missing.')
  const hasWords=[...label].every((letter,i)=>print[letter].every((row,j)=>{
    for(let k=0;k<5;k++)if(bytes[pixel(rotation,skew,18+6*i+k,spelled.y+j)]!==((row>>(4-k))&1))return false
    return true
  }))
  const anchors=(hasWords?[...fields,spelled]:fields).map(({y,length,label,hand})=>{
    const end=83+length*6
    const polygon=[[82,y-2],[end,y-2],[end,y+9],[82,y+9]].map(([x,j])=>transform(rotation,skew,x,j))
    return {label,polygon,hand:!!hand}
  })
  return {rotation,skew,anchors,width:rotation%2?height:width,height:rotation%2?width:height,sha256:digest(bytes)}
}

function difference(a,b) {
  let bits=0
  for(let i=0;i<7;i++)for(let n=a[i]^b[i];n;n&=n-1)bits++
  return bits
}
export function recognise(data,{repairStreaks=true,repairBlocks=true,deepRepair=true,repairColumns=true}={}) {
  const {rotation,skew,anchors}=inspectPage(data)
  const bytes=Buffer.from(data,'base64')
  let text=''
  const results=anchors.map((_,index)=>{
    const {y,length,hand}=fields[index]??spelled
    const alphabet=Object.entries(hand?ink:print)
    let value='', worst=0
    const choices=[]
    const occlusions=[]
    const evidence=[]
    for(let i=0;i<length;i++) {
      const rows=[]
      for(let j=0;j<7;j++) {
        let row=0
        for(let k=0;k<5;k++)row=row*2+bytes[pixel(rotation,skew,83+i*6+k,y+j)]
        rows.push(row)
      }
      // No printed digit has two adjacent full-height strokes. For vertical
      // damage, require a unique match even allowing one stray visible pixel.
      // Keep full blackouts on the existing total-loss path.
      const columns=rows.reduce((bits,row)=>bits&row,31)
      if(repairColumns && index===0 && i<2 && [3,6,12,24].includes(columns)) {
        const visible=rows.map(row=>row&~columns)
        const ranking=Object.entries(print).filter(([c])=>/^[0-9]$/.test(c))
          .map(([c,pattern])=>[c,difference(visible,pattern.map(row=>row&~columns))])
        choices.push(ranking)
        const possible=ranking.filter(([,d])=>d<=1)
        const unique=possible.length===1 && possible[0][1]===0
        evidence.push({position:i,visibleColumns:3,compatible:possible.length})
        occlusions.push({position:i,columns:2,total:false})
        value+=unique?possible[0][0]:'?'
        worst=Math.max(worst,unique?2:35)
        continue
      }
      // A solid line extending through both inter-character gaps is foreign
      // ink. Match only the surviving rows of a numeric slot, never a total loss.
      const erased=new Set()
      if(repairStreaks && index===0 && i<2)rows.forEach((row,j)=>{
        if(row===31 && [82,88].every(x=>bytes[pixel(rotation,skew,x+i*6,y+j)]))erased.add(j)
      })
      const masks=[]
      if(repairBlocks && index===0 && i<2 && !erased.size) {
        // A printed digit can contain one solid row, never adjacent solid
        // rows. Ignore a contiguous blackout without assuming a digit value.
        rows.forEach((row,j)=>{
          if(row===31 && (rows[j-1]===31 || rows[j+1]===31))erased.add(j)
          if(row===31 && rows[j+1]===31)masks.push(new Set([j,j+1]))
        })
      }
      // A genuine horizontal stroke may touch the blackout. Compare both
      // possible placements and abstain if different digits tie.
      const adjacentStroke=masks.length===2 && erased.size===3
      const boundedBlock=masks.length>0 && erased.size<=3
      const deep=deepRepair && masks.length>=3 && erased.size===masks.length+1
      if(!adjacentStroke)masks.splice(0,masks.length,erased)
      if(erased.size)occlusions.push({position:i,rows:erased.size,total:erased.size===7})
      const ranking=erased.size ? Object.entries(print).filter(([c])=>/^[0-9]$/.test(c))
        .map(([c,pattern])=>[c,Math.min(...masks.map(mask=>difference(rows,pattern.map((r,j)=>mask.has(j)?rows[j]:r))))])
        .sort((a,b)=>a[1]-b[1]) :
        alphabet.map(([letter,pattern])=>[letter,difference(rows,pattern)]).sort((a,b)=>a[1]-b[1])
      choices.push(ranking)
      const [first,second]=ranking
      if(deep) {
        const remaining=7-erased.size
        // Within the supported two-digit period domain, retain every possible
        // reading within a one-pixel noise budget. Never use other form fields.
        const possible=ranking.filter(([,distance])=>distance<=1)
        const compatible=possible.filter(([c])=>i!==0 || c!=='0').length
        evidence.push({position:i,visibleRows:remaining,compatible})
        const supported=remaining>=2 && first[1]===0 && possible.length===1 && compatible===1
        value+=supported?first[0]:'?'
        worst=Math.max(worst,supported?2:35)
        continue
      }
      // For a bounded pair of rows allow a single surviving pixel error if
      // the closest digit is unique. Wider margin streaks need extra separation.
      const unsafeRepair=(erased.size>2 && !adjacentStroke) || first[1]>1 || (!boundedBlock && first[1]===1 && second[1]<=2)
      const uncertain=first[1]===second[1] || (erased.size ? unsafeRepair : first[1]>2)
      worst=Math.max(worst,uncertain?35:erased.size?2:first[1])
      value+=uncertain?'?':first[0]
    }
    // Break a single-pixel letter tie only when one supported form word fits.
    // Never complete a number, missing glyph or ambiguous word.
    if(!hand) value=value.replace(/[A-Z?]+/g,(word,start)=>{
      if(!/^[A-Z]*\?[A-Z]*$/.test(word) || word.length<3) return word
      const offset=word.indexOf('?')
      const candidates=choices[start+offset].filter(([,d])=>d===1).map(([letter])=>word.replace('?',letter))
      const terms=['DAY','DAYS','MONTH','MONTHS','BEFORE','AFTER','RENEWAL','EXPIRY','CENTS','DOLLARS','NOTICE','WEEKS']
      const supported=candidates.filter(c=>terms.includes(c))
      return supported.length===1?supported[0]:word
    })
    value=value.trimEnd()
    const start=text.length
    text+=value+'\n'
    const state=!value?'Absent':worst>1?'Uncertain':hand?'Confirm handwriting':'Matched'
    return {...anchors[index],value,span:[start,start+value.length],confidence:1-worst/35,state,occlusions,evidence}
  })
  const amendment=results[2].value
  const wording=results[3]
  let samePage
  if(wording) {
    const digits=periods.get(wording.value)
    const match=/^([0-9?]{2})( DAYS (?:BEFORE|AFTER) (?:RENEWAL|EXPIRY))$/.exec(results[0].value)
    const agrees=digits && match && [...match[1]].every((c,i)=>c==='?'||c===digits[i])
    const conflict=!!(digits && match && !agrees)
    const value=agrees && wording.confidence===1 && !amendment ? digits+match[2] : null
    samePage={value,conflict,requiresReview:true}
  }
  const conflict=!!samePage?.conflict || (!!amendment && !!results[0].value && amendment!==results[0].value.split(' ')[0])
  return {text,fields:results,conflict,samePage,partial:results.some(f=>f.state==='Uncertain'||f.state==='Absent'||f.confidence<1)}
}

// The caller resolves both captures from the same verified revision and page.
// Keep both readings. Accept no substitution for a visible conflicting character.
export function recaptureNotice(primary,second) {
  const first=recognise(primary).fields[0]
  const retry=recognise(second).fields[0]
  const compatible=first.value.length===retry.value.length &&
    [...first.value].every((c,i)=>c==='?' || c===retry.value[i])
  const recovered=first.value.includes('?') && compatible && retry.state==='Matched' &&
    !retry.value.includes('?') && first.value.replaceAll('?','').trim().length>0
  return {first,retry,recovered,value:recovered?retry.value:first.value,
    conflict:!compatible,requiresReview:true,firstHash:inspectPage(primary).sha256,secondHash:inspectPage(second).sha256}
}
