// Offline demonstration for the fixed synthetic ContentDesk fixtures only.
import { createHash, createPublicKey, verify } from 'node:crypto'
import { readFileSync } from 'node:fs'

const publicKey = createPublicKey({
  format: 'jwk',
  key: {
    kty: 'EC', crv: 'P-256',
    x: 'CdkbQf-FyHm0p6Pzh4OLWpaSTV3pm_GcDkd7MGjTO1Y',
    y: 'IYFb6wZcRHhl6ObQ9ay8QthF8pCnaC4z7aPao6xXAOg'
  }
})
const header = Buffer.from(JSON.stringify({
  alg: 'ES256', typ: 'contentdesk-poc+jws', kid: 'fixture-1'
})).toString('base64url')

export const examples = { document: 'F-4T8Q', pdf: 'F-9Y3B', audio: 'F-NQ24', video: 'F-G2TP' }

function decode(s) {
  if (typeof s !== 'string' || !s || s.length > 100000) throw Error('Invalid field')
  const bytes = Buffer.from(s, 'base64url')
  if (bytes.toString('base64url') !== s) throw Error('Invalid encoding')
  return bytes
}

// The caller supplies the expected filing separately. This verifies evidence only.
// No permissions, key discovery, user files, extraction or rendering.
export function checkFixture(pack, expectedFiling) {
  if (Object.keys(pack).sort().join() !== 'content,proof' || typeof pack.proof !== 'string' ||
      pack.proof.length > 2048) throw Error('Unexpected envelope')
  const parts = pack.proof.split('.')
  const [encodedHeader, fields, signature] = parts
  if (parts.length !== 3 || encodedHeader !== header) throw Error('Unexpected header')
  const ok = verify('sha256', Buffer.from(encodedHeader + '.' + fields),
    { key: publicKey, dsaEncoding: 'ieee-p1363' }, decode(signature))
  if (!ok) throw Error('Signature mismatch')
  const m = JSON.parse(decode(fields).toString('utf8'))
  if (m.profile !== 'contentdesk.identity.demo/1' || m.issuer !== 'ContentDesk synthetic lab' ||
      m.filing !== expectedFiling || m.revision !== 1 || m.assertion !== 1) throw Error('Unexpected record')
  const bytes = decode(pack.content)
  const digest = createHash('sha256').update(bytes).digest('hex')
  if (bytes.length !== m.length || digest !== m.sha256) throw Error('Payload mismatch')
  return m
}

if (import.meta.main) {
  for (const [name, filing] of Object.entries(examples)) {
    const file = new URL('./samples/' + name + '.json', import.meta.url)
    const m = checkFixture(JSON.parse(readFileSync(file, 'utf8')), filing)
    console.log('Verified', m.filing, 'v' + m.revision, m.originalName, m.length, 'bytes', m.sha256)
  }
}
