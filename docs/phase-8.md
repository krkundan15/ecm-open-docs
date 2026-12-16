# Phase 8 · Replacement readiness

**Synthetic local rehearsal · Gate 8 open · Continue coexistence**

[Acceptance register](acceptance.md#p8--replacement-readiness) · [Roadmap](ContentDesk-Roadmap.md#p8) · [Capacity prerequisites](phase-7.md) · [Recognition](phase-4.md)

The exercise checks a measurement method, a working repository, a statement archive and a reversible authority switch. Both comparison arms use the same ContentDesk code. The measurements show local run variation. No incumbent system, matched cost or independent production environment was available.

## Review one case at a time

1. Use Node 24 and Chrome. Open [ReviewPhase8.cmd](../ReviewPhase8.cmd) or run `pnpm run review:phase8` from the project root. Confirm **Test 1 of 15** is paused.
2. Choose **Approve & run test**. Check the screenshots and **Inspect measured output** for that case. Only one approved case can run. Each paired workload is one case with both arms required for a comparison.
3. Choose **Accept & continue** to leave the next case paused. **Reject & hold** records a discrepancy. Use **Approve retry** after investigation. Only a passing result can be accepted.
4. Use **Accept & finish** for the last result. Review the decisions under **Review log** or in `.local/reviews/`. Reload preserves the active session. Closing the window ends it. The launcher starts a fresh session.

| Cases | Expected evidence | When to hold |
| --- | --- | --- |
| 1 and 3 | Admin-only desktop and phone journeys. Four pairs, 67 revisions, 96 statement pages, generation 3. Compare all three pages of statement R-1 in Chrome and check sign-out. | A pixel mismatch, unexpected authority or report visible after sign-out |
| 2 and 4 | Original v2 page 2, nine compatible first digits, empty manual input, unchanged checksum and no second capture | An inferred digit, changed bytes or an automatic note |
| 5 | Twelve pairs with separate fresh and warmed results. The release decision stays open. | Missing pair, changed controls or unsupported replacement claim |
| 6–8 | Frozen plan, lower confidence bound direction, pinned version, checkout, access and event replay | A missing sample accepted, duplicate event effect or unauthorised read |
| 9–10 | Reject missing, duplicate, mismatched and misallocated pages. Reprint and verify the held statement after restore. | A control mismatch, missing hold or expired unheld record still readable |
| 11–14 | Block unmatched comparisons, replay in both directions, contain a damaged return copy and reject expired admin sessions | Any dual writer, lost receipt or stale authority accepted |
| 15 | Keep every failed scan in the denominator and show ambiguity on the original data | A dropped example, guessed value or recapture counted toward accuracy |

A passing developer check confirms the stated software behaviour. It cannot accept a manual test, approve a service exception or grant a release decision.

## Inspect the product

Run `.\ContentDesk.cmd` in an interactive terminal. Open the [local workspace](http://127.0.0.1:4173/), select **Admin login** and enter the temporary code from the terminal. Keep the code out of files and screen captures.

1. Check **Product integrations**. The comparison is isolated. Both external baselines are unavailable.
2. Choose **Run paired rehearsal** under **Replacement readiness**. The service runs a fixed synthetic plan in a worker and checks the admin session again before releasing the result. No browser-provided workloads or storage paths are accepted.
3. Expand **Switch and reversal**. Review the order of the freezes and reconciliations. Look for 33 changes forward, two back and zero missing or duplicated revisions.
4. Open **Compare a restored statement**. Switch from page 1 to 2 and 3. Check identifiers, page numbers, text, amount and overlay on each issued reference and returned copy. This covers the synthetic line-data layout only.
5. Open **Paired measurements**. Inspect the plan hash, separate scenarios, targets and lower bounds. Consult **Evidence still needed** before any release discussion. **Service performance** records the worst verified retrieval p99 of each rehearsal under the local five-second alert budget. An exception decision applies only to that performance window.
6. Sign out and confirm the report clears. A session expires after 15 minutes.

## What is measured

The extended [trial runner](../scripts/phase8-trials.js) uses six pairs per condition. The shorter interactive rehearsal uses two. The [protocol](../apps/api/operations/comparison.js) fixes the runtime, seeded order, client, fixture sizes, protection and thresholds before testing. A fresh fixture gets no explicit warm-up. A warmed fixture first reads the eligible documents and statement pages. OS caches are uncontrolled. Both arms run serially in Node on one host with generative AI off.

| Measurement | Local timing boundary | Required lower 95% bound in a matched trial |
| --- | --- | --- |
| Working retrieval | 100 reads during a staged cell move. Record service p99 and p99 including an independent byte and hash check. | 20% less verified p99 time |
| Recovery | Restore an authenticated SQLite snapshot, verify all 32 statements, the pinned attachment and both original revisions. Backup creation is excluded. Cell mirror verification is recorded separately. | 25% less time |
| Statement load | Reconcile and seal 32 three-page statements with 158,592 cents in control totals. Divide the count by seal time and convert to an hourly rate. | 20% more reconciled statements per hour |
| First authorised page | 100 first-page requests per run. Record both service p99 and p99 including the independent reference and checksum comparison. | 20% less verified p99 time |

Each pair yields one relative improvement. For latency, subtract the trial-to-control ratio from one. For throughput, subtract one from that ratio. Resample whole pairs with replacement 2,000 times within each condition. The fifth percentile of the resulting mean improvements is a one-sided 95% lower bound. The short run and repeated local content limit inference. A projected hourly rate from a small in-memory batch cannot establish sustained capacity. Only equally provisioned systems with equivalent protection and successful throughput can support a replacement claim.

### Local run on 16 December 2026

All 15 automated cases passed. The extended run used 24 local executions, 2,400 verified document reads, 2,400 first-page requests and 768 statements containing 2,304 pages. No confidence bound reached the proposed improvement threshold. The signed percentages below are lower bounds on relative change between two runs of the same code. They do not measure improvement over an incumbent.

| Scenario | Verified read | Recovery | Statement rate | Verified first page |
| --- | ---: | ---: | ---: | ---: |
| Fresh | −7.97% | −5.27% | −29.81% | −27.75% |
| Warmed | −25.58% | −18.72% | −42.20% | −52.03% |

## Cutover and incident procedure

The [joint rehearsal](../apps/api/operations/readiness.js) uses one coordinator and four local cells. Actions are interleaved inside one worker. It begins with 32 working records. It isolates a populated cell, ingests a batch, checks another tenant, serves interactive reads and migrates 32 verified reprints plus one changed revision. The source freezes during final replay. Ownership changes only after the ledger and both copies agree.

Two destination changes are accepted after the switch. The reverse operation freezes the destination before replaying both to the old source. It verifies all 67 revisions and their stable evidence IDs before advancing the routing generation. Inactive copies cannot serve requests. Old leases remain invalid after reversal.

If the destination fails before the forward switch, retain the source route. If the return copy fails after cutover, retain the destination route and preserve its accepted writes. Isolate the damaged copy, restore from verified data and repeat reconciliation before any new authority switch. The separate fault test checks that a corrupt mirror cannot take authority and the valid writer can still accept the next revision.

## Single-scan accuracy

The fixed Phase 4 inputs and scoring remain unchanged. All four cohorts scored 90/100, or **360/400**. Every missing first digit is fully covered. The audit recreates each affected raster and checks its SHA-256 against the original. Changing only the hidden digit yields the same image for all nine supported tens digits. A score of 98% would require 392 correct notices. The missing 32 additional readings cannot be established from these pixels alone.

In **Evidence review**, open version 2, page 2. Choose **Recognise page**. Inspect the crop and the visible-row count. The first digit remains unknown. Reprocessing the same page never supplies a second image. Resolve a case only against an authoritative business record and preserve any manual observation separately.

The updated reader compares surviving strokes when a contiguous block covers four or more rows of a printed digit. It requires at least two visible rows, one exact match and no other digit within one pixel. All proposals need human review. A separate sensitivity experiment covers four through seven rows on 180 synthetic pages per setting. Its results never enter the original score. The scan manifest records both the previous and current readings, including unresolved values.

| Rows covered in the separate stress set | Previous exact | Updated exact | Unknown | Incorrect proposed value |
| --- | ---: | ---: | ---: | ---: |
| 4 of 7 | 0 | 94 | 86 | 0 |
| 5 of 7 | 0 | 68 | 112 | 0 |
| 6 of 7 | 0 | 0 | 180 | 0 |
| 7 of 7 | 0 | 0 | 180 | 0 |

## Reproduce and qualify

Run `node --test`, `node scripts/verify-phase8.js` and `node scripts/verify-phase4.js`. The automated Phase 8 run uses the same case executor as the review and stores a frozen `protocol.json`, `evidence.json` and `scan-manifests.json` under a unique `.local/phase8/` folder. It writes a failure record if a case fails and rejects a source change during the run. The test databases, encrypted backups and temporary keys are disposable.

Before a release decision, establish the Phase 7 cell limit and obtain independent approval of a matched plan. Measure the actual working and archive baselines with controlled cold and warm caches, equal successful throughput, all in-use integrations, realistic document and archive formats, full nightly loads, production protection levels, equivalent cost and error rates. Local event replay uses a synthetic consumer. Independent reviewers must check all mandatory behaviours and every confidence threshold. Retain coexistence for any unproven scope.

No AWS provisioning is part of this exercise. Any later billable test requires an approved window, scoped inventory, destroy script and verified teardown including backups.
