# ContentDesk native recognition study

The [local product implementation](../native-recognition/README.md) and [full-page benchmark](../native-recognition/index.html) now extend this crop study. The original trial and model versions below remain reproducible separately.

[Interactive comparison and all 108 crops](index.html) · [Printable report](ContentDesk-Native-OCR-ICR.pdf) · [Phase 4 baseline](../phase-4.md) · [Requirements](../acceptance.md#p4--verifiable-recognition)

**Recommendation** — Extend the existing review service with a local page worker. Use trusted text or the sealed statement index first. Pilot PP-OCRv6 medium on print with selective Tesseract checks. Test isolated handprint independently of cursive. Keep all critical handwriting and unresolved degraded pages under human review. The IBM comparison is based on published documentation. We had no installed FileNet or Datacap benchmark.

The study uses synthetic data only. No customer payloads, external recognition endpoint, production workflow changes or revised release gates. Open the HTML directly in a current browser. The report works offline and displays saved outputs. Source links need network access.

## Reproduce the results

From the project root on Node 24, the regression suite checks the saved evidence without any models. The Phase 4 probe also needs the normal project dependencies.

```powershell
node --test tests/poc-native-ocr-icr.test.mjs
node docs/poc-native-ocr-icr/bench/probe-phase4.mjs
node --test
```

The [Phase 4 probe](bench/probe-phase4.mjs) runs the existing [quality workload](../../scripts/phase4-quality.js) twice with its two cohort IDs. It independently recreates every degraded raster and checks its hash against the label manifest. For each failure it changes just the leading digit and compares all bytes. It also regenerates the example without the filled cell, then without noise. See the [recorded failures and alternative labels](bench/phase4-observed.json).

In **each** 100-case degraded class, the native reader was exact 88 times. In ten damaged cases we changed the first digit to a different one and obtained identical page pixels. The two remaining failures are in words. Request a better source when a digit is gone. The original denominator stays 100. Restoring the two noisy words alone would leave the class below 98%.

### Replay the three open models

On the prepared workstation the model files and isolated runtime are in the ignored `.local/recognition-trial` folder. The project dependency tree is unchanged. The following command verifies the model and crop hashes before inference and prints JSON to stdout. Progress goes to stderr. It never calls a remote model.

```powershell
node docs/poc-native-ocr-icr/bench/run.mjs
```

For a fresh environment, use the [isolated package manifest](bench/package.json) and [lockfile](bench/pnpm-lock.yaml). The optional setup below uses the package registry and the model publishers. Obtain the exact files listed in [models.json](bench/models.json) from those URLs or an approved mirror. Keep all model weights outside source control.

```powershell
$root = '.local/recognition-trial'
New-Item -ItemType Directory -Force -Path $root | Out-Null
Copy-Item -LiteralPath 'docs/poc-native-ocr-icr/bench/package.json','docs/poc-native-ocr-icr/bench/pnpm-lock.yaml' -Destination $root
pnpm --dir .local/recognition-trial install --frozen-lockfile --ignore-scripts
```

When placing models in that directory, use the manifest's `file` names without remote path prefixes. The pinned artefacts are about 160 MB before runtime dependencies. The model files are redistributable only under their respective terms. Review redistribution and training-data rights before inclusion in a product.

## Measurement protocol

The [first set](bench/crops.json) contains 60 grayscale PNGs. Eighteen clean strings repeat under blur, skew, reduced contrast and deterministic noise. Six blanks include repeated empty and outlined fields. Twelve script-font lines and six programmatically drawn digit samples exercise the recognition path. The [second set](bench/second.json) has 48 crops using new values, different fonts, changed scan settings, different ruling lines and new digit sequences. It contains 30 printed values, six absent fields, six script lines and six drawn digit samples. Both sets use the same synthetic generator family. These are functional stress cases. They cannot establish representative production performance.

The inputs are already cropped. No full-page detector, table model, layout stage or reviewer was scored in this experiment. Readers see grayscale pixels only. [The runner](bench/run.mjs) does not use the label, document family or category in inference. It processes every crop through all three engines.

| Reader | Local configuration |
| --- | --- |
| PP-OCRv6 medium recognition | Official ONNX export, height 48, width scaled by aspect ratio, padded to at least 320 pixels. Cubic resizing, normalisation to −1…1, greedy CTC decoding with the supplied dictionary. |
| Tesseract | Tesseract.js 7, English tessdata_best 4.1.0, LSTM only, single-line mode, 300 DPI hint, local language path and no language cache. |
| TrOCR small handwritten | Quantised Xenova encoder and decoder, square 384-pixel input, grayscale repeated across RGB, normalised to −1…1, greedy decoding with an end token and a 64-token ceiling. No external language model. |
| ContentDesk experimental guard | [Pure ECMAScript](bench/guard.mjs). Pixels below 230 count as ink. Ignore rows at least 80% dark and columns at least 50% dark for the occupancy check. If no ink remains, suggest blank for review. Otherwise accept only identical non-empty PP-OCRv6 and Tesseract readings as candidates. Disagreement yields an abstention. |

The guard was developed after seeing the first set and fixed before generating the second. It can mistake a thin digit, light stroke or tick for an empty cell. It never authorises release. Quantised TrOCR small is an exploratory comparison. Use an independently labelled, writer-disjoint study before making a real handwriting claim.

## Read the metrics

[Raw predictions and scores](bench/observed.json) are keyed by crop ID and SHA-256. The [scorer](bench/score.mjs) normalises Unicode NFC and whitespace. It preserves case, leading zeros, punctuation, signs, units and conditions. An empty string means the reader proposed absence. A null means it abstained. The latter always fails exact match, including an absent slot.

| Metric | Definition |
| --- | --- |
| Whole-field exact match | Correct strings plus correctly empty fields, divided by all labelled slots. |
| Precision | Correct non-empty values divided by all non-empty proposals. Undefined when none were proposed. |
| Recall | Correct non-empty values divided by all non-empty targets. |
| Non-empty coverage | Non-empty proposals divided by all labelled slots. This is separate from the fraction eligible for automated use. |
| Character error rate | Levenshtein edits on present fields divided by reference characters. Count abstained present fields as deletions. Count invented blanks separately. |
| Invented / missed | Non-empty output on an absent target / no output on a present target. Wrong non-empty strings lower exact match, precision and recall. |

A second offline CPU run reproduced the saved predictions and scores. Results can vary with runtime and CPU. The report contains all 108 examples and 22 cohort views. It links to 30 external references and distinguishes synthetic readings, published capabilities and future work.

## Implementation boundary

Keep the existing [fixed-grid engine](../../apps/api/recognition.js) available for its own format. Extend [evidence review](../../apps/api/evidence.js) with a format-specific source verifier, model digest, rendition hash, transform, page coverage and review history. Keep the original's receipt, storage version and SHA-256 separate from the derived layer. Only approved facts should become [portable business claims](../poc-content-identity/index.html). A model update cannot alter the original revision or inherit an old human confirmation without revalidation.
