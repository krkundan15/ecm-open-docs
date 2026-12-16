# ContentDesk Scan 4 · Handwriting and names

[Final test with 160 new lines](index.html) · [First test with 240 new lines](first.html) · [Scan 3 baseline](../strokes/index.html)

**Local CPU evaluation · Synthetic English · Every suggestion requires review**

## Final results

On 160 new lines Scan 4 improved exact recognition from **72.50% to 86.25%**. It fixed 23 lines and made one previously correct line wrong. All 160 populated slots had a single proposal. All 32 blank slots stayed empty. Character errors fell from 59 to 31 across 2,085 characters (2.83% to 1.49%).

| Final test | Scan 3 | Scan 4 | Exact rate |
| --- | ---: | ---: | ---: |
| Phrases | 65/80 | 75/80 | 93.75% |
| Standalone names | 51/80 | 63/80 | 78.75% |
| All lines | 116/160 | 138/160 | 86.25% |

The four pen styles represented in the training data rose from 57/80 to 76/80. Loose Slant, previously examined but excluded from training, rose from 11/20 to 12/20. Across the three entirely new styles, accuracy rose from 48/60 to 50/60. That includes two new pen hands at 29/40 → 31/40 and a font control at 19/20 with both readers. The earlier 95.83% single-style result does not generalise to this harder mix.

### Remaining error pattern

- **c read as e** dropped from 46 to 18 instances out of 196 c letters. **e read as c** rose from 3 to 6 out of 312 e letters. Both directions combined fell from 49 to 24, a 51% reduction. On the three entirely new styles the combined reduction was only 15 to 14.
- The remaining 22 incorrect lines include 17 names. Fine Loops accounted for four reverse substitutions. On [page 28](../../../examples/recognition/cursive-transfer.pdf#page=28), “eliza black” became “cliza black”, the only exact-line regression. Both the erroneous proposal and the previous reading remain in the results.
- After observing that regression, the review screen was changed to leave the verified-text field empty when a correction changes a possible name's initial. The reviewer must select a spelling or enter one before saving. This safeguard does not change the model score. Try the third reading on page 28.
- A future version should detect unfamiliar strokes before allowing overrides and evaluate the rate of false changes to names on independent writers. The current model's gains were concentrated in familiar styles.

## What went wrong in Scan 3

[The previous challenge](../../../examples/recognition/cursive-blind.pdf) had 115 exact readings in 120 lines. Six instances of c became e across five lines. The initial template was good at the shape of a whole line but could discard a useful local reading when the overall line fit was weak. A relative gain in one view could also miss evidence shared by nearby letter heights.

| Expected | Previous output | Cause |
| --- | --- | --- |
| interest accrued | interest aeerued | Two adjacent c letters looked like loops. The winning height missed both. |
| collect the cash | colleet the cash | Both neural readers agreed on the same wrong spelling. The old reader skipped the shape check. |
| dear beatrice | dear beatriee | The visual gain for the name fell below the old cut-off. |
| officer franco | officer franeo | The preferred whole-line proposal fixed the job title but left the name wrong. |
| call bruce | call bruee | Other heights supported the right spelling more strongly than the winning one. |

The final classifier recovered all five on replay. The earlier 120 lines influenced development. They cannot serve as a new accuracy test.

## Implementation

1. [Adaptation](../../../scripts/recognition/train-loops.js) starts from the existing stroke profile and uses verified historical crops and transcriptions. Seven rounds of forced alignment update widths and edge distributions, retaining two prior observations per letter. Training uses 260 earlier pen lines plus 30 each from Round Upright, Tall Loops and Compact Italic. The three new profiles use the initial 180-line experiment as development material. The two later test PDFs supply no training pixels or labels.
2. [Visual features](../../../apps/api/ocr/loops.js) conceal the disputed letters before alignment. Both c and e have the same starting label. The reader searches for segment boundaries at five height settings with four candidate profiles. It selects the closest fitting profile from the pixels and the existing transcription. Neither a writer label nor a file name enters that decision.
3. Each profile has three balanced logistic classifiers. The main classifier distinguishes c and e. Companion checks cover r read as n or m and o read as a. Each letter contributes 320 gradient measurements and a width. The [numeric file](../../../apps/api/ocr/loop-profile.json) is checked by SHA-256. Profiles contain no name list, complete test answers or stored images. The local models run in the existing ECMAScript CPU worker with no new dependency.
4. [The decision](../../../apps/api/ocr/loop-reader.js) requires multiple close fits for the usual visual change and a supporting margin in at least three quarters of those views. These are correlated views of one crop. Their scores are not probabilities of correctness. A possible name, a recognised spelling and an independent reader disagreement receive additional checks. The earlier possible-recipient veto still applies. Names are inferred from context, case and vocabulary, so a two-word name can still look like ordinary English. No decisions are auto-approved.
5. After the first test, a narrow fallback was added for repeated c or e strokes in unfamiliar lowercase words with common surrounding text. It looks for exactly one common same-length spelling with up to three c/e swaps. It requires compatible visual evidence or a matching second reader, and is skipped for detected names. The final version also permits strong visual support across three quarters of views for an unfamiliar token. Earlier readings, evidence, edited positions and the profile hash remain available to the reviewer. Originals and confirmed historical layers are unchanged.

The alignment builds on [offline cursive recognition with hidden Markov models](https://www.sciencedirect.com/science/article/abs/pii/003132039500013P) and [sliding-window feature extraction](https://publications.idiap.ch/attachments/reports/2001/rr01-46-conf.pdf). The English vocabulary remains the pinned [SCOWL word list](https://github.com/jacksonrayhamilton/wordlist-english). All numbers here come from ContentDesk runs.

## Experiments and controls

| Stage | Evidence | Use |
| --- | --- | --- |
| Initial six styles | [180 lines](development.json) · [pages](../../../examples/recognition/cursive-styles.pdf) | Scan 3 got 149/180. One original-style classifier got 153/180. Rounded shapes exposed the need for profile adaptation. These became development pages. |
| First eight styles | [240 lines](first-test.json) · [pages](../../../examples/recognition/cursive-writers.pdf) | Before the repeated-letter fallback, 196/240 → 226/240 (81.67% → 94.17%). Names rose from 94/120 to 110/120. There were no exact-line regressions. |
| Final eight styles | [160 lines](paired.json) · [pages](../../../examples/recognition/cursive-transfer.pdf) | Final reader with the repeated-letter change. The test uses new text and a different seed. Each style includes ten business phrases and ten standalone names. |

In the first test, c → e fell from 47 to 12 and e → c stayed at one. The two previously unseen styles stayed at 52/60 combined. Loose Slant missed four phrases and three names. The repeated-letter change helped with words like “access” and “accepted”. The first test then became diagnostic material. Its separate HTML preserves the actual first result. Results from successive experiments must not be pooled.

The final test includes five previously examined hands and three styles never used in earlier runs. Oval Hand and Fine Loops have new paths for selected letters and joins. Lucida Calligraphy is a font control. All vector hands share some skeletons. Script fonts use title case for names. Connected pen samples use lowercase. Each style has different text. Differences between style scores therefore reflect content, case and rendering as well as the style. This is a small synthetic test of new strings, with some familiar personal-name components. It cannot establish accuracy for real writers, signatures, languages other than English or production scans.

## Measurement and reproduction

- [The generator](../../../scripts/recognition/generate-hands.js) and [test-only paths](../../../scripts/recognition/hands.js) are separate from the inference worker. Frozen PDFs let subsequent readers replay the same images without installed fonts. The final manifest fixes the PDF digest and its complete lines are disjoint, ignoring case, from the previous experiments.
- The [runner](../../../scripts/recognition/compare-hands.js) sends only PDF bytes, page and mode to the real local worker. Scan 3 is the actual intermediate value before the final letter pass. Both decisions therefore share the same detected boxes, pixels and raw model readings. Historical comparisons replay only the added stage on SHA-256 verified earlier pixels and stored Scan 3 values. The JSON separates live pages from historical replay.
- [Exact scoring](../../../scripts/recognition/score.js) assigns a reading by box centre and requires one correct string per populated slot. Punctuation, case, word boundaries and all letters must match. Missing and duplicate readings fail a line. Empty slots are checked separately. [Letter diagnostics](../../../scripts/recognition/letter-score.js) use minimum-edit alignment after lowercasing for c/e substitutions only. A tie favours a diagonal alignment, then deletion, then insertion. Character error rate retains case and includes all insertions and deletions. A regression means a previously exact line became incorrect.
- With Node 24 and pnpm, run `pnpm run setup:ocr` once on a fresh workspace. Existing Scan 3 installations need only a restart. `pnpm run train:letters` writes an independently rebuilt profile to `.local/recognition/loop-profile.json` without replacing the installed weights. `pnpm run benchmark:handwriting` writes `.local/recognition/hands/paired.json` and the report. `node --test` runs offline tests and `pnpm run verify:ocr` exercises the real CPU reader and loopback browser flow on desktop and phone.
- To see a reviewed example, upload [this earlier synthetic PDF](../../../examples/recognition/cursive-blind.pdf) and choose **Read scan · OCR / ICR**, page 16, **Cursive writing**, then **Read page**. The first line highlights “beatriee → beatrice”. Compare the actual crop before confirming or correcting it.

Keep human review for names, plausible substitutions and mixed writing. A broader evaluation would need independent writers excluded from development, separate measurement of name changes and review time, and explicit authorisation for data beyond synthetic fixtures. The [release gate](../../acceptance.md#p4--verifiable-recognition) is unchanged.
