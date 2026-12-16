# ContentDesk scan review

**Connected cursive update** · [Scan 4 across eight styles](hands/index.html) · [Letter analysis and test design](hands/README.md) · [Previous stroke benchmark](strokes/index.html). Scan 4 compares individual letters with four local profiles learned from synthetic scans. Check the highlighted differences against the pixels, especially for names. Restart ContentDesk to use it. Installations predating Scan 2 need `pnpm run setup:ocr` for the offline word list. Historical reviews keep their original engine and evidence.

[Open the interactive benchmark](index.html) · [Print sample](../../examples/recognition/print.pdf) · [Number sample](../../examples/recognition/digits.pdf) · [Joined writing sample](../../examples/recognition/cursive-stress.pdf)

ContentDesk can read an uploaded scan locally. Choose a page, inspect suggested values beside the pixels, then confirm or correct a reading. The service preserves the original document and records the reviewer, reason and exact source location separately. Every suggestion needs a human check. **Use synthetic data only. Gate 4 remains open.**

## Try it

1. Start the local SQLite workspace with `ContentDesk.cmd` or `pnpm start`. The prepared machine already has the optional runtime and weights. Restart an older server to load the new code.
2. Open [ContentDesk](http://127.0.0.1:4173/). Choose a customer, upload one of the sample PDFs and choose **Read scan · OCR / ICR** under Document details. The action follows the selected revision. The older **Evidence review** link opens the fixed renewal form.
3. Choose **Printed text**, **Handwritten numbers** or **Cursive writing**, then **Read page**. For a mixed page, drag over a single line and choose its mode. Keyboard users can enter an integer rectangle under **Region coordinates**. Each run creates a new layer covering that page or selected line.
4. Inspect the highlighted source and both readings. For example, in [print.pdf](../../examples/recognition/print.pdf) page 12, compare the zero in “60 business days” with PP-OCRv6's lowercase “o”. Tesseract reads “60”. Check the source even when readers agree.
5. Enter the verified text and reason, then choose **Save manual review**. A withheld value can be transcribed manually. For a missed line, select the region and record a note. A region note does not confirm an unrelated detected field.
6. Reprocess and switch layers. A new layer needs fresh confirmation. Historical layers are read-only. The SHA-256 and pixel coordinates are available under **Revision and citation**. If a page is unreadable, leave it unresolved and request a better source.

`ContentDesk.cmd --manual` disables recognition. The installed renderer still opens pages and allows notes without model weights. A failed checksum, bad citation or unsupported page blocks scan review. Authorised original retrieval remains available through the customer workspace. The AWS mode has no scan endpoint.

## Install and reproduce

Use Node 24 and pnpm 11 from the repository root. On the prepared Windows machine `scripts\pnpm.cmd` is a fallback. A new workspace needs the normal `pnpm install --frozen-lockfile` first.

| Command | What it does |
| --- | --- |
| `pnpm run setup:ocr` | Installs the [isolated runtime](../../apps/api/ocr/package.json) from its lockfile with install scripts disabled. Downloads missing model files from the [pinned manifest](../../apps/api/ocr/models.json) to ignored `.local/recognition-trial/` and verifies SHA-256. About 493 MB of weights and configuration plus packages. Requires network during initial setup. |
| `node --test` | Runs the project suite offline. The [scan tests](../../tests/scans.test.js) check permissions, geometry, saved predictions, manual fallback and scoring without loading the optional models. |
| `pnpm run verify:ocr` | Runs the scan tests, local CPU checks for PNG and JPEG revisions, and real browser flows on a disposable loopback workspace. Requires the OCR setup, Chrome and Playwright. Screenshots remain under `.local/recognition/`. |
| `pnpm run benchmark:ocr` | Replays both scored sets on CPU. Writes `benchmark.json`, `stress.json` and a self-contained `index.html` with the missed crops under `.local/recognition/`. No reviewer input or network is required. |
| `pnpm run benchmark:handwriting` | Runs Scan 3 and Scan 4 on 32 new pages with eight styles. Also replays the new decision on 180 earlier pages. Inspect `.local/recognition/hands/index.html`, `first.html` and `paired.json`. |
| `pnpm run train:letters` | Rebuilds the four Scan 4 profiles under `.local/recognition/` from the fixed development sets. No changes to installed weights. |
| `pnpm run benchmark:cursive` | Reconstructs the Scan 2 and Scan 3 comparison across 96 synthetic pages from the intermediate decisions. Inspect `.local/recognition/strokes/index.html` and `paired.json`. |
| `pnpm run train:cursive` | Rebuilds the letter profile from 100 earlier lines under `.local/recognition/` without modifying the installed reader. |
| `node scripts/recognition/run.js --pilot` | Runs the 12 development pages with the current reader. Inspect the individual engine readings for the pilot comparison. |

A missing or changed local weight fails its reader. Check the [manifest](../../apps/api/ocr/models.json) and restore the exact publisher file before restarting the service. Setup does not replace a file with an unexpected digest. The integrated reader shares the previous study's cache location. It uses the separate lockfile under `apps/api/ocr` and never loads the study's dependencies.

## Previous reader · Scan 1 baseline

**16 December 2026 · Node 24 CPU · English synthetic documents.** The benchmark ran the same [isolated page worker](../../apps/api/ocr/worker.js) used by the application. It supplied PDF bytes, a page number and the reading mode. The worker located lines or cells itself. It received no labels, expected lengths or answer list. The mode was provided for every page, so these measurements exclude automatic document classification.

| Class | Exactly correct / proposed | Precision | Recall | Whole-slot exact including blanks | Character error |
| --- | ---: | ---: | ---: | ---: | ---: |
| Print | 159 / 160 | 99.38% | 99.38% | 191 / 192 | 0.03% |
| Handwritten number proxies | 117 / 117 | 100.00% | 97.50% | 141 / 144 | 2.81% |
| Cursive proxies | 112 / 120 | 93.33% | 93.33% | 136 / 144 | 0.47% |

- **Print** had 79/80 exact single-column values and 80/80 exact table cells. The one mistaken line was flagged by disagreement. The two engines agreed on 158 of 160 values. Both readers made a different error.
- **Numbers** had 80/80 exact five-digit strings and 37/40 exact six-digit strings. On three six-digit fields, PP-OCRv6 inserted internal spaces and the digit classifier could not segment every stroke. The product withheld a value in all three cases. Their digits remain visible in the raw readings. None of the 117 proposed strings was wrong.
- **Cursive** had 100/100 exact script-font lines and **12/20 exact generated joined-pen lines**. Confusing “c” with “e” accounts for most of the latter errors. The 93.33% aggregate depends heavily on the mix. TrOCR base alone got 47/120 lines exactly right. Requiring the two readers to agree would retain just 45/120 correct lines.
- **Blanks** had zero invented values across 80 slots. There were 12 incorrect or withheld values among 400 present targets. This is an observed error count before review. Human correction time and the fraction of reviewer edits have not been measured.

The [48-page run](benchmark.json) covers pages 5–20 of each regular PDF. The [24-page stress run](stress.json) uses all pages of three additional PDFs with tilted or faded tables, new number strokes, continuous pen paths and four additional script styles. Each page has six horizontal slots per column, one empty. Labels and original hashes are next to the [frozen PDFs](../../examples/recognition/). The [generator](../../scripts/recognition/generate.js) depends on installed Windows fonts. Use the checked-in PDFs for replay. Pages 1–4 of each regular PDF were used in development and excluded from the totals. PP-OCRv6 read 20/20 pilot cursive lines exactly while TrOCR read 14/20, which informed the order of suggestions.

The [scorer](../../scripts/recognition/score.js) assigns detections by their centre coordinates, without using the text to choose a match. It compares case-sensitive whole fields after NFC and whitespace normalisation. A stray character, lost leading zero, wrong unit or multiple competing proposals in a slot fails that slot. Precision divides correct non-empty fields by all non-empty proposals. Recall divides them by all present targets. A missed target contributes its full length to Levenshtein character error. Blank inventions count separately. The HTML includes per-style results, agreement-only coverage and illustrative 95% Wilson precision intervals. Shared styles and fixed layouts limit independence.

**Local verification.** A second CPU run with Node 24.24.0 produced byte-identical JSON files and HTML. The PNG and JPEG checks verified two versions of one document, including unchanged downloaded bytes after a manual correction. Chrome exercised PDF upload, recognition, note entry, reprocessing, historical review and a selected region at widths of 1440, 390 and 1280 pixels. Each width exercised a different mode. The synthetic tests do not measure production throughput or writer diversity.

**Release interpretation.** The [P4.2](../acceptance.md#p4--verifiable-recognition) threshold applies by class. A high combined score cannot qualify other layouts, languages or degraded scans. The 20 generated joined lines are a small challenge set. The project allows synthetic data only, so no human-writer accuracy was measured. Independent document families and separately authorised, writer-disjoint evaluation would be needed for a production handwriting claim. Keep critical handwriting under human confirmation.

## Reader design and scope

| Mode | Implemented local path | Boundary |
| --- | --- | --- |
| Printed text | [PP-OCRv6 medium detection](https://huggingface.co/PaddlePaddle/PP-OCRv6_medium_det_onnx), connected components on the probability map, expanded rectangles, [PP-OCRv6 recognition](https://huggingface.co/PaddlePaddle/PP-OCRv6_medium_rec_onnx) with CTC decoding, and [Tesseract English](https://github.com/tesseract-ocr/tessdata_best/tree/4.1.0) as the second reading | Separate table cell regions can be read. Full table structure, reading order across arbitrary columns, and semantic field mapping remain outside this build. |
| Numbers | Otsu threshold, horizontal line projection, ruling suppression and isolated digit segmentation. PP-OCRv6 supplies a 1–16 digit string when valid. A centre-of-mass aligned [MNIST CNN](https://huggingface.co/onnxmodelzoo/mnist-12) independently reads each digit and provides a fallback. | Use for unsigned digit strings. Touching digits, faint strokes, separators and multiple numbers in a row need close review. |
| Cursive | Horizontal projection and two line readers. PP-OCRv6 supplies the first reading. Quantised [TrOCR base handwritten](https://huggingface.co/Xenova/trocr-base-handwritten) decodes the line independently with a 48-token limit and supplies a fallback when PP-OCRv6 is empty. Scan 4 adds a [letter check](hands/README.md) after the [English spelling check](cursive/README.md) and [stroke comparison](strokes/README.md). | Plausible words and names may be wrong. Agreement is an observation, never a calibrated probability. |

The [implementation](../../apps/api/ocr/readers.js) runs in a single on-demand child process with a two-minute request limit, 90-second idle shutdown and no remote inference. A busy worker returns a retry response. At most 60 print or number regions or 12 cursive lines are processed per request. Select a line for denser pages. Inputs are single PNG/JPEG images and unencrypted PDFs of up to 100 pages, subject to the workspace's 10 MiB limit. PDF rendering uses 180 dpi. Upright grayscale renditions must fit 12 megapixels and 6000 pixels per side. Check the original for features hidden by grayscale conversion, unusual PDF rendering, rotation or poor contrast. This workflow is for raster scans. Existing native-text citations and registered fixed forms keep their own readers. The optional PP-StructureV3 and PyLaia experiments from the [study](../poc-native-ocr-icr/README.md) were not included.

The [scan service](../../apps/api/scans.js) resolves a tenant and customer grant through the repository, obtains the exact checksum-verified revision, and rechecks the grant after inference. Separate operations SQLite events record the receipt, page, rendition digest, model-set digest, coordinates, crop digest, text span, actor and layer. The browser verifies the returned PNG. No browser-supplied text becomes a machine proposal. Review events preserve the prior value. Model weights are excluded from source control. Review model and training-data rights before wider distribution.
