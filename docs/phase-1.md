# ContentDesk · Phase 1

**Local engine checks passed · Gate 1 remains open**

16 December 2026 · Node 24 · Synthetic data only

[Resolve the four outstanding approvals step by step](phase-1-closeout.md) · [Phase 2 local development](phase-2.md)

[Results](#results) · [Try it](#try-it) · [Recovery](#recovery) · [Sign-off](#sign-off) · [Roadmap](ContentDesk-Roadmap.md#p1) · [API contract](architecture.md)

**10,000 documents** across two tenants produced **15,000 revisions**. The recovery drill verified every original, matched every receipt and found zero cross-tenant disclosures in 5,000 attempted reads.

```mermaid
flowchart TD
    A[Check customer and operator rights] --> B[Resume from saved offset]
    B --> C{Complete file and matching SHA-256?}
    C -->|No| D[Keep private for retry or review]
    C -->|Yes| E{Inspection and current rights pass?}
    E -->|No| D
    E -->|Yes| F[Commit revision, receipt, audit and work together]
    F --> G[Read exact version and verify bytes]
    F --> H[Deliver work and record progress]
    F --> I[Protect snapshot and reconcile restore]
    G --> J[Recheck access before release]
    style F fill:#d9f5e9,stroke:#127459,color:#083d32
    style D fill:#fff1d4,stroke:#a36512,color:#542c00
```

## Walk through the tests

**Windows with the bundled Codex runtime** · If PowerShell cannot find Node or pnpm, run these commands from the project root for steps 1 and 2. On a fresh checkout, run `.\scripts\pnpm.cmd install --frozen-lockfile` before verification.

```powershell
.\scripts\pnpm.cmd exec node -v
.\scripts\pnpm.cmd -v
.\scripts\pnpm.cmd run verify:phase1
```

Open the [interactive report](verification.html) in a browser. It shows a saved run. The [acceptance register](acceptance.md) defines the decision for every phase. Use the dropdown for later phases and **Next check** for each test in order.

1. **Prepare the local project.** In PowerShell at the repository root, run `node -v` and `pnpm -v`. Expect Node 24 and pnpm 11. On a fresh checkout run `pnpm install --frozen-lockfile`. Browser checks use local Chrome and Playwright, either installed locally or in the bundled Codex runtime on this machine.
2. **Generate fresh evidence.** Run `pnpm run verify:phase1`. Wait for the last line before reopening [verification.html](verification.html). Check the run timestamp and compare the 12-character build fingerprint with the console. If a run was interrupted, discard the old result and rerun.
3. **Read the output below in order.** Expand **Inspect raw evidence** for individual names, measured counts and byte offsets. Negative tests pass when the expected refusal occurs. For example, a denied cross-tenant read is a successful protection check.
4. **Investigate a failure.** Run the individual command in the failing step. Preserve the error and the ignored `.local/phase-1.json` run record outside source control before repeating. Record the criterion, build, observed versus expected result, cause and reviewer. Fix the cause and repeat the full suite. Never count an omitted or skipped case as passed.
5. **Make the decision.** Expect `Phase 1 local checks PASS · Gate 1 OPEN`. Review P1.A–P1.D individually. Capture signed evidence for every outstanding row before formal Phase 2 entry. The isolated Phase 2 work can proceed locally. No button grants release approval.

| Step and command | Output for this build | What to verify |
| --- | --- | --- |
| [P1.1](verification.html#P1.1) · `node --test tests/documents.test.js` | 8 passed | Compare v1 before and after restart. Changed bytes and unauthorised reads must be blocked. |
| [P1.2](verification.html#P1.2) · `node --test tests/engine.test.js` | 9 passed | Losing a response returns the original receipt. A transaction failure leaves no visible revision. |
| [P1.3](verification.html#P1.3) · `node --test tests/intake.test.js` | 8 passed | Changed intent, gaps, digest mismatch and revoked sessions must fail. A retry cannot create a second receipt. |
| [P1.4](verification.html#P1.4) · `node --test tests/recovery.test.js` | 5 passed | Verify held copies survive cleanup, stale writers stop and damaged restores leave no destination. |
| [P1.5](verification.html#P1.5) · `node --test tests/aws-offline.test.js tests/lifecycle.test.js` | 7 passed | Verify simulated version pinning, failed publication, preview-only behaviour, ownership checks and teardown after failures. |
| [P1.6](verification.html#P1.6) · `node --test tests/scale.test.js tests/verification.test.js` | 5 passed | Check arithmetic and demonstrate that skipped checks, missing metrics and incomplete layouts fail verification. |
| [P1.7](verification.html#P1.7) · `node scripts/qualify-local.js` | PASS and 18 matching counters | Match each measured value against the target, especially all six zero-discrepancy rows. Restore time is informational. |
| [P1.8](verification.html#P1.8) · `pnpm run verify:phase1` | Desktop and phone passed | Offsets are 0 → 1,048,576 → 1,048,576. The second attempt resumes after the interrupted chunk. Each case produces one verified revision. |

The first six steps cover Phase 1 regression tests. The last two are separate exercises. On a machine without browser tooling, `node scripts/verify-phase1.js --no-browser` records P1.8 as open and exits with a nonzero status. Each run regenerates `docs/verification-data.js` from fresh evidence and the acceptance register. Use `pnpm run verify:phase2` to include both phases. Keep the data file beside the HTML file. The fingerprint identifies the source and test inputs, including uncommitted changes. It is not a signed attestation.

## Results

| Local exercise | Evidence |
| --- | --- |
| Regression suite | **42 passed** including four [offline AWS tests](../tests/aws-offline.test.js) and three [storage lifecycle tests](../tests/lifecycle.test.js). No live clients or cloud credentials. |
| Working agreements | 5,000 documents with two versions each. Version 1 remained byte-identical after revision and restore. |
| Issued statements | 5,000 single-version synthetic text files. This checks exact retrieval. Archive indexing and reproduction of production report formats belong to later phases. |
| Tenant isolation | Both tenants use the same customer ID and share 2,500 document IDs. Shared IDs resolved to the correct tenant. All 5,000 requests for the other tenant’s private IDs failed. |
| Retry and conflict | 100 submissions replayed existing receipts. 100 competing edits conflicted. Simultaneous completion of the same operation produced one receipt and one work item. |
| Recovery | 15,000 distinct receipts, 15,000 authorised reads before backup, two matching audit checksums and 15,000 work items delivered after restore. Zero unmatched receipts, byte mismatches or outstanding uploads in the population run. |
| Browser | At 1440 × 900 and 390 × 844, the second chunk was interrupted. After reload the upload resumed at byte 1,048,576. Only one revision appeared and its bytes matched the file. |

The [restore results](verification.html#P1.7) include work delivery and isolation checks. The elapsed time excludes population and backup. Production recovery time, sustained throughput and billion-document capacity remain unmeasured.

## Try it

Use Node 24 and the locked project dependencies in the repository root. Run the full walkthrough above for browser results. These two commands isolate the regression suite and recovery drill.

```powershell
node --test
node scripts/qualify-local.js
```

The [qualification script](../scripts/qualify-local.js) ignores the development database. It populates an isolated in-memory store, protects a snapshot, closes the original, restores to a fresh temporary path and removes the restored database after verification. The browser checks are separate from these commands.

**Try an interrupted upload** with the [local launcher](../ContentDesk.cmd). Choose a synthetic file larger than 1 MiB and no larger than 10 MiB. In browser developer tools, throttle the network and reload after the first chunk. In the same tab select the same customer, file, title, category and base revision. ContentDesk resumes from the saved offset. Closing the tab loses the browser’s retry reference. No file bytes or session secrets are stored in the tab’s retry reference.

**Read the evidence** in VS Code with Markdown Preview Enhanced. The project enables live preview and synchronised scrolling with document scripts disabled. Use the command palette and choose **Markdown Preview Enhanced: Open Preview to the Side** if the preview is closed.

## Recovery

| Failure | Expected behaviour | Tests |
| --- | --- | --- |
| Network interruption | Repeating a matching chunk is safe. Gaps, conflicting offsets and changed intent fail. A completed retry resolves its original revision and receipt, even after a later edit. | [Intake](../tests/intake.test.js) |
| Policy changes | An expired or revoked synthetic session cannot continue. Changing and restoring rights invalidates an in-flight request. Downloads require a new check after audit. | [Intake](../tests/intake.test.js) · [Engine](../tests/engine.test.js) |
| Invalid content | The fixture checks PDF header and end marker, rejects a synthetic quarantine marker and fails closed on inspection errors. Uploaded bytes stay private until approval. | [Intake](../tests/intake.test.js) |
| Failed commit | SQLite rolls back the revision, audit and work together. A staged copy remains private. The next writer can advance the generation and prevent an older connection from committing. | [Engine](../tests/engine.test.js) · [Recovery](../tests/recovery.test.js) |
| Failed consumer | Delivery resumes from the last acknowledged batch per partition and consumer. Handlers must deduplicate by event ID. | [Recovery](../tests/recovery.test.js) |
| Damaged backup | Tampered copies, truncated authentication tags and wrong keys fail before any plaintext restore. An existing destination cannot be overwritten. | [Recovery](../tests/recovery.test.js) |

### Review abandoned uploads

Only trusted local code can call [maintenance functions](../apps/api/maintenance.js). The browser has no maintenance route. Committed originals have no deletion path.

1. Call `store.maintenance.review(pk)` for a trusted tenant and customer partition. Keep items marked `investigate` for manual review, including competing receipts or failed integrity checks.
2. Apply a document hold or an intake retention class with `preserve`. Synthetic minimum ages are one day for `standard` and 30 days for `extended`. A hold overrides age. These are test assumptions.
3. Only a reviewed `eligible` candidate can pass `discard(candidate, reviewer)`. The engine rechecks the candidate and hold under the write lock and records the decision in the same transaction. A discarded operation cannot be reused. Nothing expires automatically.

### Restore boundary

The [recovery helper](../apps/api/recovery.js) creates a temporary SQLite snapshot, encrypts it using AES-256-GCM and removes the temporary plaintext copy. The key and pre-backup audit checksums remain separately in process memory for the drill. The key is cleared after restore. A process exit loses that key. The drill covers revisions present at snapshot time. It provides no off-site recovery, independently retained audit ledger or guarantee for subsequent writes.

## Sign-off

- [x] Demonstrate immutable revisions, verified reads and receipt replay with synthetic data.
- [x] Exercise interrupted intake, hold-aware review, stale writers, consumer retries and protected restore locally.
- [ ] Agree workload definitions, retention schedules, success criteria and recovery objectives with the enterprise owners.
- [ ] Integrate enterprise sign-in, live entitlement sources, malware scanning and independently protected audit storage. The browser demo still uses one synthetic operator.
- [ ] Validate recovery from a separately managed copy under failure and measure the data-loss window.
- [ ] Complete a separately authorised private AWS contract run, including permissions, pinned versions, interruptions and reconciliation. See the [operating guide](aws.md).

[Back to results](#results) · [Product scope](product.md) · [Enterprise architecture](ContentDesk-Architecture.md) · [Development roadmap](ContentDesk-Roadmap.md)
