import {render,crop} from './render.js'
import {digest,Problem} from '../documents.js'
import {validBox} from './layout.js'
import {modelSet} from './model-files.js'

// A separate, single-job process keeps native inference and PDF decoding off the API thread.
process.on('message',async ({bytes,page,mode,region,check=[]})=>{
  try {
    const raster=await render(bytes,page)
    const {width,height,pages,png,sha256}=raster
    const hashes=check.map(box=>validBox(box,width,height)?digest(crop(raster,box).gray):null)
    const result=mode?await (await import('./readers.js')).recognisePage(raster,mode,region):null
    process.send({image:{width,height,pages,sha256,data:png.toString('base64')},hashes,
      result:result && {...result,modelSet}})
  } catch(error) {
    if(error instanceof Problem)process.send({status:error.status,error:error.message})
    else process.send({status:503,error:'Reader unavailable. Check the local OCR setup and model checksums.'})
  }
})
