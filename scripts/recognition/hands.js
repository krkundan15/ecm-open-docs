// Test fixtures only. Unchanged letters inherit the original pen skeleton.
// Each hand draws different paths for c, e, and other frequent letters.
// The reader never loads these paths or a style identifier.
import {shapes,scriptLine} from './strokes.js'

const round={
  c:[18,'M15 -12 C16 -20 1 -18 2 -7 C2 3 11 1 18 -3'],
  e:[18,'M0 -4 C22 -9 15 -21 6 -15 C-2 -9 1 7 18 -3'],
  a:[21,'M16 -13 C10 -22 -2 -12 3 -3 Q9 5 16 -13 Q13 4 21 -3'],
  d:[21,'M16 -13 C8 -23 -4 -6 5 0 Q16 2 19 -31 Q12 5 21 -3'],
  l:[12,'M0 -4 C21 -36 7 -45 3 -23 Q-2 7 12 -3'],
  o:[20,'M14 -14 C4 -23 -5 -1 7 0 C18 1 21 -19 10 -14 Q10 -8 20 -7'],
  r:[16,'M0 -2 Q6 -26 3 -7 Q10 -19 16 -13'],
  s:[17,'M0 -3 Q12 -23 10 -14 C10 -10 22 -2 8 0 Q-4 0 17 -3'],
  t:[14,'M7 -26 Q-4 8 14 -3 M0 -15 Q8 -17 14 -15']
}
const looped={
  c:[17,'M13 -11 C21 -23 3 -16 2 -6 C1 5 12 -1 17 -3'],
  e:[17,'M0 -4 Q21 -13 11 -18 C1 -21 -5 8 17 -3'],
  b:[19,'M0 -3 C19 -31 11 -46 5 -27 L2 -1 C21 -39 26 8 5 -2 L19 -3'],
  f:[16,'M0 -3 C26 -50 8 -41 5 -20 C-2 29 18 15 6 -2 L16 -3'],
  h:[20,'M0 -3 C23 -41 8 -45 5 -25 L1 0 C17 -30 19 -13 16 -7 Q14 4 20 -3'],
  l:[13,'M0 -3 C25 -37 7 -47 3 -23 C1 -12 -3 5 13 -3'],
  r:[16,'M0 -2 Q5 -24 5 -12 C5 -7 10 -20 16 -12'],
  u:[20,'M5 -16 C-6 9 12 3 15 -16 Q9 5 20 -3'],
  y:[20,'M5 -16 Q-6 12 15 -15 C16 8 5 22 0 14 Q-8 9 20 -3']
}
const compact={
  c:[16,'M13 -12 Q12 -20 5 -14 Q-7 6 16 -3'],
  e:[16,'M0 -4 C21 -14 12 -21 5 -14 Q-6 5 16 -3'],
  i:[10,'M5 -16 L2 -3 Q2 1 10 -3 M7 -23 L8 -24'],
  l:[11,'M0 -3 Q15 -38 8 -31 Q-5 4 11 -3'],
  n:[20,'M0 -2 L4 -16 L2 -3 Q20 -26 15 -6 Q12 3 20 -3'],
  o:[18,'M13 -14 Q6 -21 1 -8 Q0 4 10 -1 Q20 -17 11 -15 L18 -7'],
  r:[15,'M0 -1 L4 -15 L3 -6 Q10 -19 15 -12'],
  s:[15,'M0 -3 L9 -16 Q19 0 4 0 L15 -3'],
  t:[13,'M8 -26 L2 -4 Q0 3 13 -3 M0 -15 L13 -16']
}
// Held out of both template adaptation and classifier training.
const sweep={
  c:[18,'M15 -13 Q11 -20 5 -14 C-2 -5 0 5 18 -3'],
  e:[18,'M0 -3 Q20 -13 12 -16 Q4 -19 2 -8 Q0 4 18 -3'],
  d:[21,'M16 -14 C7 -20 -4 -3 5 0 Q15 1 20 -30 Q11 6 21 -3'],
  h:[21,'M0 -4 Q16 -33 10 -33 Q4 -33 2 0 Q21 -31 16 -5 Q16 1 21 -3'],
  l:[12,'M0 -4 Q22 -38 9 -31 C3 -27 -5 7 12 -3'],
  o:[19,'M15 -13 C7 -22 -4 -5 5 0 C16 3 20 -21 9 -14 Q11 -9 19 -7'],
  r:[16,'M0 -1 Q7 -25 3 -6 Q11 -20 16 -12'],
  t:[13,'M7 -27 L3 -9 Q0 3 13 -3 M0 -15 L14 -17'],
  y:[20,'M3 -16 C-3 9 14 1 15 -16 C11 16 3 20 -1 12 Q-3 7 20 -3']
}
// Two additional test-only alphabets for the transfer check.
const ovalHand={
  a:[21,'M16 -13 C6 -23 -6 0 6 0 Q15 0 16 -15 Q11 6 21 -3'],
  c:[18,'M15 -12 Q13 -22 5 -14 C-2 -7 1 7 18 -3'],
  e:[18,'M0 -3 C22 -12 12 -21 5 -14 C-2 -5 2 6 18 -3'],
  h:[21,'M0 -3 C24 -43 8 -37 4 -23 L1 -1 Q19 -29 17 -6 Q15 4 21 -3'],
  o:[19,'M14 -13 C8 -22 -7 -2 5 0 C18 1 20 -22 9 -15 Q8 -11 19 -7'],
  r:[16,'M0 -1 Q5 -26 3 -6 Q11 -18 16 -12'],
  s:[16,'M0 -3 Q13 -25 9 -14 Q19 1 4 0 Q0 1 16 -3'],
  t:[14,'M8 -29 Q-6 9 14 -3 M0 -16 L15 -15']
}
const fineHand={
  c:[16,'M13 -11 C16 -22 1 -16 2 -5 Q2 4 16 -3'],
  e:[17,'M0 -3 C26 -19 6 -24 3 -10 Q-1 5 17 -3'],
  f:[15,'M0 -3 Q24 -47 10 -33 Q4 -26 3 7 Q13 20 6 -3 L15 -3'],
  i:[10,'M4 -16 Q-1 6 10 -3 M7 -25 L7 -24'],
  l:[12,'M0 -3 C26 -46 6 -42 3 -18 Q-2 4 12 -3'],
  n:[20,'M0 -1 Q5 -28 2 -2 C21 -30 16 -11 16 -5 Q16 2 20 -3'],
  r:[16,'M0 -1 Q4 -26 3 -6 Q11 -20 16 -13'],
  u:[20,'M4 -16 C-2 7 12 5 15 -16 Q10 5 20 -3']
}
const hands={
  'Round upright':[round,1.64,1.62,-.06,1.72],
  'Tall loops':[looped,1.55,1.6,-.53,1.25],
  'Compact italic':[compact,1.43,1.54,-.3,1.5],
  'Loose slant':[sweep,1.71,1.53,-.41,1.47],
  'Oval hand':[ovalHand,1.59,1.64,-.15,1.6],
  'Fine loops':[fineHand,1.49,1.63,-.49,1.32]
}
export const styles=['Original pen','Round upright','Tall loops','Compact italic','Script MT Bold','Vladimir Script']
export const transferStyles=[...styles.slice(0,4),'Loose slant','Oval hand','Fine loops','Lucida Calligraphy']
export const isFont=style=>style!=='Original pen' && !hands[style]
export function writeLine(ctx,Path,style,label,rng) {
  if(style==='Original pen')return scriptLine(ctx,Path,label,rng)
  if(!hands[style]) {
    ctx.font='66px "'+style+'"'
    ctx.fillStyle='#173257'
    ctx.fillText(label,0,0,855)
    return
  }
  const [letters,sx,sy,slant,weight]=hands[style]
  ctx.lineCap='round'
  ctx.lineJoin='round'
  ctx.strokeStyle='#163254'
  ctx.transform(sx,0,slant+.16*(rng()-.5),sy,0,0)
  for(const word of label.split(' ')) {
    let last
    for(const ch of word) {
      const [advance,path]=letters[ch]??shapes[ch]
      const x=.9+.2*rng(),y=.92+.16*rng()
      ctx.save()
      ctx.scale(x,y)
      ctx.lineWidth=weight+.36*rng()
      if(last) {
        const [u,v]=path.slice(1).split(/[CLQ]/)[0].split(' ').map(Number)
        ctx.stroke(new Path('M0 '+last/y+' Q'+u*.48+' '+(last/y-1)+' '+u+' '+v))
      }
      ctx.stroke(new Path(path))
      ctx.restore()
      ctx.translate(advance*x,0)
      last=({o:-7,r:-12,v:-11,w:-12}[ch]??-3)*y
    }
    ctx.translate(20,0)
  }
}
