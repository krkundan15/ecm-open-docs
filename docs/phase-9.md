# Phase 9 · Independent scale campaigns

**Local synthetic samples · Gate 9A open · Gate 9B deferred**

[Acceptance register](acceptance.md#p9--independent-scale-campaigns) · [Roadmap](ContentDesk-Roadmap.md#p9) · [Phase 8 prerequisites](phase-8.md) · [Single-scan quality](phase-4.md)

A physical sample measures the records actually stored, the bytes actually read and the time taken on this computer. Address-range checks exercise routing arithmetic. Neither establishes a production deployment limit. The two samples use distinct inventories, signing keys and temporary storage.

## Playwright approval walkthrough

1. Keep 1.2 GB free on the temporary drive. Use Node 24 and Chrome. Open [ReviewPhase9.cmd](../ReviewPhase9.cmd) or run `pnpm run review:phase9` from the project root.
2. Confirm **Test 1 of 18** is paused. Select **Approve & run test** to run one case. Inspect screenshots and **Inspect measured output**. A workload case includes all the checks needed to validate that workload.
3. Use **Accept & continue** to unlock the next case, which stays paused. **Reject & hold** records a discrepancy. A failed or rejected case requires a passing **Approve retry**. Use **Accept & finish** on the final case.
4. Check **Review log** or the local JSON in `.local/reviews/`. Reloading the current page preserves the active session. Closing the window ends it. Reopening the launcher begins a fresh review.

| Cases | Expected evidence | Hold the result if |
| --- | --- | --- |
| 1 and 4 | Desktop and phone sample 9A. Check 1,600 documents, 1,920 revisions, 480 recovered and four signed roots. | The projection is treated as measured or sign-out leaves data visible. |
| 2 and 5 | Sample 9B. Check 2,400 documents, 2,880 revisions, 720 recovered, a separate 34-revision export and 96 reprinted pages. | A link changes after movement or the ten-billion gate is shown as approved. |
| 3 and 6 | One obscured notice. Compare the raw reading, the signed source and the mismatched revision. | A hidden digit is guessed, a wrong revision is trusted or the raw observation changes. |
| 7 and 8 | Run the extended physical inventories separately. Inspect the signed receipts, restored shard and companion workload results. Allow several minutes per case. | Any receipt, payload, history, permission or placement check fails. |
| 9–13 | Address boundaries, physical restore, signature tampering, missing inventory, corruption, administrator access and performance exception controls. | A changed inventory passes, a second worker starts or an exception authorises release. |
| 14–16 | A distinct second sample, relocation, signed export, re-import and wrong-scope rejection. | A foreign partition or substituted payload is accepted. |
| 17–18 | Wrong issuer and revision rejection, original image hashes and full recognition denominator. | The supplemental record is counted as an OCR success. |

## Product walkthrough

Start `.\ContentDesk.cmd` in an interactive terminal and visit the [local workspace](http://127.0.0.1:4173/). Choose **Admin login** and enter the code displayed in the terminal. Do not save codes or session tokens in evidence.

- Under **Product integrations**, locate **Scale campaigns** and **Native notice verification**. Both run in isolation.
- Choose **Run 9A sample** or **Run 9B sample** under **Scale campaigns**. Each action runs a fixed, small sample. Browser fields cannot choose paths, keys or a larger population.
- Compare the four stores, original bytes and disk size. The bars are relative to the largest payload in this run. Expand **Inspect signed inventory and reads** for the per-store SHA-256 roots and tenant p99 values. The amber section lists projections and prerequisites.
- Under **Service performance**, each run contributes its slowest tenant retrieval p99. The rolling window computes p99 of those observations. Failed recovery or delivery targets also mark a failure. Exceptions require an administrator reason and apply only to the current snapshot. A performance decision cannot close either qualification gate.
- Choose **Compare source records** to inspect the single-scan example. Check the wrong revision is rejected. Sign out and confirm all results disappear.

## Inventory and recovery

| Physical inventory | Local sample A | Local sample B |
| --- | ---: | ---: |
| Logical documents | 1,000,000 | 1,250,000 |
| Verified revisions | 1,200,000 | 1,500,000 |
| Original bytes including history | 74,209,478 | 92,833,281 |
| Encrypted bytes including tags and nonces | 107,809,478 | 134,833,281 |
| SQLite file bytes | 244,203,520 | 305,856,512 |
| Revisions restored and reverified | 300,000 | 375,000 |
| Sampled authorised reads | 8,000 | 8,000 |
| Cross-tenant denials | 8 | 8 |

The largest single sample contains 1.25 million logical documents. Each sample is retired before the next one begins. The disk figures exclude temporary recovery copies. There are no rendered pages or derivatives in the main text inventory.

The [campaign plans](../apps/api/operations/campaign-plan.js) define separate targets and bounded local sizes. The [inventory worker](../apps/api/operations/inventory.js) distributes short text documents across four SQLite stores and two synthetic tenants. A 90% share has one revision, 5% have two and 5% have four. Each version is an individually encrypted BLOB. The authenticated identity includes tenant, logical ID and version. The file size includes SQLite overhead. Temporary backups do not increase the logical document count.

The writer hashes the ordered identity, digest and byte count of every expected revision. An ephemeral Ed25519 signing key signs the four roots and counts. A second pass reopens the files read-only, reconstructs expected IDs using integer arithmetic, checks placement, authenticates and decrypts every revision, compares bytes to the synthetic fixture and recomputes the roots. The verifier checks the signature again in its parent process. Only the public verification key and signature are retained. This is a reproducibility check within a single trust boundary. External attestation and independent operational review remain outstanding.

Nine in ten sampled reads use a concentrated working set. The service checks cross-tenant denials. It closes one shard, makes an offline copy, removes only that run’s temporary original, exercises peer reads, restores to another file and verifies the complete restored shard. The timer includes peer probes, copy-back and reconciliation. It excludes backup creation. The same host retains the decryption keys during the test. Eight historical references are checked after recovery.

The 9B companion exercise moves a partition while accepting a second version, then signs and serialises an export. A new fleet verifies the trusted key, tenant, expected references, byte counts and digests before re-import. It checks the old revision, first pages, complete reprints and evidence IDs. The package is held in memory.

Separate controls repeat the local recovery and worker-retry rehearsal, the smaller mixed cell workload and the paired working and archive self-comparisons. They run separately from each extended inventory. No companion records count toward physical scale. The controls do not measure concurrent production demand at the inventory size.

## Original degraded scans

The four original cohorts still score 90/100 each. **360/400 exact matches, zero recaptures, 32 more correct readings needed for 98%.** All 40 missed first digits have no surviving pixels. Each of nine possible first digits yields the same damaged image. No image-only reader can reliably distinguish them.

The [source experiment](../scripts/phase9-scans.js) separately simulates records available from an issuing system. An issuer signs its printed notice before the synthetic page is generated. A second signing authority binds the source record to the exact page hash, customer, tenant, document ID, revision and page. Every resulting image must match the previous benchmark hash, and the OCR result must remain identical. The issuer knows the printed text by construction. This additional information did not exist in the frozen image-only test.

All 40 missing values could be shown as separate source evidence in this controlled exercise. They still count as OCR errors. The source supplies the printed text only. Handwritten changes, conflicting terms and business applicability require human review. Never reconstruct a missing real source from an expected answer. If a trustworthy record was not preserved at issuance, keep the notice unresolved and route it to the records owner.

## Projections and decisions

| Assumption or scenario | 9A | 9B |
| --- | ---: | ---: |
| Target logical documents | 7 billion | 10 billion |
| Retained payload at 2 MB plus 20% history | 16.8 PB | 24 PB |
| Modelled cells at 70 million planned documents each | 100 | 143 |
| Boundary probes | 200 | 286 |
| Imports per productive second over 180 days at 70% duty | 644 | 919 |

The small synthetic payloads do not represent a 2 MB enterprise distribution. Cell size, transfer overhead, recovery reserve, deployment cost and full-volume service levels remain unknown. Do not add the samples together or treat the largest address as the number of records exercised.

**9A** requires Gate 8 closure, a validated envelope, funded capacity, explicit volume authority, matched incumbent comparisons, realistic mixed traffic, disruption testing and independently reconciled physical manifests. **9B** requires closure of 9A findings, new pricing, separate approval and an independent full run including movement, historical references and reprints. The smaller local B exercise cannot satisfy these prerequisites.

## Repeat developer verification

Run `node --test`, `node scripts/verify-phase9.js` and `node scripts/verify-phase4.js`. Developer verification never submits manual decisions. Each Phase 9 run writes a new folder under `.local/phase9/` containing the protocol, separate sample A and B reports, scan manifest and final evidence. A failure record identifies incomplete verification. The final report requires a stable build fingerprint. Keep failed evidence, correct the discrepancy and repeat the affected checks before reviewing the gate.

No cloud resources are needed. For future funded infrastructure, inventory existing resources first, prepare a scoped destroy script, provision only for the approved window and verify cleanup on success or failure, including retained versions and backups. Preserve the existing budget and credit monitoring.
