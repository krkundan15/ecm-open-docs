import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto'
import { mkdtemp, readFile, unlink, writeFile, rmdir } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

// Bounded local drill only. The caller holds a fresh key separately from the copy.
export async function protect(store, key) {
  const dir = await mkdtemp(join(tmpdir(), 'contentdesk-snapshot-'))
  const path = join(dir, 'snapshot.sqlite')
  try {
    await store.snapshot(path)
    const iv = randomBytes(12)
    const cipher = createCipheriv('aes-256-gcm', key, iv)
    const ciphertext = Buffer.concat([cipher.update(await readFile(path)), cipher.final()])
    return { iv, ciphertext, tag: cipher.getAuthTag() }
  } finally {
    await unlink(path).catch(error => { if (error.code !== 'ENOENT') throw error })
    await rmdir(dir)
  }
}

export async function restore({ iv, ciphertext, tag }, key, destination) {
  const cipher = createDecipheriv('aes-256-gcm', key, iv, { authTagLength: 16 })
  cipher.setAuthTag(tag)
  // No plaintext goes to disk until authentication succeeds. Never overwrite an existing store.
  const verified = Buffer.concat([cipher.update(ciphertext), cipher.final()])
  await writeFile(destination, verified, { flag: 'wx', mode: 0o600 })
}
