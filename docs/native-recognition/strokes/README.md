# ContentDesk Scan 3 · Connected cursive

**Archived Scan 3 benchmark.** See [Scan 4](../hands/README.md) for the extended letter reader, standalone names and new style evaluation. Examples below describe the earlier decision.

[Inspect the measured results and source crops](index.html) · [Paired readings](paired.json) · [First attempt](development.json) · [Scan 2](../cursive/README.md)

**Local CPU experiment · Synthetic English only · Human confirmation required**

## Decision

**115/120 (95.83%) on the last set, up from 96/120 (80.00%) on identical pages.** The gain was 15.83 percentage points. Nineteen errors were fixed and no correct line became incorrect. Both readers returned all 120 lines and left all 24 blank slots empty. Character edits fell from 33 to 6 across 1,774 characters (1.86% to 0.34%).

| Last test | Scan 2 | Scan 3 | Exact in Scan 3 |
| --- | ---: | ---: | ---: |
| Business phrases | 46/60 | 58/60 | 96.67% |
| Lines with names | 50/60 | 57/60 | 95.00% |

The target is strictly above 95% of complete, populated lines. The last test contains 120 new lines. A pass requires at least 115 exact readings. The score preserves spelling, case and punctuation. The evaluator associates boxes with slots by their centres. A miss, a duplicate or a wrong character fails the line. Blank inventions and character edits are tracked separately.

This is a narrow pass. One more incorrect line would have put the result at exactly 95%. Names alone reached exactly 95%. The 87.5% figure came from the smaller earlier set and is unsuitable as a direct baseline for the 120 new lines.

## Five remaining errors in the last test

These observations were made after scoring and did not change the measured reader. Every remaining error substituted e for c. Select **Unresolved** in the [interactive report](index.html) to inspect the crops. The development example under the same filter is labelled separately.

| Page | Suggested text | Source | What happened |
| --- | --- | --- | --- |
| 2 | interest aeerued | interest accrued | Both c letters were missed. The complete alternative was outside the accepted range of line fits. |
| 11 | colleet the cash | collect the cash | The two neural readers agreed on the wrong spelling, so the shape pass was skipped. |
| 16 | dear beatriee | dear beatrice | The best-fitting view gave too little visual support to change a possible name. |
| 20 | officer franeo | officer franco | The selected view repaired “offieer”. A competing correction to the name did not survive selection. |
| 24 | call bruee | call bruce | The best-fitting view fell below the stricter name threshold. |

The next useful experiment is to flag unlikely agreement and compare independent letter evidence across views, with a separate measurement of false changes to names. Preserve this set for regression checks and reserve a new set for that experiment.

## Five errors behind the earlier 87.5%

| Scan 2 | Expected and observed in Scan 3 | Cause |
| --- | --- | --- |
| renew my lieenee | renew my licence | Two substitutions in one word exceeded the spelling search. |
| sean this page | scan this page | A single-letter change lacked enough relative support in the earlier decoder. |
| insuranee poliey | insurance policy | Neither word supplied the common word required by the earlier approach. |
| post via sonen | post via soren | A name cannot be inferred reliably from common vocabulary. |
| offieer maris | officer maris | The neighbouring name provided no common-word anchor. |

These 40 lines informed development. Their 40/40 replay measures whether the five issues were repaired. Counting them as unseen again would inflate the result.

## How the new reading works

1. [Training](../../../scripts/recognition/train-pen.js) uses 100 earlier labelled crops, from the original 20 joined lines, 60 business phrases and 20 controls. It never imports the stroke generator. Starting with approximate letter widths, twelve passes alternate between finding letter boundaries and averaging the width and gradient features of each letter. The [profile](../../../apps/api/ocr/pen-profile.json) contains numeric templates for lowercase letters and a space. It has no lookup table of names or phrases. Profile integrity is checked against SHA-256.
2. [Alignment](../../../apps/api/ocr/pen.js) estimates the line angle from the ink projection. A sliding window describes the strength and direction of edges at ten vertical positions. A segmental Viterbi search tries different widths for each letter and scores the complete line. The cost combines squared feature distance and a width penalty. It is an engineering score, never a calibrated probability. The approach draws on [Bunke et al. on offline cursive recognition](https://www.sciencedirect.com/science/article/abs/pii/003132039500013P), [Zimmermann and Bunke on alignment from line transcripts](https://tr.inf.unibe.ch/pdf/iam-01-004.pdf) and [sliding-window handwriting recognition](https://publications.idiap.ch/attachments/reports/2001/rr01-46-conf.pdf). ContentDesk uses native ECMAScript and existing local weights.
3. [Selection](../../../apps/api/ocr/stroke-reader.js) starts with the Scan 2 result. It compares five estimates of writing height. The candidate letters cover e → c, n → r, r → v and l → d. The last change requires a common word outside a possible name. Unfamiliar styles, long strings, mixed case, punctuation, numbers, standalone tokens and exact agreement retain the previous suggestion. A proposed line must improve the whole-line visual fit. The strongest view can propose a name using the ink. Alternate views can resolve unfamiliar words to common spellings. Recognised words require support from TrOCR.
4. The application retains both raw readings, spelling edits, the previous text, shape edits and the profile hash. A change to a likely name gets a dedicated review warning. The earlier veto on a proposed recipient substitution still applies to that position. Cues are imperfect and spelling suggestions can be wrong. Neither the original revision nor earlier reviews are overwritten. Print and number decisions are unchanged.

## What the first new run taught us

The [first 120 lines](../../../examples/recognition/cursive-holdout.pdf) improved from 87/120 to 113/120 (94.17%). The attempt missed six business phrases and one line containing a name. These pages became development data. The first attempt remains in [development.json](development.json).

| Issue | Evidence | Change |
| --- | --- | --- |
| Single best height was sometimes misleading | “accepted”, “received” and “increase” | Compare close-fitting heights with preference for a common spelling corroborated by the second reader. |
| A different letter pair was missing | “uplate” for “update” | Allow a visually supported l → d change to a common word. |
| A tall or dense line missed the style cutoff | “enelosed” for “enclosed” | Allow a slightly wider fit range only for resolving an unfamiliar word to a common one. |
| One possible name blocked a whole line | “direet to leon” | Keep the veto on the name and check the independent word. |
| “customer” can introduce a name | “customer deeeased” | The proposal remains withheld for manual review. |

The refined replay recovered six of seven, reaching 119/120. This result includes tuning. Only the separately frozen [last test](../../../examples/recognition/cursive-blind.pdf) decides whether the target was reached.

## Reproduce and inspect

- Use Node 24 and pnpm from the project root. Run `pnpm run setup:ocr` on a fresh installation. No new model download is needed on a Scan 2 installation.
- Run `pnpm run train:cursive` to regenerate the profile under `.local/recognition/`. Compare its digest to the installed value. The training command leaves the product profile untouched.
- Run `pnpm run benchmark:cursive` for a live 96-page comparison. The shorter recorded path runs `node scripts/recognition/compare-cursive.js --reuse` followed by `node scripts/recognition/stroke-report.js`. Both write under `.local/recognition/strokes/`.
- The first live run covered 72 pages. The refined run reused those earlier readings and reprocessed their verified pixels through the shape stage. The 24 final pages went through the full product worker using only the PDF, mode and page number. The Scan 2 comparison on new pages uses the actual intermediate suggestion in the same run. The scorer reads labels separately. The [paired runner](../../../scripts/recognition/compare-cursive.js) checks the original and rendered digests, new-line uniqueness and the earlier crop readings.
- Run `node --test` and `pnpm run verify:ocr`. To try a correction, restart the local workspace, upload [the stress PDF](../../../examples/recognition/cursive-stress.pdf), open **Read scan · OCR / ICR**, choose **Cursive writing** on page 2 and click **Read page**. Select the fourth reading to inspect “cheek → check”.

All test text is synthetic. Lines include clean, faded, angled and narrow renditions. The name prompts repeat while the names change. All connected samples use the same [stroke family](../../../scripts/recognition/strokes.js), including training. Performance on unrelated writers, other languages, joined digits and real documents remains unknown. The profile adds CPU work, can favour the training style and cannot repair insertions, deletions or arbitrary character confusions. Keep human review in place. Any broader qualification needs a separately authorised evaluation with writers excluded from training, reporting name errors and false changes separately. No change to the [Phase 4 release decision](../../acceptance.md#p4--verifiable-recognition).
