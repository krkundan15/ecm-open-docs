# Phase 4 · Verifiable fields and administration

**Local synthetic exercise · 16 December 2026 · Gate 4 open**

[Phase 10 single-scan checks](phase-10.md) · All four original degraded cohorts remain at 90/100 each. A separate partial-column test recovered 511 of 720 fields with no wrong substitutions and 209 unresolved. Keep this challenge separate from P4.2 acceptance.

For uploaded PDF, JPEG and PNG revisions, use [Scan review](native-recognition/README.md). See the [original 72-page CPU benchmark](native-recognition/index.html) and the [handwriting comparison](native-recognition/hands/index.html). Keep the results below specific to the original fixed form.

[Acceptance criteria](acceptance.md#p4--verifiable-recognition) · [Phase 3 prerequisites](phase-3.md) · [Roadmap](ContentDesk-Roadmap.md#p4)

## Choose a run

| Goal | Command from the project root |
| --- | --- |
| Approve the 16 Phase 4 cases individually | Double-click `ReviewPhase4.cmd` or use `pnpm run review:phase4` |
| Review all phases | Double-click `ReviewTests.cmd` |
| Work with the local product | Run `.\ContentDesk.cmd` in an interactive terminal |
| Disable recognition and practise manual review | Stop the local server and run `.\ContentDesk.cmd --manual` |
| Repeat automated verification in disposable stores | Run `pnpm run verify:phase4` |
| Run the full Node regression suite | Run `node --test` |

Use Node 24, Playwright and Chrome. The prepared Windows machine can use `.\scripts\pnpm.cmd` in place of `pnpm`. All Phase 4 verification uses synthetic data on loopback. No cloud deployment is required.

**Playwright review** starts paused. Choose **Approve & run test** to authorise one case. Inspect the captures or measured assertions, then choose **Accept & continue** to unlock the next approval. **Reject & hold** or a failed case requires a passing retry. Reload keeps your place until the window closes. Decisions are written to `.local/reviews/`. The six browser cases simulate review, disabled recognition and admin decisions on desktop and phone. They use disposable administrator sessions and never change the running product's decisions. Ten service cases follow. The separate developer checks do not accept the queue.

## P4.1 · Verify a field

1. Start the local product. In the [customer workspace](http://127.0.0.1:4173/), choose CUST1001 and **Evidence review**. Use the menu on a phone. The synthetic renewal form has four revisions. The third includes a second capture of page 2. The fourth prints the notice in digits and words on the same page.
2. Choose version 2, page 1 and **Recognise page**. The notice says 60 days before renewal. The handwritten amendment says 90. Select each field and compare its outline, original pixels and citation. A conflicting amendment requires review.
3. Enter the observed value and a reason. Save the review. Check the server-assigned reviewer and the unchanged SHA-256 value. A note never overwrites a detected value or an original.
4. Reprocess just this page. Inspect the prior layer using the selector. Older notes remain visible. Confirmation applies to the reviewed layer only. A historical layer cannot receive a new correction.
5. Select page 2. The image is rotated 90 degrees and contains a damaged field. Inspect the partial coverage warning. Compare version 1 with version 2. The original hashes differ.
6. Restart with `--manual`. Verify that authorised original reading and manual notes work while recognition is disabled. An invalid layer or displaced citation must block automated use. Return to the exact original before recording a correction.

The native recogniser handles a fixed layout with registration marks, two printed rows and one slanted digit row. The source format stores monochrome pixels in a two-page JSON document. The service derives orientation, skew, field polygons, text spans and character similarity from the pixels. Similarity is a template score, not a calibrated probability. A second path uses verified native text from the Phase 3 agreement and statement. The synthetic test checks both historical references and rejects a shifted span.

## P4.2 · Quality evidence

**Phase 9 update** · The [signed notice experiment](phase-9.md#original-degraded-scans) preserves all 400 frozen image hashes. A supplemental issuer record can help a reviewer check a printed value when the source already exists. It is excluded from the single-image score, which remains 360/400 with no recaptures.

**Phase 8 update** · [Original scan audit and damage sensitivity](phase-8.md#single-scan-accuracy). The original 400 degraded images remain at 90% exact match. The reader exposes how many digit rows survive and how many readings remain possible. New partial repairs require a unique exact match on surviving strokes and manual review.

**Phase 7 update** · The [frozen-image audit](phase-7.md#degraded-scans) compared nine alternative digits per failed image. All 40 fully covered digits remained unresolved. The new bounded repair for two adjacent covered rows achieved 200/200 on fresh synthetic examples. These results stay separate. The original degraded class is still manual.

**Single scan update** · [Phase 6 comparison and verification steps](phase-6.md#single-scan-accuracy). With recapture disabled, the original cohort with fully obscured digits still scores 90% in each run. On separate forms with a streak on every page, excluding streaks from the comparison improved exact matches from 67/200 to 197/200. A revised form with an independent line of words yielded 200/200 correct suggestions across two new cohorts. All repaired fields require human review. The original 98% gate remains open.

The original baseline used two synthetic cohorts with 500 unique raster samples each. Every family contributed one target to its class. Both baseline cohorts produced the following counts. Intervals are 95% Wilson intervals for exact match within each cohort.

| en-AU field class | Exact per cohort | Interval | Disposition |
| --- | ---: | ---: | --- |
| Printed notice including conditions | 100/100 | 96.3–100% | Local point target met |
| Table amount including cents | 100/100 | 96.3–100% | Local point target met |
| Deliberately absent notice | 100/100 | 96.3–100% | Zero invented notices |
| Degraded printed notice | 88/100 | 80.2–93.0% | Manual only |
| Synthetic handwriting | 100/100 | 96.3–100% | Human confirmation required for every value |

The printed threshold is 98% per class. Twelve degraded results per cohort needed correction. The tests verify that the affected class remains manual. No clean class offsets a miss elsewhere. The synthetic forms share the recogniser's alphabet and layout. These results cannot establish general handwriting, PDF, arbitrary scan, language or production accuracy.

## Second capture results

In the [Phase 5 exercise](phase-5.md), the updated recogniser resolves a one-pixel letter tie only when exactly one supported form word fits the strokes. This recovers two letters per baseline cohort. It leaves fully covered digits unresolved. A second scan of the same synthetic form supplies independent pixels. Visible characters must agree and the second reading must be complete. The original result, both image hashes and the human decision stay separate.

| Degraded notice cohort | First scan | Second captures requested | Final exact match | 95% Wilson interval |
| --- | ---: | ---: | ---: | ---: |
| Original 0 | 90/100 | 10 | 100/100 | 96.3–100% |
| Original 1 | 90/100 | 10 | 99/100 | 94.6–99.8% |
| Fresh 2 | 90/100 | 10 | 100/100 | 96.3–100% |
| Fresh 3 | 90/100 | 10 | 100/100 | 96.3–100% |

The 98% point target was met with recapture. A single scan still misses the target. The benchmark uses the same family and full denominator for each attempt, with a different rotation, skew and noise pattern for the second scan. The scanner simulator renders both from the source form. The recogniser receives only pixels. Recapture availability is assumed for all retries. The intervals and shared synthetic alphabet limit generalisation. Keep degraded scans under manual review.

To inspect the result, choose **3 · Two captures** in Evidence review, select page 2 and run recognition. Compare the first crop with the second crop. The missing character remains visible as a question mark on the original. A reviewer must decide what to record. Use the [Phase 5 launcher](../ReviewPhase5.cmd) for the desktop and phone recapture checks.

## P4.A · Admin login and performance

1. Start `.\ContentDesk.cmd` in a local interactive terminal. Copy the temporary administrator code into [Admin login](http://127.0.0.1:4173/admin). No code is printed when output is redirected. Restarting the server rotates it. Do not put it in source files, screenshots, logs or decision reasons.
2. Inspect the integration inventory. It describes wired integrations, isolated exercises, inactive adapters and planned interfaces. An AWS selection indicates configuration only. No live health probe or charge is initiated. Register new integrations in `apps/api/administration.js` when adding them.
3. Use the customer workspace in another tab to list files, retrieve an exact revision, upload a synthetic file or recognise a page. Return to the admin tab and choose **Refresh**. Only admin sessions can query the measurements or decision history.
4. For a pending breach, inspect the operation, p99, target, failure count and sample size. Provide a reason and **Reject** or **Approve exception**. A rejected window remains on hold. An approved exception leaves the measured miss visible. Stale, repeated or healthy-window decisions are rejected. A new breached window requires a new decision. Incomplete telemetry blocks decisions until storage is checked and the service restarts.
5. Sign out. The server revokes the token and the page clears the displayed data. Sessions expire after 15 minutes. This is a single local administrator with in-memory authentication. Production identity federation and independent approvers are outstanding.

| Operation | Local p99 ceiling |
| --- | ---: |
| Metadata and listing | 500 ms |
| Retrieval up to 2,000,000 bytes | 5,000 ms |
| Larger retrieval | 10,000 ms |
| Intake | 5,000 ms |
| Recognition | 2,000 ms |
| Annotation | 500 ms |
| Renewal and MCP operations | 500 ms each |

The metadata and retrieval ceilings use the roadmap as a starting point. Other ceilings are provisional development settings in `apps/api/administration.js`. The server measures elapsed handling time before response delivery, excluding browser rendering and network transit. Nearest-rank p99 uses the last 100 eligible requests per tenant and operation. Server errors, timeouts returned as HTTP 408 and throttling responses count as failures. Other 4xx responses, static assets and admin traffic are excluded. A failure rate over 0.05% or latency above its ceiling places the current performance window on hold. No samples means untested. This is an operational indicator. It does not stop original retrieval, waive integrity checks or approve a product release.

The default local service stores layers, notes, measurements and decisions in `operations.sqlite` beside the local development store, outside Git by default. Approval evidence includes the window digest, observed result, reason, administrator and UTC timestamp. AWS mode uses in-memory monitoring only and leaves the synthetic recognition exercise disabled. Local measurements cover this API process. Independent rehearsal commands and other services have no live performance feed into this console.

## Verification evidence and remaining work

`pnpm run verify:phase4` writes a new `.local/phase4/<run-id>/evidence.json` with a build fingerprint, UTC time, runtime, test names, browser results, thresholds, class metrics and synthetic label manifests. No live admin readings, sign-in secrets or bearer tokens are included.

Gates 1–3 remain open. Before formal Gate 4 qualification, resolve the degraded-scan gap, qualify independent representative document families, test non-template formats and languages, review human correction outcomes and establish production identity, protected evidence backups and separate performance sign-off.
