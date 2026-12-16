# Phase 3 · Reversible migration

**Local rehearsal passed on 16 December 2026. Gates 1, 2 and 3 remain open.**

[Acceptance criteria](acceptance.md#p3--reversible-migration) · [Roadmap](ContentDesk-Roadmap.md#p3) · [Phase 2 limitations](phase-2.md) · [Phase 1 closeout](phase-1-closeout.md)

## Choose how to review

| Goal | From the repository root |
| --- | --- |
| Approve each of the 12 Phase 3 cases on screen | Double-click `ReviewPhase3.cmd` or run `pnpm run review:phase3`. |
| Drive the seven steps yourself | Run `pnpm run demo:phase3`. The demonstration opens in its own Chrome window. |
| Repeat automated developer verification | Run `pnpm run verify:phase3`. This executes the ten service tests, two browser sizes and a separate process to reopen the saved export. |
| Verify a saved run without the source | Run `node scripts/migration/package.js <export-id>` using the directory name printed by the verification run. |
| Run all Node regression tests | Run `node --test`. This is separate from the approval queue. |

Use Node 24 and local Playwright with Chrome. The prepared Windows machine can substitute `.\scripts\pnpm.cmd` for `pnpm`. No AWS profile is needed. All routes are local to this rehearsal. No live customer data is supported.

In the approval queue, choose **Approve & run test** for one case. The first two cases show the desktop and phone rehearsals. The permission change inside each rehearsal is simulated. Inspect the six numbered captures and measured output. **Accept & continue** unlocks the next approval. A failure or rejection requires a passing retry. Closing the review ends that session. Approval events remain in `.local/reviews/`. The separate developer run never submits these decisions.

## Walk through the transfer

1. Select **Counsel** for Legal. The operator has preconfigured Operations and Accounts. Preview requires all three mappings. Expect ten records, 553 bytes of original content, three pinned links, two statements, three pages and four held records. No records have been staged.
2. Choose **Copy and simulate interruption**. A SQLite trigger fails the first write in the files partition. Three prior agreement versions stay committed. Reads remain at source.
3. Restart the job. A source policy change revokes Operations access to `agreements/AGR-204/3`. Check that the transfer is quarantined.
4. Compare the previous roles with the new Counsel-only rule. Approve that exact change. The job reuses two unchanged versions, updates one permission and writes seven previously unfinished records. Without the policy change, the separate restart test reuses all three completed records.
5. Inspect the signed package result. The empty destination must contain ten reconciled records with zero differences. Any mismatch keeps destination reads disabled.
6. Verify the destination reads. Compare the original clause in AGR-204 version 3 and page 2 of S-018 from generation 1 against their pre-transfer SHA-256 values.
7. Return reads to the source. Both references must still match and the SQLite source file must retain its original digest. Close the window to dispose of the temporary databases.

## Evidence and exceptions

| Criterion | Local result | Further qualification |
| --- | --- | --- |
| P3.1 | Five service tests cover scope, invalid mappings, signed re-import, modified packages and damaged input. Both browser sizes reopen the synthetic cohort. | Approve real connectors, archival formats, identity and retention mappings, independent key custody and representative volumes. |
| P3.2 | Five service tests cover interruption, policy drift, incremental changes, revocation, protected deletion and final comparison. Both routes serve the two exact historical references. | Exercise production change feeds, sustained load limits, distributed recovery, operator separation and live cutover controls. |

The automated run stores `evidence.json`, `package.json` and `trust.json` under a new `.local/phase3/<export-id>/` directory. The evidence records the code fingerprint, runtime, named outcomes, checkpoint history, access changes, route events and measured counts. The interactive demo writes the package and public trust record after the copy. These synthetic files stay outside Git. The package is unencrypted.

The version 1 JSON package holds signed source and destination manifests plus Base64 originals indexed by deterministic destination IDs. Entries preserve historical references, lengths, SHA-256 values, receipt IDs, links, groups, holds, retention class and report resources. The destination adds role mappings and checkpoint history. Ed25519 keys are generated separately for the two signatures. Private keys stay in process memory. The verifier checks the expected scope, mapping and source digest against the local public trust record, then rebuilds an empty SQLite store and checks the stored bytes. Keep the public trust record independently protected for any external verification. Replacing both local files is outside this demonstration's trust model.

If a check fails, keep reads at source. Inspect the first failed reference in the reviewer and the last successful checkpoint. Correct the underlying input or group mapping, repeat the preview and reconcile again. Never override a missing pin, altered held record, unexpected scope or signature failure. Recreate a damaged synthetic export by running verification again.

## Scope

This opt-in exercise reads a frozen, customer-scoped Phase 2 SQLite source and an in-memory share feed. It excludes private drafts and other tenants. Expired report generations stop the exercise. The editable mapping is limited to the approved demonstration role. Inventory and final comparison scan the full bounded cohort. Record batches limit writes, while the source still fits in memory. The migrated copy serves read-only historical references. No production routing, writable target adapter, live enterprise identity, continuous change capture, AWS infrastructure or billion-document performance claim is included.

Formal entry depends on closing the preceding gates and recording the owner's decision separately. The automated checks and manual queue do not grant release approval.
