# Phase 2 · Working agreements and statement archives

**Local development started on 16 December 2026. Gate 1 and Gate 2 remain open.**

[Interactive evidence](verification.html#P2.1) · [Close Phase 1](phase-1-closeout.md) · [Roadmap](ContentDesk-Roadmap.md#p2) · [Acceptance register](acceptance.md)

## Run the two cases

From the repository root with Node 24 and the locked dependencies, use these commands. The demonstration and tests use disposable SQLite databases and synthetic records. They require no AWS account. On the prepared Windows machine, substitute `.\scripts\pnpm.cmd` for `pnpm` when needed.

| Step | Command | What to look for |
| --- | --- | --- |
| 1 | `pnpm run demo:phase2` | The released agreement remains readable. Two statements reconcile. The original page survives a changed layout and expiry under hold. |
| 2 | `node --test tests/phase2.test.js` | Ten passing tests, including injected failures. No skipped cases. |
| 3 | `pnpm run verify:phase2` | Refresh the full walkthrough with both phases. The browser checks cover Phase 1. The Phase 2 checks use the service directly. |
| 4 | [Review each criterion](verification.html#P2.1) | A partial result shows passing local cases with missing enterprise coverage. Open the raw test names and compare each gap with the roadmap. |

## P2.1 · AGR-204

1. Create an original annex through the existing repository. Release three agreement versions, each referring to that exact annex version, SHA-256 and receipt.
2. Check out v3 and edit a private copy. An authorised reader still sees clause 7.2 and the 60-calendar-day written notice requirement. Cancel the edit. A stale checkout cannot release it.
3. Inspect the tests for competing connections, tampered working bytes, revoked rights, folder changes, failed audit writes and a hold that blocks refiling.

Each working save increments a private edit counter. Only the latest draft is retained. Release creates a new immutable major version, receipt and audit event in one transaction. Reading a composition checks current permissions and re-verifies pinned originals. A private draft does not hide a separately filed original that a reader already has permission to access.

**Remaining work** includes durable minor history, schema inheritance, multiple filings, annotation and subscription support, directory integration, export and audit-view filtering, and a native editing interface.

## P2.2 · Seal the November statement batch

1. Review the [synthetic input and independent controls](../scripts/phase2-fixtures.js). Two accounts contribute three out-of-order pages totalling 7,600 cents. The loader sorts each account’s pages and checks sequence, amount and ownership.
2. Seal the generation and its account index atomically. Repeating the same input returns the original receipt. Changed input for a sealed generation conflicts.
3. Remove a resource, duplicate an account, change a page total or interrupt the second index write. The tests require zero partial publication.

**Remaining work** includes approved source layouts, native PDF and AFP ingestion, production line-data parsing, full original stream preservation, resumable large batches and independent page reconciliation at scale. The current fixture uses structured text rows and a bounded in-memory run.

## P2.3 · Reprint S-018

1. Read only page 2 for the authorised account. The engine checks the generation seal, statement index and full reprint digest, then returns the exact page bytes and their digest.
2. Issue generation 2 with a changed heading. Place S-018 from generation 1 on hold, expire that generation and compare the original page bytes again. The unheld neighbour becomes unavailable.
3. Restore a protected local copy. The held statement is still readable, and its neighbour remains unavailable. Removing the hold hides the expired statement.

**Remaining work** includes frozen binary fonts and overlays, visual comparison with source renders, governed physical disposal, independently managed recovery and the approved AWS contract run. The current reprint is deterministic text. Expiry controls visibility and retains the stored generation.

## Isolation and boundaries

Only an explicit `sqlite(path, { phase2:true })` exposes `repository(...).workflows`. The standard browser server, normal development database and AWS adapter remain outside this experiment. The new service uses the existing actor, policy callback, audit journal, preservation table and writer generation. Production use requires the [four Phase 1 decisions](phase-1-closeout.md) and the complete [Gate 2 requirements](acceptance.md#p2--working-documents-and-archives).

[Working copy implementation](../apps/api/phase2.js) · [Statement implementation](../apps/api/statements.js) · [Regression tests](../tests/phase2.test.js)
