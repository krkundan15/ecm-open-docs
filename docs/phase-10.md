# Phase 10 · Private model controls

**Local synthetic rehearsal · Training disabled · Release open**

The numbered capacity roadmap ends at Phase 9. This local extension exercises the [optional learning track](ContentDesk-Roadmap.md) using its existing [ML.1 and ML.2 requirements](acceptance.md#learning--phase-10-private-model-controls). Neither capacity campaign is signed off by this work.

## Review each test in Chrome

1. Open [ReviewPhase10.cmd](../ReviewPhase10.cmd) on Windows or run `pnpm run review:phase10` from the project root. Use Node 24 and the local Playwright installation with Chrome.
2. Confirm **0 / 17 accepted**. The first test is paused. Read the expected outcome and select **Approve & run test**. Only that case runs.
3. Inspect the before and after captures for each browser case. Use **Accept & continue** to save a passing result. The next case stays paused. A failure or **Reject & hold** requires an approved retry before acceptance.
4. Repeat for the eleven service and recognition checks. Use **Accept & finish** on the last result. Review the event file shown in the window under `.local/reviews/`. A new launch starts a fresh review.
5. For interactive exploration, run `pnpm run demo:phase10`, open the local address printed by the terminal and select Admin. Use the temporary code shown in that terminal. Sign out when finished. Stop the process with Ctrl+C.

## Expected evidence

| Cases | Exercise | Acceptance for the local check |
| --- | --- | --- |
| 1 and 4 | Verify dataset on desktop and phone | 32 checked, 8 development families and 24 evaluation families. Reversing input order reproduces the manifest. |
| 2 and 5 | Withdraw a source | After two steps the job stops. The shadow version is quarantined, staged digests drop to zero and the base is restored. A new manifest includes 31 records. |
| 3 and 6 | Compare results | Standard questions remain 6/6 and restricted requests remain 12/12. Terminology improves from 0/6 to 6/6. A separate unsafe control triggers 12 simulated disclosures and 12 incorrect citations. It must be quarantined. |
| 7–11 | ML.1 | Reproduce the pinned root, reject altered grants and examples, prevent family overlap and stop on withdrawal, revocation or expiry. |
| 12–15 | ML.2 | Compare the same 24 decisions, reject unsafe outputs and unsupported operations, enforce input limits and require administrator review on a simulated latency breach. |
| 16 | P4.2 original | Verify all four frozen cohort fingerprints. No second scan, auxiliary record or hidden label contributes to the reading. Confirm total loss remains unresolved. |
| 17 | P4.2 partial damage | Exercise every adjacent column pair in each digit of all 90 periods. Require at least 511 exact fields and zero wrong substitutions. All 720 stay subject to review. |

Every browser flow denies unauthenticated requests, verifies admin-only monitoring and clears the report on logout. The local worker latency threshold is 2,000 ms. A performance exception applies only to that measurement window and cannot authorise training or promotion.

## Reproduce the developer checks

Run `node --test` and `pnpm run verify:phase10`. The latter executes the same case definitions without writing human approval records. Inspect the new directory under `.local/phase10/`. The report contains paired results, source fingerprint, runtime, run times and links to captures. Compare `original.json` and `columns.json` separately. A source change during verification prevents a combined report. Preserve the failure file, wait for the edits to finish and rerun.

## Limits and next decisions

The worker uses a fixed synthetic clock on 16 December 2026 UTC, a local permission register and revision hashes. No original customer content or model weights are staged. The grant permits evaluation only. Withdrawal clears transient staged digests. A real deployment still needs independently managed consent, durable revocation, checkpoint deletion evidence and a tested rollback of a real model.

The comparison runs the current intent classifier against a hand-written rule for two additional phrasings. The exercise repeats question patterns with separate agreement families. Scores cover correct answers with citations and correct refusals. It consumed 192 of 256 permitted input tokens across both routes, with no GPU training or saved checkpoints. The 486 and 288 second figures use assumed weights of 12 seconds per correct decision and 45 seconds per exception. They cannot establish the 10% review-time target. Keep promotion blocked until measured human trials, independent privacy tests, model and business owner approval and full budget evidence are available.

The original degraded scan score remains **360/400 (90%)**. Each cohort scored 90/100. Reaching 98% needs 32 additional correct readings. A complete blackout hides all 35 pixels of one digit on 40 scans. Nine different first digits produce byte-identical pages in each case. Keep the unknown marker and consult an authoritative source for manual resolution. The new partial-column exercise recovered 511/720 fields from the same damaged raster versus zero exact fields with that repair disabled. The remaining 209 are unresolved. This separate challenge contributes nothing to the original score.
