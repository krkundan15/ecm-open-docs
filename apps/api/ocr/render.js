import sharp from 'sharp'
import { createCanvas } from '@napi-rs/canvas'
import { digest, Problem } from '../documents.js'

const maxPixels=12_000_000
function validate(width,height) {
  if(width<8 || height<8 || width>6000 || height>6000 || width*height>maxPixels)
    throw new Problem(422,'Choose a page up to 12 megapixels and 6000 pixels per side.')
}

async function renderPDF(bytes,page) {
  const {getDocument}=await import('pdfjs-dist/legacy/build/pdf.mjs')
  const task=getDocument({data:Uint8Array.from(bytes),isEvalSupported:false,disableFontFace:true,
    useSystemFonts:false,useWorkerFetch:false,enableXfa:false,stopAtErrors:true,
    maxImageSize:maxPixels,verbosity:0})
  try {
    const pdf=await task.promise
    if(page>pdf.numPages || pdf.numPages>100)throw new Problem(422,'Select an existing page from a PDF of up to 100 pages.')
    const doc=await pdf.getPage(page)
    const viewport=doc.getViewport({scale:2.5})
    const width=Math.ceil(viewport.width),height=Math.ceil(viewport.height)
    validate(width,height)
    const canvas=createCanvas(width,height)
    await doc.render({canvasContext:canvas.getContext('2d'),viewport}).promise
    return {buffer:canvas.toBuffer('image/png'),pages:pdf.numPages}
  } finally { await task.destroy() }
}

export async function render(bytes,page) {
  try {
    const pdf=bytes.subarray(0,5).toString()==='%PDF-'
    if(!pdf && (page!==1 || !(bytes.subarray(0,8).toString('hex')==='89504e470d0a1a0a' ||
        bytes.subarray(0,3).toString('hex')==='ffd8ff')))throw Error()
    const {buffer,pages}=pdf?await renderPDF(bytes,page):{buffer:bytes,pages:1}
    const image=sharp(buffer,{limitInputPixels:maxPixels,failOn:'warning'})
    const meta=await image.metadata()
    validate(meta.width,meta.height)
    if(meta.pages>1)throw Error()
    const {data:gray,info:{width,height}}=await image.autoOrient().flatten({background:'white'}).greyscale()
      .raw().toBuffer({resolveWithObject:true})
    const png=await toImage({gray,width,height}).png().toBuffer()
    return {gray,width,height,pages,png,sha256:digest(png)}
  } catch(error) {
    if(error instanceof Problem)throw error
    throw new Problem(422,'Use a readable PNG, JPEG or unencrypted PDF scan within the size limits.')
  }
}
export const toImage=({gray,width,height})=>sharp(gray,{raw:{width,height,channels:1}})
export function crop({gray,width},[left,top,w,h]) {
  const pixels=Buffer.alloc(w*h)
  for(let y=0;y<h;y++) gray.copy(pixels,y*w,(y+top)*width+left,(y+top)*width+left+w)
  return {gray:pixels,width:w,height:h}
}
