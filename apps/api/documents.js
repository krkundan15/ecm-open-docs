import { createHash, randomUUID } from 'node:crypto'

export const customers = [
  { id: 'CUST1001', name: 'Olivia Bennett', segment: 'Personal banking' },
  { id: 'CUST1002', name: 'Ethan Parker', segment: 'Business banking' },
  { id: 'CUST1003', name: 'Sofia Chen', segment: 'Personal banking' }
]
export const categories = ['Legal', 'Identity', 'Financial', 'Correspondence', 'Other']
export const maxBytes = 10 * 1024 * 1024
export const digest = bytes => createHash('sha256').update(bytes).digest('hex')
export class Problem extends Error {
  constructor(status, message) { super(message); this.status = status }
}
const conflict = () => new Problem(409, 'Another revision was saved. Refresh before trying again.')
const missing = () => new Problem(404, 'Document or customer unavailable.')
const key = (id, version) => id + '#' + String(version).padStart(10, '0')

const validId = id => typeof id === 'string' && /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(id)
const validVersion = v => Number.isInteger(v) && v >= 1 && v <= 1_000_000_000
const validScope = value => typeof value === 'string' && /^[a-zA-Z0-9_-]{1,100}$/.test(value)
const integrityFailure = () => new Problem(422, 'Integrity check failed. Download blocked.')

// A lightweight format check for the demo. This cannot establish malware safety.
const marker = Buffer.from('CONTENTDESK-SYNTHETIC-QUARANTINE')
function inspectFixture(bytes, filename) {
  if (bytes.includes(marker)) return false
  if (/\.pdf$/i.test(filename))
    return bytes.subarray(0, 5).toString('latin1') === '%PDF-' &&
      bytes.subarray(-1024).includes('%%EOF')
  return true
}

export const chunkBytes = 1024 * 1024

export function repository(store, tenant, allowed, {
  actor = 'local-operator', authorise = () => true, inspect = inspectFixture, policyVersion
} = {}) {
  if (!validScope(tenant) || !validScope(actor) || !Array.isArray(allowed))
    throw new TypeError('Invalid service identity or grants')

  // Grants are supplied by the service, never by upload metadata. A policy must return true.
  function permitted(customer, action, id, version, context) {
    return validScope(customer) && allowed.includes(customer) &&
      authorise({ tenant, actor, customer, action, id, version, context }) === true
  }

  function partition(customer, action, id, version, context) {
    if (!permitted(customer, action, id, version, context)) throw missing()
    return tenant + '#' + customer
  }

  function event(action, { id, version, receiptId }) {
    return { eventId: randomUUID(), time: new Date().toISOString(), actor, action, id, version,
      ...(policyVersion !== undefined && { policyVersion }),
      ...(receiptId && { receiptId }) }
  }

  function verifyIdentity(record, pk, id, version) {
    if (!record) throw missing()
    if (!validId(id) || !validVersion(version) || record.pk !== pk || record.sk !== key(id, version) ||
        record.id !== id || record.version !== version)
      throw integrityFailure()
    return record
  }

  async function lookup(pk, id, version) {
    return verifyIdentity(await store.get(pk, key(id, version)), pk, id, version)
  }

  async function read(customer, id, version) {
    if (!validId(id) || !validVersion(version)) throw missing()
    const check = () => partition(customer, 'read', id, version)
    const pk = check()
    const record = await lookup(pk, id, version)
    const bytes = await store.content(record)
    if (bytes.length !== record.size || digest(bytes) !== record.sha256) {
      await store.audit(pk, event('integrity-blocked', record))
      throw integrityFailure()
    }
    check()
    await store.audit(pk, event('release-authorised', record))
    check()
    return { record, bytes }
  }

  function writeScope(customer, id, base) {
    if (base) partition(customer, 'read', id, base)
    partition(customer, 'read', id, base + 1)
    return partition(customer, 'write', id, base + 1)
  }

  async function intent(customer, input, size) {
    if (!input) throw new Problem(400, 'Invalid upload.')
    const { id, base, filename } = input
    if (!validId(id) || !Number.isInteger(base) || base < 0 || base > 999999999 ||
        typeof filename !== 'string' || !filename.trim() || !filename.isWellFormed() ||
        filename.length > 160 || /[\\/\x00-\x1f]/.test(filename) ||
        !Number.isSafeInteger(size) || size < 1 || size > maxBytes)
      throw new Problem(400, 'Choose a non-empty file up to 10 MB with a valid name.')
    const pk = writeScope(customer, id, base)
    const prior = base ? await lookup(pk, id, base) : null
    const { title, category } = prior || input
    if (typeof title !== 'string' || !title.trim() || title.length > 100 || !categories.includes(category))
      throw new Problem(400, 'Provide a document title and category.')
    writeScope(customer, id, base)
    return { pk, prior, metadata: { id, base, filename, title, category, size } }
  }

  async function save(customer, input, bytes) {
    if (!Buffer.isBuffer(bytes)) throw new Problem(400, 'Invalid upload.')
    return publish(customer, await intent(customer, input, bytes.length), bytes)
  }

  async function publish(customer, { pk, prior, metadata }, bytes, operation) {
    const { id, base, title, category, filename } = metadata
    const check = () => writeScope(customer, id, base)
    const sha256 = digest(bytes)
    const sk = key(id, base + 1)
    function reuse(record) {
      if (operation) store.uploads.complete(operation, record)
      return record
    }
    function replay(existing) {
      check()
      verifyIdentity(existing, pk, id, base + 1)
      if (existing.sha256 === sha256 && existing.title === title && existing.category === category)
        return reuse(existing)
      throw conflict()
    }
    const current = await store.get(pk, sk)
    if (current) return replay(current)
    check()
    if (prior?.sha256 === sha256) return reuse(prior)
    const record = { pk, sk, id, title, category, filename, version: base + 1, sha256,
      size: bytes.length, created: new Date().toISOString(), receiptId: randomUUID() }
    if (await inspect(bytes, filename) !== true) {
      await store.audit(pk, event('quarantine-rejected', record))
      throw new Problem(422, 'Upload rejected by inspection.')
    }
    check()
    const staged = await store.stage(record, bytes)
    check()
    // Only the next revision slot can advance the immutable, gap-free series.
    const saved = await store.commit(record, staged, { ...event('committed', record), sha256, size: record.size },
      { check, operation })
    check()
    if (saved) return saved
    return replay(await store.get(pk, sk))
  }

  // The caller supplies a UUID for retry. Only the service supplies the scope and actor.
  async function upload(customer, id, operationId, action, input, offset) {
    if (!store.uploads) throw new Problem(501, 'Resumable intake is unavailable in this mode.')
    if (!validId(id) || !validId(operationId)) throw new Problem(400, 'Invalid operation.')
    if (!validScope(customer) || !allowed.includes(customer)) throw missing()
    const pk = tenant + '#' + customer
    const scope = { pk, actor, operationId }
    if (action === 'start') {
      if (typeof input?.sha256 !== 'string' || !/^[0-9a-f]{64}$/.test(input.sha256))
        throw new Problem(400, 'Provide a SHA-256 digest.')
      const { metadata } = await intent(customer, { ...input, id }, input.size)
      writeScope(customer, id, metadata.base)
      return store.uploads.start(scope, { ...metadata, sha256: input.sha256 })
    }
    const state = store.uploads.find(scope)
    if (!state || state.metadata.id !== id) throw missing()
    const { metadata, progress } = state
    const check = () => writeScope(customer, id, metadata.base)
    check()
    if (action === 'status') return progress
    if (action === 'append') {
      if (!Number.isSafeInteger(offset) || offset < 0 || !Buffer.isBuffer(input) ||
          !input.length || input.length > chunkBytes) throw new Problem(400, 'Invalid upload chunk.')
      return store.uploads.append(scope, offset, input)
    }
    if (action !== 'finish') throw new Problem(400, 'Unknown operation.')
    if (progress.version) {
      if (![metadata.base, metadata.base + 1].includes(progress.version)) throw integrityFailure()
      const r = await lookup(pk, id, progress.version)
      check()
      if (r.sha256 !== metadata.sha256 || r.size !== metadata.size ||
          state.receipt !== (r.receiptId ?? null)) throw integrityFailure()
      return r
    }
    const bytes = store.uploads.bytes(scope)
    if (bytes.length !== metadata.size) throw new Problem(409, 'Upload is incomplete.')
    if (digest(bytes) !== metadata.sha256) throw new Problem(422, 'Upload digest mismatch.')
    const prepared = await intent(customer, metadata, metadata.size)
    const record = await publish(customer, prepared, bytes, scope)
    check()
    return record
  }

  async function list(customer) {
    const pk = partition(customer, 'list')
    const records = await store.list(pk)
    partition(customer, 'list')
    return records.filter(r => {
      verifyIdentity(r, pk, r.id, r.version)
      return permitted(customer, 'read', r.id, r.version)
    })
  }

  async function history(customer, id, before = 1_000_000_001, limit = 25) {
    if (!validId(id) || !Number.isInteger(before) || before < 1 || before > 1_000_000_001 ||
        !Number.isInteger(limit) || limit < 1 || limit > 100) throw new Problem(400, 'Invalid history page.')
    const pk = partition(customer, 'history', id)
    const rows = before === 1 ? [] : await store.history(pk, key(id, 1), key(id, before - 1), limit + 1)
    partition(customer, 'history', id)
    for (const r of rows) {
      verifyIdentity(r, pk, id, r.version)
      partition(customer, 'read', id, r.version)
    }
    return { records: rows.slice(0, limit), before: rows.length > limit ? rows[limit - 1].version : null }
  }
  const workflows = store.phase2?.({ actor, partition, permitted, event, read, inspect })
  return { save, read, list, history, upload, resumable: !!store.uploads, workflows,
    evidenceContext(customer,id,version,action) {
      partition(customer,'read',id,version)
      return {scope:partition(customer,action,id,version),actor}
    },
    directory: () => customers.filter(c => permitted(c.id, 'list')) }
}

export function publicRecord({ id, title, category, filename, version, sha256, size, created, receiptId }) {
  return { id, title, category, filename, version, sha256, size, created, receiptId }
}
