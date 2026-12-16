# Phase 6 · Enterprise operations rehearsal

**Local synthetic build · 16 December 2026 · Gate 6 open**

[Acceptance register](acceptance.md#p6--enterprise-operations) · [Roadmap](ContentDesk-Roadmap.md#p6) · [Officer study still required](phase-5.md) · [Fixed-form recognition](phase-4.md)

The local build exercises recovery, administration and a million physical revisions. An operator can rehearse failures without changing customer records. Performance exceptions, automatic test passes and human acceptance of a test each have separate records. None grants production approval.

## Review one case at a time

1. Use Node 24 and Chrome. Keep 1 GB free on the local temporary drive. From the project root open [ReviewPhase6.cmd](../ReviewPhase6.cmd) or run `pnpm run review:phase6`. No AWS sign-in is needed.
2. Confirm **Test 1 of 18** is paused. Choose **Approve & run test**. Inspect the screenshots and **Inspect measured output**. **Accept & continue** unlocks the next case, which stays paused. Use **Reject & hold** for a discrepancy. A failed or held case requires **Approve retry** and a passing run.
3. In cases 1–4 inspect admin recovery and same-page review at desktop and phone sizes. Each browser runs against a disposable store. In case 5 wait for the encrypted inventory to close, reopen and reconcile. Check both tenant rows.
4. Cases 6–8 cover the three single-scan checks. Cases 9–13 check inventory, measurement boundaries, aborts, role separation and retry effects. Cases 14–18 check acknowledgement, standby lag, preservation rules, corruption and the complete rehearsal. **Accept & finish** records the final decision.
5. Review the session log in `.local/reviews/`. Refresh retains the current session. Closing the review ends it. Reopening the launcher creates a new session.

For separate automated verification run `node --test` and `node scripts/verify-phase6.js`. The latter invokes the same 18 checks in isolation, records checkpoint counts and writes `evidence.json` and `scan-manifests.json` under a unique `.local/phase6/` directory. It never accepts a manual review. It rejects a build that changes during the run. The manifests contain synthetic labels and image hashes for the new comparisons. The original cohort digests can be reproduced with `benchmark(cohort,{recapture:false})` in [phase4-quality.js](../scripts/phase4-quality.js).

## Inspect the product

1. Run `.\ContentDesk.cmd` from an interactive terminal. Open the [loopback workspace](http://127.0.0.1:4173/). Choose CUST1001, **Evidence review**, **4 · Single scan** and page 2. Run recognition. Select **Notice in words** to inspect the second region of the same image. The original still shows `?0 DAYS BEFORE RENEWAL`. The suggestion reads `60 DAYS BEFORE RENEWAL`. Verify it manually. No note should appear until an officer records a decision.
2. Return to the workspace and download a specific revision. An exact metadata request appends `/metadata` to the revision URL. The service checks customer access and verifies the revision before returning its public metadata.
3. Open **Admin login** and enter the temporary code from the terminal. Keep it out of files and screenshots. Review integrations and service performance. Select **Refresh** after generating requests. The session lasts 15 minutes.
4. Choose **Run isolated rehearsal**. Inspect the timeline for nine acknowledgements, key rotation, a shadow index rebuild with direct reads, four completed jobs in five attempts and five contained failures. Expect **8 restored**, **0 lost receipts**, **0 duplicate effects**. One record was deliberately disposed of after expiry. Confirm the hold, revocation and deletion survive recovery. Sign out and verify the report disappears.
5. If a performance row is pending, investigate the affected operation and sample size. Enter the reason and either reject the exception or approve it for that snapshot only. An updated snapshot requires fresh review. A missing measurement blocks the decision. Approval never changes the measured values or closes a release gate.

## Single scan accuracy

Exact match requires the entire notice string. Every unknown and incorrect value counts against the denominator. Each comparison used zero recaptures. The same-page form adds information to future originals and cannot recover a legacy page that lacks it.

| Synthetic condition | Comparison | Updated result | 98% target |
| --- | --- | --- | --- |
| Frozen cohorts 0–3, whole first digit covered on every tenth page | 90/100 per cohort | 360/400 (90%) | Missed |
| Original layout, development cohorts 6–7, one ink streak on every tenth page | 94/100 per cohort before repair | 200/200 (100%) | Development only |
| Original layout, fresh cohorts 8–9, one ink streak on every page | 32/100 and 35/100 before repair | 99/100 and 98/100, or 197/200 (98.5%) | Met on this set |
| Revised layout, cohorts 4–5, same full occlusion plus printed words | 90/100 per cohort without words | 200/200 suggestions (100%) | Met on this set |

The partial comparison uses identical input bytes for both readers. Each set includes rotation, skew and nine pixel flips per image. On a solid streak crossing both character margins the reader excludes at most two damaged rows. A unique exact digit match on the surviving strokes is eligible for review. One noisy pixel is allowed only when the next closest digit differs by at least three pixels. Ties remain unknown. In cohorts 8 and 9 three values remained unresolved and counted as errors. The 95% Wilson intervals are 94.6–99.8% and 93.0–99.4% respectively. Both point estimates meet the target, but more independent examples are needed to establish the true rate.

For the revised layout the words must be clean and consistent with visible digits. A conflicting amount of notice, a handwritten amendment or unsupported wording prevents a suggestion. The original crop and words have independent coordinates on the same verified revision. Version 3 retains the older two-capture workflow and is excluded from single-scan scoring.

Nine distinct notices from 10 through 90 days in tens produce byte-identical images when the tens digit is fully covered. The reader keeps the unknown digit visible. Route these cases to manual resolution against an authoritative source. Do not infer the digit from the benchmark seed, file order or another unrelated field. Keep P4.2 open for this class. Before broader use, test independently labelled forms by document family, damage and language, including conflicts and missing words. These fixed-form results do not establish accuracy for arbitrary PDFs, photographs or handwriting.

## P6.1 · Service levels and physical inventory

The disk exercise creates 500,000 logical documents with two encrypted revisions each across two tenants. The 1,000,000 physical objects are individual SQLite BLOBs in one temporary file. They contain short synthetic text, with zero rendered pages and zero derivatives. Each record uses AES-256-GCM bound to its tenant, document and version. After a read-only reopen, the verifier checks every identifier, authentication tag, SHA-256 digest and expected byte sequence. It samples 5,000 metadata reads and 5,000 warm downloads per tenant. The key and temporary file are retired after the exercise.

The verified inventory contained 63,555,580 original bytes and 91,555,580 encrypted bytes including nonces and tags. The SQLite file occupied 203,591,680 bytes. See the volume entry in the local evidence for the per-tenant latency distributions.

The admin console keeps current UTC month totals separately from the most recent 100 eligible requests. Exact metadata, warm originals up to 2,000,000 bytes and larger originals have separate monthly rows. Latency measures server time to a verified response buffer, rounded up to milliseconds. A premature close counts as a failure. Ordinary 4xx responses are excluded except 408 and 429. Reports show the nearest-rank p99. The benchmark measures direct local store access. Neither timing captures network delivery to a client.

The formal target is at least 99.95% successful verified deliveries for a full month, warm p99 at most 5 seconds, exact metadata p99 at most 500 ms and zero duplicate workflow effects. Record larger downloads and archive restores separately. The large-read 10-second value is a local alert setting. Exercise realistic traffic with rotations, reindexing and background work together. Obtain client-side timings and independently reconcile delivery receipts before assessing the gate.

## P6.2 · Recovery and incident procedure

The local worker uses three temporary databases and a separate hash-chained control journal on one machine. Keys, journal head, identity registry and sessions live in the process. Synthetic operator, reader, exporter, custodian, key administrator and identity administrator roles separate privileges. Recovery and key operations cover the whole rehearsal. ETL, recognition and search queues simulate effects with a tenant-scoped ledger. Failure controls stay inside the worker. This exercise cannot establish independent zone recovery, real external effects or resilience to loss of the host.

| Trigger | Immediate owner and action | Condition for resuming |
| --- | --- | --- |
| Lost primary or integrity error | Service reliability lead fences traffic and captures the last acknowledged receipts. Restore into isolation. | Verify all expected revisions and replay holds, revocations and disposals. Reject a broken journal, unexplained objects or missing protected copy. |
| Missing key, storage or catalogue | Key administrator and storage operator restore the dependency and independently review the failed read. | Revalidate authentication tags and digests. Repeat the isolated recovery before reopening. |
| Queue or model failure | Workflow owner pauses affected work. Preserve the job identifier and use manual verification when inference is unavailable. | Reconcile attempts against unique effects and check for unsupported decisions before resuming. |
| Permission or preservation failure | Identity administrator and records custodian stop affected access and disposition. Escalate to security. | Confirm the revoked user is denied, the held record survives and the disposed record is absent on every serving copy. |
| Latency or delivery breach | On-call service reliability lead records the time, tenant, operation, counts and impact. Escalate to the service owner. | Reproduce with synthetic records, remediate and collect a fresh sample. Retain the admin decision and evidence. |

For zero-loss classes require two verified copies before acknowledgement. The zone target is recovery in 15 minutes with zero lost acknowledgements. Only approved asynchronous classes can use a four-hour recovery target with at most 15 minutes of data loss. The drill uses a simulated clock for retention and lag, and a local timer for recovery steps. Require an independently timed failover with managed identity, queues, keys and separate failure domains before expanding the pilot.

## Metering and exit decisions

Use attributable spend for the same period and tenant as each denominator. Multiply read spend by 1,000 and divide by verified reads. Divide extraction spend by accepted fields. Multiply statement spend by 1,000 and divide by issued statements. Divide storage spend by retained decimal terabytes. A missing cost or empty denominator yields `null`. No AWS infrastructure was provisioned or priced in this run.

Before formal entry complete Gate 5, including the 12-officer study, and approve a costed test window. Prepare a scoped inventory and destroy script before any billable provisioning. Tear down on success or failure and verify retained versions and backups. Keep budget and credit monitoring intact. A local pass leaves the full-month service trial, physical site recovery, independent operational review and cloud cost reconciliation open.
