# Phase 7 · Cell capacity

**Local synthetic rehearsal · 16 December 2026 · Formal Gate 7 open**

[Acceptance register](acceptance.md#p7--cell-capacity) · [Roadmap](ContentDesk-Roadmap.md#p7) · [Phase 6 service objectives](phase-6.md) · [Recognition evidence](phase-4.md)

A cell groups documents with a catalogue, search index and recovery copy. This exercise checks what happens when a busy partition changes cells or a serving copy fails. It runs on one machine using four local cells. The 100-million-document candidate, supported occupancy and cost per cell remain unverified.

## Individual Playwright review

1. Use Node 24 and Chrome. Keep 1.1 GB free on the system temporary drive. Open [ReviewPhase7.cmd](../ReviewPhase7.cmd) or run `pnpm run review:phase7` from the project root. No cloud profile is needed.
2. Verify **Test 1 of 16** is paused. Choose **Approve & run test** for that case only. Inspect each captured screen or expand **Inspect measured output**. Check the values below.
3. Choose **Accept & continue** to leave the next case paused. Choose **Reject & hold** if the evidence differs. A failed or rejected case needs a passing **Approve retry**. The final step uses **Accept & finish**.
4. Inspect **Review log** or the local JSON in `.local/reviews/`. Reload preserves the active review. Closing the window ends this session. The launcher starts a fresh one.

| Cases | What to inspect | If the check fails |
| --- | --- | --- |
| 1 and 3 | Desktop and phone admin sign-in, four cells, 823 documents, 42 verified report pages, 14 incomplete searches, two fenced writers, sign-out | Check the worker, integration inventory and session expiry. Keep the result on hold if a signed-out user can read a report. |
| 2 and 4 | The original v2 image, an empty review input, a visible unknown digit, rejection of a placeholder and unchanged SHA-256 | Leave the field unconfirmed. Check the exact revision and field polygon before repeating. |
| 5 | Back up one million local encrypted revisions, remove the disposable source, restore and verify all one million | Check the free space, receipt and first digest failure. A failed restore blocks expansion. |
| 6 | Three load stages, 10,000 base documents, 10,440 final active revisions, 210 verified report pages, 60 OCR jobs, two moves and simulated outages | Inspect tenant latency, coverage, backlog and the route generation. Keep the last verified source serving if the move fails. |
| 7–10 | Restore checks, authorisation before ranking, slow indexing, OCR gaps, admin access and concurrent worker rejection | Reconcile permissions and queue state. Exclude no failed read from the run. |
| 11–14 | Stable references, stale writers denied, corrupt target blocked, secondary reads, scoped queue pressure and cell isolation | Isolate the affected cell, verify the receipt ledger and repeat the reversal. |
| 15–16 | All original failures retained, alternative rasters compared, partial repair tested separately and total loss flagged across rotations | Review the scan manifest. Passing the abstention test leaves original OCR quality open. |

## Admin walkthrough

Run `.\ContentDesk.cmd` in an interactive terminal and open [the local workspace](http://127.0.0.1:4173/). Select **Admin login**. Enter the short-lived development code displayed by the process. Keep the code out of logs and screenshots.

1. Inspect **Cell capacity** under product integrations. Select **Run four-cell test**. One isolated worker can run at a time. It uses disposable synthetic records and never moves the application’s records.
2. Compare the four active document counts. Bar length is relative to the busiest cell. No bar represents spare capacity. Inspect the first 25 authorised results and five-minute indexing percentage for each tenant. Pending scans, indexing gaps and unavailable cells make coverage partial.
3. Expand **Partition moves and recovery**. Check generations 2 and 3, replayed revisions, the verified mirror and the queue guard. The smaller interactive demonstration uses 640 base documents and 12 OCR jobs.
4. Review exceptions under **Service performance**. The cell metric records the slowest tenant search p95 per run. The shared window shows p99 of those observations. A failed local objective also records a failure. Review pending exceptions with a reason. Approval covers only the measured window and cannot close Gate 7. Sign out and check that the report disappears.

## Workload and integrity

The [capacity driver](../apps/api/operations/capacity.js) increases the population to 200, 800 and 2,500 base documents per cell in the extended run. The two tenants each have four partitions. Revision bytes use AES-256-GCM, scoped keys and identity-bound authentication. The temporary search index contains synthetic text. The SHA-256 evidence reference covers the partition, document, version, size, content digest, access flag and kind and stays stable through relocation.

- **Backup** performs an offline copy of the closed, temporary SQLite file. The verifier removes that run’s source, restores to a new file, reopens it read-only and checks expected bytes, order, authentication tags and digests for 500,000 documents with two revisions each. The same process retains the key. This tests local restore integrity only.
- **Search** checks tenant scope, access flags and the latest receipt before selecting hits. It merges deterministic per-partition results into a page of 25. Search timing ends before the independent receipt comparison. Incomplete queries are counted separately. Deferred recognition time includes document intake and the coverage probe. Text indexing time measures availability through insertion into the local index.
- **Mixed traffic** exercises a 42-version document, uneven report batches, skewed reads, a 2,000,001-byte original, a tenant index rebuild and native fixed-form recognition. The driver interleaves work in a single background worker. Its short nightly fixture is a bounded sample. It does not model a full production night, sustained parallel demand or an external scheduler.
- **Move** stages the active partition on the destination, then accepts additional source revisions. A transaction checks the old generation, replays writes, verifies both destination copies and switches ownership. Stale leases fail even after the reverse move returns to the original cell. Inactive copies are excluded from logical counts. A bad destination leaves the old route active.
- **Recovery** isolates one cell and separately switches another to verified secondary reads. Writes pause until both copies are available. Search marks affected coverage incomplete. Fifty verified peer reads test an unaffected partition. The exercise uses one SQLite coordinator with eight attached stores on one host. It cannot establish independent failure domains or distributed fencing.
- **Pressure** rejects queued item 129 for a single partition at the configured 128-item guard. The early warning is 89 items, rounded down from 70%. This guard is a deliberate local setting. No physical capacity limit was reached. Final occupancy includes the extra 128 pressure-test documents.

## Measured local results

The 16 December automated run restored and verified 1,000,000 revisions from a separate local backup in 6.48 seconds including backup, restore and reconciliation. This timing excludes initial population and includes no network transfer. The separate four-cell run finished with 10,399 active documents and 10,440 revisions. Each direction of the move replayed 55 revisions. The old generation was rejected twice. Secondary verification covered 2,676 revisions in 23.88 ms. All 210 report pages were checked and 60 scan jobs completed.

| Tenant | Verified reads | Metadata p99 | Warm read p99 | Eligible text within five minutes | Complete queries | First 25 results p95 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| North | 439 | 0.76 ms | 0.71 ms | 5,209 of 5,209 | 73 | 9.08 ms |
| South | 176 | 0.94 ms | 0.91 ms | 5,171 of 5,171 | 37 | 10.01 ms |

The driver separately flagged 62 incomplete searches, one for each pending scan and two during failure injection. Aggregate load throughput fell from 3,275 to 2,481 to 1,519 revisions per second over the three steps. This is a reason to profile the indexing and backlog queries at higher volumes before proposing a cell size. The short, synchronous tests do not demonstrate sustained service levels.

| Cell | Active documents | Active revisions | Original bytes | Report pages |
| --- | ---: | ---: | ---: | ---: |
| 1 | 2,635 | 2,676 | 721,638 | 120 |
| 2 | 2,673 | 2,673 | 721,700 | 30 |
| 3 | 2,545 | 2,545 | 718,756 | 30 |
| 4 | 2,546 | 2,546 | 2,718,757 | 30 |

## Degraded scans

Open **Evidence review** for CUST1001, select version 2, page 2 and choose **Recognise page**. The unknown first digit remains visible on the original crop. The review value starts empty and the service rejects a notice containing a question mark. Confirm a number only from independent authoritative evidence and document the source. An officer’s note cannot raise the single-scan OCR score.

| Synthetic population | Exact matches without recapture | Interpretation |
| --- | --- | --- |
| Unmodified Phase 4 cohorts 0–3 | 90/100 in each, 360/400 overall | Below 98%. Forty unknowns remain errors. |
| Two covered rows, development cohorts 10–11 | 100/100 and 99/100 | Separate repair development set |
| Two covered rows, fresh cohorts 12–13 | 100/100 and 100/100 | Meets the point target for this partial damage only |

The [audit](../scripts/phase7-scans.js) compares all original benchmark fingerprints to the previous run. For each miss it alters only the first digit before applying the identical damage, rotation, noise and skew. Each of nine alternatives has the original image hash. All 35 pixels in the missing digit are solid ink. Guessing from the amount, amendment, generator seed or family order would introduce unrelated information. No second image or redesigned form is used here.

The updated reader can exclude adjacent solid rows without ink in the margins. It considers both possible placements when a genuine stroke touches the mask, rejects ties and flags repairs for review. Full coverage still yields an unknown. The new sets cover two of seven rows on every page. Each fresh cohort’s 95% Wilson interval is about 96.3–100%. These fixed-form examples cannot establish a minimum true accuracy on general enterprise scans.

## Automated evidence and remaining gate

Run `node --test` and `node scripts/verify-phase7.js` from the root. The latter uses the same case executor in disposable sessions without making approval decisions. The run directory under `.local/phase7/` holds the build fingerprint, results, measured distributions, move and recovery evidence in `evidence.json` and per-image evidence in `scan-manifests.json`. Files stay local. The verifier rejects a source change during execution. It also repeats the Phase 6 fault and retry rehearsal.

Before assigning a production size, complete the earlier gates and independent cost review. Exercise sustained peak and full nightly loads at increasing volumes and repeat the full-month service objectives. Require 99.95% verified delivery, warm p99 within five seconds, metadata p99 within 500 ms, at least 99% of eligible text indexed in five minutes and search p95 within two seconds. Check receipt integrity, recovery, skew and spare failover capacity separately. Plan at 70% of the first measured limiting resource. Keep the supported size and price unassigned until these checks pass.

No AWS resources or costs were created by this local exercise. Any future billable qualification needs a scoped inventory, a destroy script, a costed window and verified teardown including retained copies and backups. Preserve the existing budget and credit monitoring.
