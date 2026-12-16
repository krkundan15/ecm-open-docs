import { randomBytes } from 'node:crypto'
import { Problem, repository } from './documents.js'

// Synthetic bearer sessions for local contract exercises. Provision only in process.
// A change of policy invalidates outstanding requests, even if rights change back.
export function operators(store, { clock = Date.now } = {}) {
  const policies = new Map()
  const sessions = new Map()
  const key = (tenant, actor) => JSON.stringify([tenant, actor])
  function configure(tenant, actor, grants) {
    const name = key(tenant, actor)
    const rights = new Map(Object.entries(grants).map(([customer, actions]) => [customer, new Set(actions)]))
    const version = (policies.get(name)?.version ?? 0) + 1
    policies.set(name, { version, rights })
    return version
  }
  function issue(tenant, actor, lifetimeMs = 900000) {
    if (!policies.has(key(tenant, actor)) || !Number.isSafeInteger(lifetimeMs) || lifetimeMs <= 0)
      throw new TypeError('Invalid operator or lifetime')
    const token = randomBytes(32).toString('base64url')
    sessions.set(token, { tenant, actor, expires: clock() + lifetimeMs })
    return token
  }
  function authenticate(header) {
    const token = /^Bearer ([A-Za-z0-9_-]{43})$/.exec(header)?.[1]
    const session = sessions.get(token)
    if (!session || session.expires <= clock()) {
      sessions.delete(token)
      throw new Problem(401, 'An active operator session is required.')
    }
    const { tenant, actor } = session
    const name = key(tenant, actor)
    const policy = policies.get(name)
    return repository(store, tenant, [...policy.rights.keys()], {
      actor, policyVersion: policy.version,
      authorise: ({ customer, action }) => sessions.has(token) && session.expires > clock() &&
        policies.get(name) === policy && policy.rights.get(customer)?.has(action)
    })
  }
  return { configure, issue, authenticate, revoke: token => sessions.delete(token) }
}
