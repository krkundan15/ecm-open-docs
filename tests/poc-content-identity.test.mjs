import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'
import { checkFixture, examples } from '../docs/poc-content-identity/verify.mjs'

const read = path => readFileSync(new URL('../docs/poc-content-identity/' + path, import.meta.url), 'utf8')
const { fixtures, internal } = JSON.parse(read('index.html').match(/<script id="fixtures" type="application\/json">([^<]+)<\/script>/)[1])

for (const [type, expected] of Object.entries(examples)) {
  const pack = JSON.parse(read('samples/' + type + '.json'))
  const bytes = Buffer.from(pack.content, 'base64url')
  test('Identity demo · ' + type + ' verifies offline and matches its browser fixture', () => {
    const { other, ...browser } = fixtures[type]
    assert.deepEqual(browser, pack)
    const claim = checkFixture(pack, expected)
    if (type === 'pdf') assert.equal(claim.sourceRef, null)
    else assert.ok(bytes.includes(claim.sourceRef))
    if (type === 'document') {
      assert.match(bytes.toString(), /itemprop="noticeDays">60</)
      assert.equal(bytes.toString().split('60').length, 2)
    }
    const second = { ...pack, proof: other }
    const alternate = { document: 'F-B8RY', pdf: 'F-8DK5', audio: 'F-C73Q', video: 'F-W84V' }[type]
    assert.notEqual(alternate, expected)
    assert.equal(checkFixture(second, alternate).sha256, claim.sha256)
    assert.throws(() => checkFixture(second, expected), /Unexpected record/)
  })

  test('Identity demo · ' + type + ' rejects modified bytes, altered claims and an unapproved header', () => {
    const edited = Buffer.from(bytes)
    edited[edited.length - 1] ^= 1
    assert.throws(() => checkFixture({ ...pack, content: edited.toString('base64url') }, expected), /Payload mismatch/)
    assert.throws(() => checkFixture({ ...pack, content: pack.content + '=' }, expected), /Invalid encoding/)
    const [header, fields, signature] = pack.proof.split('.')
    const claim = JSON.parse(Buffer.from(fields, 'base64url'))
    const forged = Buffer.from(JSON.stringify({ ...claim, filing: 'F-0000' })).toString('base64url')
    assert.throws(() => checkFixture({ ...pack, proof: [header, forged, signature].join('.') }, 'F-0000'), /Signature mismatch/)
    assert.throws(() => checkFixture({ ...pack, proof: ['e30', fields, signature].join('.') }, expected), /Unexpected header/)
  })
}

test('Identity demo · the private view binds customer fields to the PDF and the basic view omits them', () => {
  const basic = JSON.parse(read('samples/pdf.json'))
  const publicClaim = checkFixture(basic, examples.pdf)
  const privateClaim = checkFixture({ ...basic, proof: internal }, examples.pdf)
  assert.equal(publicClaim.sha256, privateClaim.sha256)
  assert.equal(privateClaim.view, 'internal-synthetic')
  for (const field of ['customerNumber', 'accountNumber', 'addressAtCapture']) {
    assert.ok(privateClaim[field])
    assert.ok(!Object.hasOwn(publicClaim, field))
    assert.ok(!Buffer.from(basic.content,'base64url').includes(privateClaim[field]))
  }
  assert.throws(() => checkFixture({ content: fixtures.document.content, proof: internal }, examples.pdf), /Payload mismatch/)
})
