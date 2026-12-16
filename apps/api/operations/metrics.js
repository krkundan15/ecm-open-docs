export function distribution(times,attempts=times.length) {
  const values=times.toSorted((a,b)=>a-b)
  const cuts=[1,5,10,50,100,500,1000,5000]
  const buckets=Array(cuts.length+1).fill(0)
  for(const value of values) {
    if(!Number.isFinite(value)||value<0)throw Error('Invalid timing')
    const index=cuts.findIndex(c=>value<=c)
    buckets[index<0?cuts.length:index]++
  }
  if(!Number.isSafeInteger(attempts)||attempts<times.length)throw Error('Invalid denominator')
  return {attempts,verified:values.length,failures:attempts-values.length,
    success:attempts?values.length/attempts:null,p99ms:values[Math.ceil(.99*values.length)-1]??null,
    histogram:{upperMs:[...cuts,'above'],buckets}}
}
export function meetsTarget(metadata,reads) {
  return metadata.success>=.9995 && reads.success>=.9995 && metadata.p99ms!=null && reads.p99ms!=null &&
    metadata.p99ms<=500 && reads.p99ms<=5000
}
export function meter({readUSD,fieldUSD,statementUSD,storageUSD,reads,accepted,statements,bytes}) {
  const unit=(cost,n,scale)=>Number.isFinite(cost)&&cost>=0&&n>0?cost*scale/n:null
  return {perThousandVerifiedReads:unit(readUSD,reads,1000),perAcceptedField:unit(fieldUSD,accepted,1),
    perThousandStatements:unit(statementUSD,statements,1000),perRetainedTB:unit(storageUSD,bytes,1e12)}
}
