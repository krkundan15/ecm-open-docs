// All rectangles are integer pixel extents in the displayed upright rendition.
export function validBox(box,width,height) {
  return Array.isArray(box) && box.length===4 && box.every(Number.isSafeInteger) &&
    box[0]>=0 && box[1]>=0 && box[2]>=8 && box[3]>=8 &&
    box[0]+box[2]<=width && box[1]+box[3]<=height
}
export function polygon([x,y,w,h]) {
  return [[x,y],[x+w-1,y],[x+w-1,y+h-1],[x,y+h-1]]
}
function pad(x,y,r,b,dx,dy,width,height) {
  const left=Math.max(0,Math.floor(x-dx)),top=Math.max(0,Math.floor(y-dy))
  return [left,top,Math.min(width,Math.ceil(r+dx))-left,Math.min(height,Math.ceil(b+dy))-top]
}
function runs(counts,min,gap) {
  const spans=[]
  for(let i=0;i<counts.length;i++) if(counts[i]>=min) {
    const last=spans.at(-1)
    if(last && i-last[1]<=gap) last[1]=i+1
    else spans.push([i,i+1])
  }
  return spans
}
export function ink({gray,width,height}) {
  // Otsu threshold on luminance. Keep the mask for line and digit segmentation.
  const bins=new Uint32Array(256)
  let sum=0
  for(const p of gray) { bins[p]++; sum+=p }
  let n=0,low=0,peak=0,threshold=0
  for(let i=0;i<255;i++) {
    n+=bins[i]; low+=bins[i]*i
    if(!n || n===gray.length) continue
    const variance=(sum*n-low*gray.length)**2/(n*(gray.length-n))
    if(variance>peak) {threshold=i; peak=variance}
  }
  const rows=new Uint32Array(height),cols=new Uint32Array(width)
  const mask=new Uint8Array(gray.length)
  if(peak && threshold<245) for(let i=0;i<gray.length;i++) if(gray[i]<=threshold) {
    mask[i]=1; rows[Math.floor(i/width)]++; cols[i%width]++
  }
  return {mask,rows,cols}
}
export function lines(page) {
  const {width,height}=page
  const {mask,rows}=ink(page)
  const boxes=[]
  for(const [y,b] of runs(rows,Math.max(2,Math.floor(width*.001)),Math.max(3,Math.round(height*.006)))) {
    if(b-y<5)continue
    let x=width,r=0
    for(let j=y;j<b;j++)for(let i=0;i<width;i++)if(mask[j*width+i]) {
      x=Math.min(x,i); r=Math.max(r,i+1)
    }
    const d=(b-y)*.23
    const box=pad(x,y,r,b,d,d,width,height)
    if(validBox(box,width,height))boxes.push(box)
  }
  return boxes
}

// Connected components of the PP-OCRv6 probability map. Expand the shrunken
// DB regions, retaining separate columns instead of flattening each table row.
export function detect(map,w,h,width,height) {
  const boxes=[],queue=new Int32Array(w*h)
  for(let i=0;i<map.length;i++) {
    if(!(map[i]>.2))continue
    let minX=w,maxX=0,minY=h,maxY=0,total=map[i],n=1
    queue[0]=i; map[i]=0
    for(let j=0;j<n;j++) {
      const pos=queue[j], x=pos%w,y=Math.floor(pos/w)
      minX=Math.min(minX,x); maxX=Math.max(maxX,x)
      minY=Math.min(minY,y); maxY=Math.max(maxY,y)
      for(const k of [x?pos-1:-1,x+1<w?pos+1:-1,pos-w,pos+w]) if(map[k]>.2) {
        queue[n++]=k; total+=map[k]; map[k]=0
      }
    }
    const a=maxX-minX+1,b=maxY-minY+1
    if(n<10 || b<3 || a<2 || total/n<.45)continue
    const margin=1.4*a*b/(2*(a+b))
    const box=pad(minX*width/w,minY*height/h,(maxX+1)*width/w,(maxY+1)*height/h,
      (margin+2)*width/w,(margin+2)*height/h,width,height)
    if(validBox(box,width,height))boxes.push(box)
  }
  return boxes.sort((a,b)=>a[1]-b[1]||a[0]-b[0])
}

export function digits(page) {
  const {width:w,height:h}=page
  const {mask,rows,cols}=ink(page)
  // Clear long box edges before segmenting isolated pen strokes.
  const counts=new Uint32Array(w)
  const boxed=rows.filter(n=>n>.8*w).length>=2
  for(let i=0;i<mask.length;i++)if(mask[i]) {
    if(rows[Math.floor(i/w)]>.8*w || (boxed && cols[i%w]>.55*h))mask[i]=0
    else counts[i%w]++
  }
  const parts=[]
  for(const [left,right] of runs(counts,1,0)) {
    let top=h,bottom=0,mass=0
    for(let j=0;j<h;j++)for(let x=left;x<right;x++)if(mask[j*w+x]){
      top=Math.min(top,j); bottom=Math.max(bottom,j+1); mass++
    }
    if(mass<3)continue
    const width=right-left,height=bottom-top
    if(height<.33*h || width>height*1.35 || height<6 || parts.length>=16)return []
    const pixels=Buffer.alloc(width*height)
    for(let y=0;y<height;y++)for(let x=0;x<width;x++)
      pixels[y*width+x]=255*mask[(y+top)*w+x+left]
    parts.push({pixels,width,height})
  }
  return parts
}
