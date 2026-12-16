// Fixed before the second synthetic set. A blank proposal still needs visual review.
// Only look at grayscale pixels in the crop. Ignore long ruling lines when checking for ink.
export function looksEmpty(gray,width,height) {
  if (!Number.isSafeInteger(width) || !Number.isSafeInteger(height) || width<8 || height<8 ||
      !(gray instanceof Uint8Array) || gray.length!==width*height) throw Error('Invalid crop')
  const rows = new Uint32Array(height), columns = new Uint32Array(width)
  for (let i=0;i<gray.length;i++) if (gray[i]<230) {
    rows[Math.floor(i/width)]++
    columns[i%width]++
  }
  for (let i=0;i<gray.length;i++) if (gray[i]<230 &&
      rows[Math.floor(i/width)]<.8*width && columns[i%width]<.5*height) return false
  return true
}

export function normalise(s) {
  return s===null ? null : s.normalize('NFC').trim().replace(/\s+/gu,' ')
}
export function proposal(row) {
  if (row.empty===true) return ''
  const a=normalise(row.paddle), b=normalise(row.tess)
  return a && a===b ? a : null
}
