# ContentDesk acceptance criteria

[Guided verification](verification.html) · [Phase 1 instructions](phase-1.md) · [Roadmap](ContentDesk-Roadmap.md)

Every row is mandatory for its stated scope. P1.1 through P1.8 cover local evidence. P1.A through P1.D require [independent evidence](phase-1-closeout.md). A local pass leaves Gate 1 open. [Phase 2](phase-2.md) has partial, isolated service evidence. Later gates remain proposed and untested. If a requirement fails, stop that rollout, preserve the evidence, record the cause and rerun the failed scenario and all affected earlier checks. Missing, skipped, inconclusive or stale evidence leaves the decision open.

Before a trial, freeze the build, configuration, permitted workload, sample sizes, exclusions, thresholds and comparison method. Record run time in UTC, environment, dataset digest, raw counts, errors, exclusions, costs and the responsible reviewer. Divide successes by all eligible attempts, count timeouts as failures and report retries separately. Use nearest-rank percentiles per class and tenant. Zero eligible cases means untested. Repeat critical access, integrity, hold and recovery checks at every phase. Any unauthorised disclosure, silent corruption or lost protected acknowledgement blocks release.

The named owner collects evidence. Product confirms scope, security and records owners confirm controls, and operations confirms support and recovery. Record a dated decision, exceptions, corrective owners and retest date separately from automated results. A review tick never grants approval.

## P1 · Content engine

Owner — Content engineering lead. Use only disposable synthetic data. Keep the engine isolated until all local and independent checks pass.

| ID | Check | Exercise | Pass condition | Evidence or corrective action |
| --- | --- | --- | --- | --- |
| P1.1 | Exact versions | Save two versions, restart, request the first, race writers and corrupt equal-length bytes. | Original bytes and SHA-256 match. One writer wins. Wrong customer and tenant reads fail. Corruption blocks release. | Inspect the revision key and digest if any returned byte differs. |
| P1.2 | Atomic commits | Lose a response, break the outbox write, change grants during a 10 MiB read and inspect history. | Replay returns one receipt. Rollback exposes no revision or work. A private staged copy remains reviewable. Revoked reads release no bytes. History is bounded and ordered. | Match the receipt to the audit and work rows. Investigate any visible partial commit. |
| P1.3 | Resumable intake | Restart a partial upload, retry a chunk, race completion, substitute a receipt and revoke a session. | Only matching bytes resume. Gaps and changed intent fail. One receipt survives concurrent completion. Revocation and rejected content prevent publication. | Inspect the operation scope, offset and final digest. Preserve mismatched intake. |
| P1.4 | Recovery controls | Change a hold, restart a consumer, replace a writer and tamper with encrypted backups. | No held or ambiguous copy is discarded. A failed batch replays with stable event IDs. A stale writer cannot commit. Invalid restores produce no destination. | Check hold state, generation, acknowledgement cursor and authentication tag. |
| P1.5 | Offline AWS contract | Simulate version changes, interrupted publication, teardown and a failed build. | Pin and verify the stored version. A losing upload retains a private marker. Reject unsupported chunks. Release only the test stack created by that run, even on test failure. | Inspect simulated transactions, ownership guards and cleanup order. Live AWS evidence remains separate. |
| P1.6 | Verification controls | Test the report against missing metrics, skipped checks and incomplete evidence. Recheck scale arithmetic. | The verifier rejects absent or incorrect evidence. All regression files pass without skips. The capacity calculation counts only as arithmetic. | Repair the verifier before trusting a green result. |
| P1.7 | Population restore | Back up two tenants, close the primary, restore to an empty path and reconcile every revision against the independent manifest. | 10,000 documents, 15,000 verified revisions, receipts, reads and deliveries, 5,000 denied cross-tenant reads, 100 safe retries and 100 conflicts. Every discrepancy counter is zero. | Compare the observed and required columns. Stop at the first mismatch. Time is diagnostic only. |
| P1.8 | Browser recovery | Interrupt chunk two, verify no public record, reload and reselect the same file at desktop and phone widths. | Both layouts resume at byte 1,048,576. Exactly one revision per case matches all 1,049,476 bytes. No horizontal overflow. | Check the offset sequence, saved tab reference and verified file. Rerun both layouts. |
| P1.A | Scope approval | Review an agreement and an issued statement with records and workload owners. | Both owners approve identities, source inventory, permissions, retention triggers, storage locations, recovery time and loss limits before qualification. | Dated workload inventory and signed access and recovery matrix. |
| P1.B | Enterprise controls | Exercise real identity, entitlement changes, content scanning, quarantine review and audit protection with safe test fixtures. | Every access-matrix case matches. Zero releases after revocation or inspection failure. Every committed and released revision reconciles to independently protected audit records. | Security and records review of denied cases, scanner outage and independent audit reconciliation. |
| P1.C | Independent recovery | Disable the primary, recover a separately managed copy and reapply holds and revocations before reopening reads. | Meet every approved recovery time and loss limit. Lose zero protected acknowledgements. Resolve or explicitly retain every orphan with an owner. | Timed restoration log, signed manifest comparison and exception register. |
| P1.D | Private AWS contract | After separate authorisation, rerun the applicable custody suite and population checks against scoped private storage. | Same integrity and isolation thresholds as P1.1–P1.7, pinned versions, zero unverified releases and all interrupted writes reconciled. Missing adapter capabilities stay open. | Independent cloud evidence with build, region, permissions, fault results and costs. |

## P2 · Working documents and archives

Owner — Core platform lead. Local experiments are isolated. Formal entry requires Gate 1 approval. Keep unsupported cohorts at source.

| ID | Check | Exercise | Pass condition | Evidence or corrective action |
| --- | --- | --- | --- | --- |
| P2.1 | Working copies | Check out, cancel, race edits, refile under hold and change inherited rights on a released compound agreement. | All pinned elements resolve unchanged. One valid writer, zero extra releases and zero denied content in counts, exports or ordinary audit views. | Version graph, permissions matrix and event counts. |
| P2.2 | Sealed reports | Ingest every required format, interrupt a batch, remove a font and repeat an account key. | Every expected page appears exactly once in the correct statement. Counts and control totals match. Invalid runs never publish. | Page manifest, exception list and sealed generation receipts. |
| P2.3 | Reprints | Change the template, expire a batch and restore a held member. | Every approved historical reprint matches its frozen reference. All held items survive expiry and restore. | Render comparison and hold inventory. |

## P3 · Reversible migration

Owner — Integration lead. Enter after both Gate 2 paths pass. Keep source writes authoritative.

[Phase 3 local rehearsal and evidence](phase-3.md) · Synthetic checks only. Formal entry and release remain open.

| ID | Check | Exercise | Pass condition | Evidence or corrective action |
| --- | --- | --- | --- | --- |
| P3.1 | Import and export | Inventory, dry-run, copy, export and independently reopen in an empty destination. | Reconcile 100% of versions, lengths, hashes, links, effective rights, holds, report members and pages. Zero unexplained duplicates or omissions. | Signed source and destination manifests with a zero-difference report. |
| P3.2 | Failure and reversal | Fail a partition, change access, replay deltas and restore the original read route. | Only unfinished work resumes. Zero source mutations or silent permissions changes. Both historical example links resolve correctly. | Checkpoint log, route reversal and access diff. Quarantine discrepancies. |

## P4 · Verifiable recognition

Owner — Document intelligence lead. Enter with reconciled records. Keep failing classes under manual review.

[Phase 4 operator guide and measurements](phase-4.md) · Degraded scans remain manual. Formal entry and release remain open.

| ID | Check | Exercise | Pass condition | Evidence or corrective action |
| --- | --- | --- | --- | --- |
| P4.1 | Source fidelity | Reprocess rotated scans and handwriting, break an anchor, then disable recognition. | 100% of released citations open the correct revision, page and region. Broken references block automation. Authorised reads and manual annotations still work offline from recognition. | Anchor replay report and unchanged original hashes. |
| P4.2 | Field quality | Use held-out document families with absent fields, tables and low-quality scans. Score each class and language independently. | At least 98% exact match on printed critical fields including units and conditions. Count missing or invented values as errors. Every critical handwritten value requires human confirmation. | Label manifest, denominators, confidence intervals, correction and missed-field rates. Retest on an untouched set. |
| P4.A | Admin controls | Inspect integrations, inject a service delay, review the exception and sign out. | Only an authenticated administrator can see live metrics and decide a breach. Reject stale decisions, healthy-window exceptions, altered roles and expired sessions. | Preserve the measured miss, reason, administrator and exact window. An exception cannot override quality or custody requirements. |

## P5 · Complete workflow

Owner — Product lead. Enter with an approved agreement class and report layout. Keep failing channels supervised.

[Phase 5 local pilot and trial plan](phase-5.md) · Synthetic comparison complete. Officer study and formal approval remain open.

| ID | Check | Exercise | Pass condition | Evidence or corrective action |
| --- | --- | --- | --- | --- |
| P5.1 | Channel parity | Process 10,000 documents across two tenants through native UI, API and MCP. Revoke access and repeat after export and import. | 100% match on permitted facts, review states, citations and denials. AGR-204 opens v3, page 4, clause 7.2 in one action and retains the 60 calendar days and written notice requirement. | Cross-channel comparison, keyboard and phone replay, and historical link checks. |
| P5.2 | Safe decisions | Inject a newer amendment, unsupported answer, exhausted token budget, prompt injection and model outage. | Zero unsupported or stale critical publications, unauthorised transmissions or unapproved consequential changes. Manual verification remains available in every failure. | Decision log with source, reviewer, budget and refusal outcomes. |
| P5.3 | Usability | Counterbalance filing against Box and clause verification against the existing workflow with 12 officers. | Per task, at least 11 of 12 finish unaided, median time falls at least 25%, wrong approvals never increase and wrong-customer disclosures are zero. | Paired task times, completion counts and error register. |

## P6 · Enterprise operations

Owner — Service reliability lead. Enter after Gate 5 with a costed plan and one million physically stored synthetic objects.

[Phase 6 local rehearsal and incident guide](phase-6.md) · Synthetic checks only. Formal service levels and independent recovery remain open.

| ID | Check | Exercise | Pass condition | Evidence or corrective action |
| --- | --- | --- | --- | --- |
| P6.1 | Service levels | Run a full month of eligible online reads while rotating keys, rebuilding an index and retrying workers. | At least 99.95% verified delivery. For warm originals up to 2 MB, p99 first verified byte ≤5 s and exact metadata ≤500 ms. Zero duplicate workflow effects. | Separate larger and archived cohorts. Report request counts, histograms, physical inventory and unit costs. |
| P6.2 | Disaster recovery | Lose a zone and separately fail the catalogue, queues, key, storage access and model endpoint. | Zone recovery ≤15 min with zero lost acknowledgements. Approved asynchronous standby recovery ≤4 h with loss window ≤15 min. Zero-loss classes require two verified copies before acknowledgement. | Independent timeline, restored permissions, holds and deletion log. No pilot expansion on a miss. |

## P7 · Cell capacity

Owner — Platform lead. Enter after the million-object recovery drill and cost review. Treat 100 million logical documents per cell as a candidate.

[Phase 7 local rehearsal and checks](phase-7.md) · A local pass does not establish a supported cell size. Cost review and formal qualification remain open.

| ID | Check | Exercise | Pass condition | Evidence or corrective action |
| --- | --- | --- | --- | --- |
| P7.1 | Peak and nightly load | Combine interactive reads, migration, recognition, report loading and index rebuild across up to four cells. | Repeat Gate 6 targets. Index ≥99% of eligible text within five minutes. First 25 authorised results at p95 ≤2 s. Report incomplete coverage separately. | Load traces and backlog by tenant. Lower the ceiling on a miss. |
| P7.2 | Isolation and move | Move and reverse a live partition, fence the old writer, isolate a cell and lose a zone. | Exactly one valid writer, zero duplicate or lost revisions, all evidence IDs stable and unrelated tenants within objectives. Plan occupancy at most 70% of the measured limiting capacity. | Publish tested rates, bytes, document limit, skew, failover reserve, cost and recovery envelope. |

## P8 · Replacement readiness

Owner — Product director. Enter with independently reviewed, equivalent workloads and frozen thresholds. Disable generative AI in core comparisons.

[Phase 8 local controls and cutover guide](phase-8.md) · The paired synthetic trials verify the measurement method. Matched incumbent evidence and the formal release decision are outstanding.

| ID | Check | Exercise | Pass condition | Evidence or corrective action |
| --- | --- | --- | --- | --- |
| P8.1 | Working baseline | Run paired randomised cold and warm trials at equal successful throughput during migration. | All mandatory behaviours and integrations pass. Lower 95% confidence bound for improvement reaches 20% on p99 verified retrieval and 25% on recovery time. | Paired measurements, configurations, confidence method and failures. Missing baselines keep the claim open. |
| P8.2 | Archive baseline | Compare complete statement loads, reprints and authorised first-page access against the matched archive. | All required behaviours pass. Lower 95% confidence bound reaches 20% more reconciled statements per hour and 20% lower p99 first-page latency. | Control totals, render comparisons and paired results. |
| P8.3 | Joint cutover | Impair one cell under both workloads. Freeze, switch, accept a change, fence, reverse-replay and reconcile. | Both objectives hold with no increase in error rate or equivalent total cost. Zero critical regression, dual writers or lost changes. | Independent release decision and reversal log. Retain coexistence for any failed scope. |

## P9 · Independent scale campaigns

Owner — Capacity programme lead. Each campaign needs a separate funded plan and measured service envelope. A simulated catalogue proves routing only.

[Phase 9 sample guide and evidence](phase-9.md) · Local samples and projected routing leave Gate 9A open and Gate 9B deferred.

| ID | Check | Exercise | Pass condition | Evidence or corrective action |
| --- | --- | --- | --- | --- |
| P9.A | Seven billion | Store and reconcile seven billion logical records with measured physical bytes and version distribution. Repeat mixed traffic, disruption and both comparisons. | All manifests reconcile independently. Gates 6–8 hold at the approved volume. Zero unexplained placement, permission, version or recovery discrepancies. | Signed physical inventory, rates, cost and failure evidence. Report only the largest verified volume. |
| P9.B | Ten billion | Close 9A findings, reprice and obtain fresh approval. Repeat at ten billion including movement, export, reprints and historical links. | Independently meet 9A criteria at ten billion. Every tested historical link and reprint matches after movement and export. | Separate review and decision. Seven-billion results cannot substitute. |

## Learning · Phase 10 private model controls

Owner — AI governance lead. Training stays disabled until separately approved. Core release can proceed with learning disabled.

[Phase 10 local guide](phase-10.md) · Retain the ML.1 and ML.2 identifiers. The synthetic rehearsal covers permission, job cancellation, paired evaluation and a shadow rollback. The training and promotion gates remain open.

| ID | Check | Exercise | Pass condition | Evidence or corrective action |
| --- | --- | --- | --- | --- |
| ML.1 | Dataset boundary | Reproduce the approved manifest and withdraw a source while an adaptation is running. | 100% of examples have purpose, audience, expiry and permission. Zero cross-tenant pooling or evaluation-family overlap. Withdrawal stops affected work and restores a clean model. | Manifest, withdrawal, deletion and rollback records. |
| ML.2 | Promotion | Compare the adapter and unchanged base on the same evidence within token, compute and retention budgets. | ≥10% relative reduction in review time with no loss of full-field accuracy, critical group regression, disclosure, incorrect critical citation or budget breach. | Independent privacy checks and signed model and business approval. Quarantine failing versions. |
