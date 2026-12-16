// Independent synthetic pen paths. No reference to the classifier or its weights.
const oval='M16 -14 C8 -23 -6 -5 3 0 Q10 3 16 -16'
export const shapes={
 a:[20,oval+' Q12 5 20 -3'],
 b:[19,'M0 -3 C24 -44 4 -40 2 0 C20 -40 25 10 6 -3 Q15 0 19 -3'],
 c:[17,'M14 -12 C14 -27 -9 -1 5 0 Q12 1 17 -3'],
 d:[21,oval+' L21 -32 Q10 5 21 -3'],
 e:[17,'M0 -3 C28 -21 3 -22 2 -8 Q1 5 17 -3'],
 f:[14,'M0 -3 C26 -45 7 -38 3 -12 C-2 20 15 19 5 -4 L14 -3'],
 g:[20,oval+' C12 9 6 22 -1 12 Q-5 6 20 -3'],
 h:[20,'M0 -3 C27 -50 2 -36 1 0 Q20 -32 14 -6 Q13 2 20 -3'],
 i:[10,'M4 -16 Q-3 6 10 -3 M6 -24 L6 -23'],
 j:[12,'M8 -16 Q6 22 -6 11 Q-10 6 12 -3 M9 -24 L9 -23'],
 k:[19,'M0 -3 C26 -50 3 -38 1 0 C24 -35 18 -8 5 -9 Q9 5 19 -3'],
 l:[12,'M0 -3 C23 -45 3 -37 2 -11 Q0 4 12 -3'],
 m:[30,'M0 0 Q4 -30 1 -1 Q14 -32 11 0 Q28 -30 23 -6 Q21 5 30 -3'],
 n:[21,'M0 0 Q5 -30 1 -1 Q22 -32 16 -6 Q14 4 21 -3'],
 o:[19,'M12 -16 C0 -18 -6 2 6 0 C18 -1 20 -23 10 -15 Q8 -10 19 -7'],
 p:[19,'M2 -15 L-2 13 C3 -31 24 -20 14 -5 Q9 3 3 -4 L19 -3'],
 q:[20,oval+' L11 13 L20 -3'],
 r:[16,'M0 0 Q5 -28 2 -4 Q7 -20 13 -14 L16 -12'],
 s:[16,'M0 -3 L10 -17 C4 -13 23 1 2 0 L16 -3'],
 t:[13,'M7 -27 Q-6 7 13 -3 M-2 -16 L13 -16'],
 u:[20,'M4 -16 C-4 8 10 3 15 -16 Q11 5 20 -3'],
 v:[19,'M0 -16 Q5 14 14 -13 L19 -11'],
 w:[27,'M2 -15 Q-3 13 12 -16 Q11 14 23 -14 L27 -12'],
 x:[20,'M1 -16 L15 -1 L20 -3 M16 -17 L1 0'],
 y:[20,'M3 -15 Q-2 15 16 -16 C12 9 6 22 -1 12 Q-5 6 20 -3'],
 z:[17,'M0 -13 Q23 -23 6 -5 C23 -10 5 23 -1 11 L17 -3']
}
export function scriptLine(ctx,Path,text,rng) {
  ctx.lineCap='round'
  ctx.lineJoin='round'
  ctx.strokeStyle='#153965'
  ctx.transform(1.58,0,-.08-rng()*.36,1.55,0,0)
  for(const word of text.split(' ')) {
    let prior
    for(const char of word) {
      const [width,d]=shapes[char],x=.87+rng()*.23,y=.91+rng()*.21
      ctx.lineWidth=1.4+rng()*.52
      ctx.save()
      ctx.scale(x,y)
      if(prior)ctx.stroke(new Path('M0 '+prior/y+' L'+d.slice(1).split(/[CLQ]/)[0]))
      ctx.stroke(new Path(d))
      ctx.restore()
      ctx.translate(width*x,0)
      prior=({o:-7,r:-12,v:-11,w:-12}[char]??-3)*y
    }
    ctx.translate(18,0)
  }
}
export function numberLine(ctx,Path,text,rng) {
  const paths=[
    'M12 0 C-2 0 -6 38 12 38 C27 38 28 0 12 0',
    'M2 9 L13 0 L13 38 M2 38 L25 38',
    'M2 10 C2 -13 56 0 0 35 Q-6 25 27 38',
    'M0 0 L22 1 L7 16 C32 8 27 46 1 35',
    'M22 38 L21 0 L0 25 L29 26',
    'M25 1 L5 0 L1 19 C22 0 37 39 0 37',
    'M20 1 C-2 4 -6 36 11 38 C28 40 26 7 1 21',
    'M0 0 L25 0 L6 39 M4 18 L21 18',
    'M10 16 C-15 -1 28 -7 21 9 C19 16 -1 21 1 30 C4 52 44 29 10 16',
    'M22 9 C23 -3 0 -2 1 10 C2 22 17 20 22 8 L20 38'
  ]
  ctx.strokeStyle='#142e5b';ctx.lineCap='round';ctx.lineJoin='round'
  for(const char of text) {
    ctx.save()
    ctx.translate(0,-40+rng()*7)
    ctx.transform(.77+rng()*.44,rng()*.3-.15,rng()*.5-.35,.87+rng()*.22,0,0)
    ctx.lineWidth=2.1+rng()*2.6
    ctx.stroke(new Path(paths[char]))
    ctx.restore()
    ctx.translate(33+rng()*7,0)
  }
}
