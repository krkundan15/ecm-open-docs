import { fileURLToPath } from 'node:url'

// Illustrative inputs from the shared ContentDesk brief. Override after measuring a representative cohort.
export function estimate(count, mb = 2, overhead = .2, usdPerGiB = .024, days = 180, duty = .7) {
  if (![count, mb, overhead, usdPerGiB, days, duty].every(Number.isFinite) ||
      !Number.isSafeInteger(count) || count <= 0 || mb <= 0 || overhead < 0 || usdPerGiB < 0 ||
      days <= 0 || duty <= 0 || duty > 1) throw Error('Invalid scale assumptions')
  const originals = count * mb * 1e6
  const retained = originals * (1 + overhead)
  const throughput = count / (days * 86400 * duty)
  return {
    count, mb, overhead, usdPerGiB, days, duty,
    originalsPB: originals / 1e15,
    retainedPB: retained / 1e15,
    monthlyStorageUSD: Math.round(retained / 2**30 * usdPerGiB * 100) / 100,
    docsPerSecond: Math.ceil(throughput),
    payloadGbps: Number((throughput * mb * 8 / 1000).toFixed(3)),
    monthlyWrites: count * .005,
    monthlyReads: count * .02,
    internetTB: originals * .02 * .25 / 1e12,
    recentIndexDocuments: count * .05
  }
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const inputs = process.argv.slice(2).map(Number)
  console.log('Illustrative storage only, USD. Excludes transfer, requests, backups, compute and search.')
  console.table(inputs.length ? [estimate(...inputs)] : [10000,7e9,1e10].map(n=>estimate(n)))
}
