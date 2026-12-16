import {ink} from './layout.js'

// Estimate the slope that makes the horizontal ink projection sharpest.
// Express distances in mean character widths, independent of scan DPI.
const bins=10,channels=4,size=bins*channels
export const stations=8,rate=10
export function describe(page,length,scale=1) {
  const {width,height,gray}=page
  if(width*height>400000 || length<4 || length>64)return
  const {mask,cols}=ink(page)
  const left=cols.findIndex(Boolean),right=cols.findLastIndex(Boolean)
  const unit=(right-left+1)/length
  if(left<1 || right>=width-1 || unit<8 || unit>100 || height/unit>8)return
  const points=[]
  for(let y=1;y<height-1;y++)for(let x=left;x<=right;x++)if(mask[y*width+x])points.push(x,y)
  let peak=0,slope=0,centre=0
  const offset=Math.ceil(width*.08),hist=new Uint32Array(height+2*offset)
  for(let step=-16;step<=16;step++) {
    const k=step*.005
    hist.fill(0)
    let sum=0
    for(let i=0;i<points.length;i+=2) {
      const j=Math.round(points[i+1]-k*points[i])+offset
      sum+=2*hist[j]+1
      hist[j]++
    }
    if(sum<=peak)continue
    peak=sum
    slope=k
    let mass=0,total=0
    const span=Math.round(unit*scale)
    for(let i=0;i<hist.length;i++) {
      mass+=hist[i]-(hist[i-span]??0)
      if(mass>total) {
        total=mass
        centre=i-offset-(span-1)/2
      }
    }
  }
  const frames=Array.from({length:length*rate},()=>new Float64Array(size))
  for(let y=1;y<height-1;y++)for(let x=left;x<=right;x++) {
    const i=y*width+x,gx=gray[i+1]-gray[i-1],gy=gray[i+width]-gray[i-width]
    const g=Math.hypot(gx,gy)
    if(g<28)continue
    const dir=(Math.round(Math.atan2(gy,gx)*channels/Math.PI)+channels)%channels
    const u=(x-left+.5)*rate/unit-.5,v=(y-x*slope-centre)*5/(unit*scale)+(bins-1)/2
    for(let j=Math.floor(u);j<=Math.floor(u)+1;j++)if(frames[j])
      for(let b=Math.floor(v);b<=Math.floor(v)+1;b++)if(b>=0 && b<bins)
        frames[j][b*channels+dir]+=g*(1-Math.abs(u-j))*(1-Math.abs(v-b))
  }
  for(const frame of frames) {
    let norm=500
    for(let i=0;i<size;i++)norm+=frame[i]
    for(let i=0;i<size;i++)frame[i]=Math.sqrt(frame[i]/norm)
  }
  return frames
}

export function positions(model,text) {
  let x=0
  const offsets=Array.from(text,char=>x+=model[char].width)
  return [0,...offsets.map(a=>a*text.length*rate/x)]
}

export function sample(frames,start,end,s) {
  const pos=start+(s+.5)*(end-start)/stations-.5
  const a=Math.floor(pos),z=pos-a
  const v=frames[Math.max(0,a)],w=frames[Math.min(frames.length-1,a+1)]
  return Array.from(v,(f,i)=>f*(1-z)+w[i]*z)
}

// Segmental Viterbi. Each state spans one letter and a range of possible widths.
// Score a complete path so neighbouring letters must also fit their ink.
export function align(model,frames,text,alternatives={}) {
  const centres=positions(model,text),n=frames.length
  let costs=new Float64Array(n+1).fill(Infinity)
  costs[0]=0
  const back=[]
  for(let i=0;i<text.length;i++) {
    const row=[],next=new Float64Array(n+1).fill(Infinity)
    const lo=Math.max(0,Math.round(centres[i])-12),hi=Math.min(n,Math.round(centres[i+1])+12)
    for(const char of alternatives[text[i]]??text[i]) {
      const {shape,width}=model[char]
      const table=shape.map(vector=>{
        const a=new Float64Array(hi-lo)
        for(let j=lo;j<hi;j++) {
          const f=frames[j]
          let d=0
          for(let b=0;b<size;b++)d+=(vector[b]-f[b])**2
          a[j-lo]=d
        }
        return a
      })
      const expected=width*(centres[i+1]-centres[i])/model[text[i]].width
      for(let start=lo;start<hi;start++)if(Number.isFinite(costs[start])) {
        const low=Math.max(start+3,start+Math.floor(expected*.6),hi-24)
        const high=Math.min(hi,start+Math.ceil(expected*1.4))
        for(let end=low;end<=high;end++) {
          const duration=end-start
          let loss=.06*(duration-expected)**2
          for(let s=0;s<stations;s++) {
            const j=Math.min(duration-1,Math.floor((s+.5)*duration/stations))
            loss+=table[s][start-lo+j]
          }
          const cost=costs[start]+loss
          if(cost<next[end]) {
            next[end]=cost
            row[end]={char,start,end,loss}
          }
        }
      }
    }
    back.push(row)
    costs=next
  }
  if(!Number.isFinite(costs[n]))return
  let j=n
  const path=[]
  for(let i=text.length-1;i>=0;i--) {
    const step=back[i][j]
    path.unshift(step)
    j=step.start
  }
  return {text:path.map(s=>s.char).join(''),cost:costs[n],path}
}
