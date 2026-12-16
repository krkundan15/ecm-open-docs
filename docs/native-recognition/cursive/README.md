# Connected cursive in ContentDesk

**Archived Scan 2 experiment.** [Scan 3](../strokes/README.md) adds a stroke check after the spelling decision. The following examples describe Scan 2 behaviour.

[Interactive comparison](index.html) · [Paired evidence](paired.json) · [Earlier scan benchmark](../index.html) · [Operating guide](../README.md)

**Local English handwriting experiment · 16 December 2026 · Human confirmation required**

The former reader returned the first non-empty result from PP-OCRv6 and TrOCR. Scan 2 keeps those outputs and adds a restricted spelling suggestion. On the original 20 connected lines, exact recognition rose from **12/20 to 19/20**. On 40 lines held back until the last change, the result rose from **29/40 to 35/40**. All inputs were synthetic. No real writer was measured.

## Try a correction

1. On an older installation run `pnpm run setup:ocr` to install the pinned word list, then restart ContentDesk. The prepared machine has it already.
2. Upload [the original challenge PDF](../../../examples/recognition/cursive-stress.pdf). In **Read scan · OCR / ICR**, choose **Cursive writing** on page 1 and select **Read page**.
3. Select the third reading. The source says “cancel the request”. PP-OCRv6 produced “caneel the request” and TrOCR produced “cameel the request”. The spelling panel shows “caneel → cancel”. Compare it to the crop before saving. A wider view is a second pass of the same engine.
4. On page 2 check the line with “check the renewal”. The original reader saw “cheek the renewal”. Because “cheek” is a real word, the spelling rule leaves it alone. The reviewer has to resolve this error.
5. To see why names need care, inspect page 13 of [the validation PDF](../../../examples/recognition/cursive-validation.pdf). Readings that could change a recipient without corroboration are labelled **Check possible name**. The original machine reading stays in the field.

## What informed the implementation

| Evidence | Implementation decision |
| --- | --- |
| [Graves et al., Connectionist Temporal Classification](https://www.cs.toronto.edu/~graves/icml_2006.pdf) and [Sequence Modeling with CTC](https://distill.pub/2017/ctc/) explain how different alignments can encode the same text. | Compute the probability of a candidate line by summing alignments with a scaled forward algorithm. Preserve the blank needed between adjacent repeated letters. |
| [Scheidl et al., Word Beam Search](https://github.com/githubharald/CTCWordBeamSearch) use a lexicon to guide decoding. [PyLaia's language-model evaluation](https://arxiv.org/abs/2404.18722) studies language constraints across handwriting collections. | Implement a bounded, single-letter candidate search in ECMAScript. Keep unknown words available. No language model was trained on the test labels. Neither Python toolkit runs in the application. |
| [Research on test-time augmentation for handwriting](https://research.sabanciuniv.edu/id/eprint/47179/1/10483904.pdf) considers multiple views and selection strategies. | Tested tight cropping, width changes, slant adjustments and word crops. Some improved one line while damaging another. Use a second width only for plausible alternatives and require support in both views. |
| [SCOWL via wordlist-english](https://github.com/jacksonrayhamilton/wordlist-english) separates spellings by dialect and commonness. | Use the package's shared English, Australian, British, American and Canadian lists. The package is pinned at 1.2.1 in the [isolated lockfile](../../../apps/api/ocr/pnpm-lock.yaml). See [copyright and permissions](../SCOWL-Copyright.txt). |

This is an original [Node implementation](../../../apps/api/ocr/cursive.js) of constrained lexicon rescoring. It uses the already installed [PP-OCRv6 medium](https://huggingface.co/PaddlePaddle/PP-OCRv6_medium_rec_onnx) weights and [TrOCR base](https://huggingface.co/Xenova/trocr-base-handwritten). No larger model, remote API or downloaded handwriting dataset is required. The improvement is measured locally. Published accuracy numbers from other corpora are not used as ContentDesk results.

### Decision rule

- Keep the first non-empty raw suggestion when readers agree, or when a line contains capitals, digits, punctuation, non-ASCII text, a single token or more than 96 characters. A line must contain at least one recognised common word.
- Protect words found in any of the five lists through level 70. For an unknown word of 4–22 letters consider substitutions of one letter that yield entries through level 50. Try at most two candidate-bearing words per line. Never insert, delete or reorder letters.
- Score complete strings against the normal line and a 1.3× wider pass at the same height. A candidate must reach at least 0.001 times the raw line's likelihood in both views and a geometric mean ratio of 0.0025 or higher. Require at least a fourfold advantage over the next dictionary alternative. Recheck combined changes. These development thresholds allow less visually likely spellings to win on vocabulary evidence. The ratios are not calibrated confidence scores.
- The [name safeguard](../../../apps/api/ocr/recipient.js) checks the preceding word for cues such as “to”, “by” and “payee”. It withholds the entire change unless TrOCR corroborates both the cue and replacement at the same word positions. Names outside these contexts are still at risk. Incorrect words already present in the dictionary can also pass through.
- Retain the two original outputs, candidate edits, alternate view when used, vocabulary digest and region evidence. Never treat a spelling suggestion as agreement between engines. The review layer and human note remain separate from the uploaded revision. No changes to the print or digit decisions, or to the [Phase 4 release gate](../../acceptance.md#p4--verifiable-recognition).

## Paired benchmark

| Group | Previous | Before name safeguard | Final | Interpretation |
| --- | ---: | ---: | ---: | --- |
| Original joined strokes | 12/20 | 19/20 | 19/20 | Known development set, +35 percentage points |
| New business phrases | 40/60 | 53/60 | 53/60 | Follow-up with new text, ink widths and distortions |
| Unusual words and names | 17/20 | 16/20 | 18/20 | Exposed two harmful substitutions and informed the safeguard |
| Final business phrases | 12/20 | 17/20 | 17/20 | Held back until the safeguard was fixed |
| Final name checks | 17/20 | 18/20 | 18/20 | Held back until the safeguard was fixed |
| Prior script-font lines | 100/100 | 100/100 | 100/100 | Separate regression check |

Across all 140 connected lines, the reader improved from 98/140 to 125/140. It fixed 27 previously incorrect lines and no previously correct line became incorrect. It made one proposal per present line and left all 48 blanks empty across the six groups. Every input was synthetic, so these figures describe these samples only.

The first new experiment uses [16 pages](../../../examples/recognition/cursive-validation.pdf). The initial vocabulary rule changed the correctly read synthetic names “marlen” and “calder” to “marten” and “colder”. Those pages became development evidence when the cue rule was added. The subsequent [eight pages](../../../examples/recognition/cursive-final.pdf) use another seed and different phrases. Their combined gain is **15 percentage points**, with five residual line errors. All generated pen lines share the [stroke alphabet](../../../scripts/recognition/strokes.js). The samples cannot establish accuracy on independent writers, actual customer documents or other languages.

The [paired runner](../../../scripts/recognition/compare-cursive.js) sends only PDF bytes, page index and mode to the application worker. It verifies the original PDF and returned rendition against hashes, then compares the previous selection rule and the new decoder using the same underlying readings. On the original 24 cursive pages it also asserts equality of all raw outputs, bounding boxes, labels and page hashes with the archived Scan 1 results. Fresh-page baselines are reconstructed from those same raw model outputs. The intermediate score uses the spelling proposal before any name veto.

The [scorer](../../../scripts/recognition/score.js) maps a detected line by the centre of its rectangle. Extra, missed and wrong values count as errors. It preserves case, punctuation and digits after NFC and whitespace normalisation. Exact accuracy divides fully correct populated slots by all populated slots. Blank inventions are counted separately. Character error sums Levenshtein edits on present lines and divides by the number of reference characters. The original 357 characters went from ten edits to one. The HTML includes source pixels for changed, withheld and unresolved readings.

## Reproduce

Run from the project root with Node 24 and pnpm 11. Use the frozen PDFs for comparison. The generator is separate from inference and uses no model predictions.

| Command | Outcome |
| --- | --- |
| `pnpm run setup:ocr` | Install the locked local OCR package and verify model assets. Network is needed only for missing dependencies and weights. |
| `pnpm run benchmark:cursive` | The current runner covers these 48 pages and 48 further pages. It checks the earlier readings against the archived Scan 2 results. See the [current reproduction instructions](../strokes/README.md). |
| `pnpm run verify:ocr` | Check review, access, scoring, live image reading, original preservation and browser flows with Playwright and Chrome. |
| `node --test` | Run offline regression checks, including comparison evidence and synthetic CTC alignment tests, without loading model weights. |

The [source data](../../../examples/recognition/) and the [new generator](../../../scripts/recognition/generate-cursive.js) are available for inspection. The source manifest records the engine and model digests. Changing the renderer or model can invalidate a direct pixel comparison. Any broader release needs a separately authorised, writer-disjoint evaluation with manual review of names, critical values and plausible alternative spellings.
