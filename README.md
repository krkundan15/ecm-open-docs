# [ContentDesk](https://krkundan15.github.io/ecm-open-docs/vision.html)

**[Explore the interactive product vision →](https://krkundan15.github.io/ecm-open-docs/vision.html)** &nbsp; · &nbsp; [Roadmap](https://krkundan15.github.io/ecm-open-docs/vision.html#roadmap) &nbsp; · &nbsp; [Architecture](https://krkundan15.github.io/ecm-open-docs/vision.html#architecture) &nbsp; · &nbsp; [Collaborate](https://krkundan15.github.io/ecm-open-docs/vision.html#collaborate)

Watch how ContentDesk connects a business answer to the original document, then explore the engine behind it. **Unmute either video for narration.**

| Product vision · 1:59 | Core architecture · 3:29 |
| :--- | :--- |
| https://github.com/user-attachments/assets/95a18804-45d3-4ab9-adb5-03b1e4a1d6f3 | https://github.com/user-attachments/assets/63d9ed8a-6ec8-4a71-8b45-aeb86469c1fe |
| [Download MP4](docs/ContentDesk-Vision.mp4?raw=true) · [English captions](docs/ContentDesk-Vision.srt) | [Download MP4](docs/ContentDesk-Architecture.mp4?raw=true) · [English captions](docs/ContentDesk-Architecture.srt) |

> ### Help shape the ContentDesk core engine
>
> I’m looking for engineers with deep experience managing unstructured data at enterprise scale. If you share my commitment to open-source development, I’d welcome your collaboration.
>
> Our first priority is a secure content engine that can manage billions of documents while enforcing access controls, verifying document integrity and maintaining a complete audit trail.
>
> [Introduce yourself on GitHub](https://github.com/krkundan15/ecm-open-docs/issues/new?title=ContentDesk%20collaboration) and share the area you’d like to contribute to.

**Proposed development roadmap** · [Phases and milestones](https://krkundan15.github.io/ecm-open-docs/ContentDesk-Roadmap.html) · [Markdown](docs/ContentDesk-Roadmap.md) · [Printable PDF](docs/ContentDesk-Roadmap.pdf)

[Presentations](https://krkundan15.github.io/ecm-open-docs/vision.html#demo) · [Presentation slides](docs/ContentDesk-Architecture-Slides.pdf) · [Business and technology pillars](docs/ContentDesk-Pillars.svg)

[Product vision](docs/vision.md) · [Interactive brief](https://krkundan15.github.io/ecm-open-docs/vision.html)

**Proposed enterprise architecture** · [Illustrated guide](https://krkundan15.github.io/ecm-open-docs/ContentDesk-Architecture.html) · [Markdown](docs/ContentDesk-Architecture.md) · [Printable PDF](docs/ContentDesk-Architecture.pdf)

A case officer can find a customer, file a document and retrieve an exact revision without navigating folders. This repository implements the first workflow from the [shared product conversation](https://chatgpt.com/share/6b1db986-bed8-83ec-99ee-276acabfb025?no_universal_links=1). It includes a browser interface, a Node.js API, local and AWS storage, and repeatable tests.

**Use synthetic records only.** This is a single-operator development prototype. The case officer is a fictional persona. Anyone with access to the local endpoint can use the demo. Do not expose it to a network.

## Start here

**Phase 10 · Private model controls** · [Operating guide and results](docs/phase-10.md) · [Playwright review](ReviewPhase10.cmd). Review 17 checks individually, including a source withdrawal and an unsafe candidate. Model training and promotion stay disabled.

**Phase 9 · Independent scale campaigns** · [Operating guide and results](docs/phase-9.md) · [Playwright review](ReviewPhase9.cmd). Open `ReviewPhase9.cmd` for 18 individually approved checks. Separate local samples use a million and 1.25 million synthetic documents. The seven- and ten-billion scenarios remain projections.

**Phase 8 · Replacement readiness** · [Guide and evidence](docs/phase-8.md) · [Playwright review](ReviewPhase8.cmd). Open `ReviewPhase8.cmd` to approve 15 checks individually. Local self-comparisons exercise the measurement method and a reversible cutover. No incumbent systems were measured.

**Phase 7 · Cell capacity** · [Operating guide and local results](docs/phase-7.md) · [Phase 7 Playwright launcher](ReviewPhase7.cmd). Open `ReviewPhase7.cmd` for 16 individual approvals covering search, live partition moves, recovery and degraded scans. The million-revision backup exercise requires 1.1 GB free on the temporary drive.

**Local OCR and handwriting review** · [Try a scanned document](docs/native-recognition/README.md) · [Compare eight handwriting styles and names](docs/native-recognition/hands/index.html) · [Original OCR benchmark](docs/native-recognition/index.html). Upload a [synthetic sample PDF](examples/recognition/cursive-transfer.pdf) and choose **Read scan · OCR / ICR** in Document details. Setup is separate from the base workspace. All suggestions require review.

**Phase 6 · Enterprise operations** · [Local results and operating guide](docs/phase-6.md) · [Phase 6 Playwright launcher](ReviewPhase6.cmd). Open `ReviewPhase6.cmd` to review 18 checks individually. The million-revision drill uses temporary local storage. The guide separates single-scan results by damage type and form layout.

**Phase 5 · Renewal pilot** · [Walkthrough, results and remaining gates](docs/phase-5.md) · [Phase 5 Playwright launcher](ReviewPhase5.cmd). Double-click `ReviewPhase5.cmd` for 15 individually approved cases. Use `ContentDesk.cmd` and select **Renewal review** under CUST1001 for the live synthetic pilot. The [Phase 4 recapture results](docs/phase-4.md#second-capture-results) distinguish the original image from a second scan.

**Phase 4 · Evidence review and administration** · [Operator guide and results](docs/phase-4.md) · [Phase 4 Playwright launcher](ReviewPhase4.cmd). Double-click `ReviewPhase4.cmd` locally for 16 individual approvals. For hands-on use, run `ContentDesk.cmd`, open the [local workspace](http://127.0.0.1:4173/) and select **Evidence review** for CUST1001 or **Admin login**. The local terminal displays the temporary administrator code. Degraded scans and handwriting require manual review.

**Phase 3 · Reversible migration** · [Walk through the rehearsal](docs/phase-3.md) · [Phase 3 Playwright launcher](ReviewPhase3.cmd). Double-click `ReviewPhase3.cmd` locally for the 12 approval steps. Use `pnpm run demo:phase3` to drive the migration yourself. The synthetic rehearsal leaves Gates 1–3 open.

**[Open the Playwright test review](ReviewTests.cmd)** by double-clicking `ReviewTests.cmd` locally on the prepared Windows machine, or run `pnpm run review:tests` with Node 24, Playwright and Chrome. Preview any test in the queue. **Approve & run test** runs one case. Inspect the browser captures or service output, then **Accept & continue** to unlock the next approval. A failure or **Reject & hold** requires a passing retry.

Reloading the review keeps your place. Closing it ends the session. A new launch starts from the first test. Decision logs are saved locally under `.local/reviews/` after the first approval. The review uses synthetic data, excludes live AWS operations and leaves release decisions unchanged.

**Phase 2 local development** · [Review working agreements and statement reprints](docs/verification.html#P2.1) · [Run the synthetic examples](docs/phase-2.md) · [Close the four open Phase 1 requirements](docs/phase-1-closeout.md)

**[Start the Phase 1 verification walkthrough](docs/verification.html)** · [Step-by-step test guide](docs/phase-1.md) · [Acceptance criteria for all nine phases](docs/acceptance.md)

Open this folder in VS Code with Markdown Preview Enhanced for live document previews. Open the HTML walkthrough in a browser to step through the saved results.

From this folder on the prepared Windows machine, choose one command. Keep the terminal open. If a server is already running, use its link.

| Mode | Command | Open |
| --- | --- | --- |
| Local SQLite | `.\ContentDesk.cmd` | [Local workspace](http://127.0.0.1:4173) |
| Approved, billable AWS test only | [Prepare the temporary Sydney stack](docs/aws.md) before using `.\ContentDesk.cmd --aws` | [Sydney workspace](http://127.0.0.1:4174) |

The two stores are independent. On another machine install Node.js 24 and pnpm 11, then run `pnpm install --frozen-lockfile`. Use `pnpm start` for local work. The optional `pnpm run start:aws` requires an authenticated AWS CLI v2 profile and a confirmed target account. It creates a temporary stack and attempts to remove all its test data on exit. Follow [Operations and costs](docs/aws.md) to verify retirement.

## Two-minute demo

1. Find `CUST1001` and check Olivia Bennett's name. On a phone, open the menu first.
2. Choose **Power of Attorney**, select **Version 1**, then **Download v1**. Look for the SHA-256 confirmation. Click the sample image to inspect the full page.
3. Choose **Upload document** and file [authority-v1.txt](examples/authority-v1.txt) as *Authority Review* under Legal. If the record is already there, inspect its two versions or use a different title.
4. Select **Add revision** and choose [authority-v2.txt](examples/authority-v2.txt). Refresh, search by title, then compare the two downloads. **Recent activity** shows the selected customer's revision history.
5. Switch to a different customer and verify the new filing is absent.

## Project map

| Area | Purpose |
| --- | --- |
| [Product brief and delivery gates](docs/product.md) | Vision, user experience, acceptance criteria, evidence still needed |
| [Architecture](docs/architecture.md) | Request paths, integrity rules, API and target AWS design |
| [Scale and economics](docs/scale.md) | Assumptions, workload calculator and benchmark plan |
| [AWS operations](docs/aws.md) | Deployed resources, validation, profile and cleanup |
| [Web](apps/web/) and [API](apps/api/) | Plain browser modules and Node.js service |
| [Infrastructure](infra/) | CloudFormation template and project Guard rules |
| [Tests](tests/) and [scripts](scripts/) | Local regression suite, live smoke test and calculator |
| [Contributor context](AGENTS.md) | Scope and development conventions for later sessions |

## Verify

If PowerShell cannot find pnpm on the prepared Windows machine, run `.\scripts\pnpm.cmd run verify:phase1` from the project root. You can use `.\scripts\pnpm.cmd` in place of `pnpm` for any command below. The launcher uses the bundled Codex runtime for that command only.

- `pnpm test` runs the offline suite. `node --test` is equivalent.
- `pnpm run qualify:local` exercises the [Phase 1 custody and recovery drill](docs/phase-1.md). It generates 10,000 synthetic documents in isolated SQLite storage and checks 15,000 restored revisions. It never connects to AWS.
- `pnpm run scale` prints three illustrative scenarios.
- `pnpm run aws:check` checks the signed-in identity and validates the template with AWS.
- `pnpm run verify:phase1` refreshes the [guided report](docs/verification.html) with Phase 1 tests, restore drill and two browser layouts.
- `pnpm run verify:phase2` refreshes the same report with both phases. Use `pnpm run demo:phase2` for the two isolated service examples. Neither command connects to AWS.
- `pnpm run aws:cycle` **creates billable test storage**, writes and verifies two synthetic revisions and tears down its own stack. Use only for an approved test window. `pnpm run aws:destroy` previews residual storage. See the [runbook](docs/aws.md).

No model API, access key in the repo, hosted website or public bucket is required. The prototype has not been qualified for regulated records or billion-document workloads.
