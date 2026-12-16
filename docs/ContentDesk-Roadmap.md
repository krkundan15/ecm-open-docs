# ContentDesk | Product development roadmap

**Proposed plan · 13 December 2026 · Review edition 1.0**

[Illustrated roadmap](ContentDesk-Roadmap.html) · [Printable PDF](ContentDesk-Roadmap.pdf) · [Product vision](vision.md) · [Target architecture](ContentDesk-Architecture.md) · [Current prototype](architecture.md) · [Scale assumptions](scale.md)

[Release sequence](#plan) · [Pillar dependencies](#pillars) · [Private model learning](#learning) · [Resourcing](#people) · [Decision rules](#controls)

<a id="plan"></a>

## Release sequence

[Check Phase 1 results](verification.html) · [Review all acceptance criteria and evidence requirements](acceptance.md)

**Start with the content engine.** Prove that a person with the right access can retrieve the exact version after a failure. Then move records in and out, read them, and let people verify a business answer in their everyday tools.

Month 1 begins only after a separate decision to fund development. The windows below are planning estimates for parallel teams. Reforecast after each review. An unmet criterion delays dependent work and limits release scope.

| Phase and window | What becomes possible | Decision at the end |
| --- | --- | --- |
| [1 · M1–3](#p1) | File and recover an exact revision | Accept the core integrity contract on 10,000 synthetic documents. |
| [2 · M4–6](#p2) | Manage working documents and statement archives | Accept both engine paths for integration testing. |
| [3 · M7–9](#p3) | Import, reconcile, export and reopen records | Accept a reversible transfer with the source still authoritative. |
| [4 · M10–12](#p4) | Read print and handwriting with traceable evidence | Approve specific document classes for assisted review. |
| [5 · M13–15](#p5) | Ask, check and use a fact through UI, API and MCP | Decide whether the complete synthetic workflow merits a controlled pilot. |
| [6 · M16–18](#p6) | Operate a pilot with one million stored objects | Confirm support, recovery and safe coexistence. |
| [7 · M19–24](#p7) | Qualify a deployment unit and isolate failures | Establish a measured capacity limit and costs. |
| [8 · M25–30](#p8) | Compare both incumbent workloads and rehearse rollout | Decide release eligibility within proven limits. |
| [9 · M31 onward](#p9) | Qualify seven billion, then ten billion documents | Make two separate decisions on funded evidence. |

**Current position** · All eight local Phase 1 checks passed. [Four independent decisions](phase-1-closeout.md) remain open. [Phase 2 development](phase-2.md) has started in isolation using synthetic agreements and statements. Both gates are open. Later phases and capacity targets remain proposals.

<a id="pillars"></a>

## How the four pillars mature

**The first complete product milestone is the renewal workflow in Phase 5.** The engine comes first because a business answer loses its value if someone cannot recover the record that supports it.

| Business outcome | ContentDesk technology | First useful result | What must mature |
| --- | --- | --- | --- |
| Continuity at scale | T04 · Scalable content engine | P1–2 · Exact versions and individual statements | P6–9 · Recovery, partition moves, mixed workloads and independently tested volumes |
| Freedom to move | T01 · Native data integration | P3 · A reversible transfer including rights and history | P5–8 · Portable citations, change replay, cutover and exit rehearsal |
| Reliable information | T02 · Document intelligence | P4 · Print and handwriting linked to the original | P5–8 · Grounded answers, quality controls and optional private training |
| Faster, verifiable decisions | T03 · Evidence and workflow services | P5 · One reviewed fact through three channels | P6–8 · Accessibility, workflow receipts, usability and operational support |

### Dependencies and parallel work

- **Critical path.** Stable revision and evidence identifiers precede transfer mappings. Approved mapping and retention rules precede recognition. Verified anchors precede automated answers. Operations must demonstrate recovery before scale expansion.
- **Start discovery early.** During Phase 1, inventory report formats, source behaviour and benchmark environments. During Phase 2, prepare synthetic migration fixtures and labelled pages. During Phase 3, observe how officers verify clauses today. These activities do not bypass the previous phase’s acceptance tests.
- **Keep learning optional.** The [private model track](#learning) begins after evidence review works. A delayed model, index or training job cannot hold up record management.

### Two recurring demonstrations

Follow synthetic agreement **AGR-204** from version 3 to clause 7.2 and the renewal form. Separately, retrieve page 2 of statement **S-018** without exposing another account. Repeat both tests after transfer, access changes, recovery and each scale increase.

<a id="p1"></a>

## Phase 1 · Prove the content engine

**Months 1–3 · T04 · Accountable owner — content engineering lead**

Keep the local SQLite contract as a regression reference. Target private, versioned S3 storage and a DynamoDB revision catalogue in Sydney for the AWS path. Use synthetic data. The service must work with search, recognition and models turned off.

| First 90 days | Work in priority order | Evidence for the review |
| --- | --- | --- |
| Days 1–15 | Agree document, revision, original, rendition, customer and tenant identities. Define the two incumbent workloads, failure cases, retention classes and recovery needs. | Versioned contract, workload inventory, access matrix and signed success criteria. |
| Days 16–30 | Bind identity and current case rights at the service. Issue opaque keys. Stage uploads privately, quarantine unsafe files and compute a full SHA-256 digest. | Demonstrate denied access, duplicate submission, interrupted upload and an untrusted filename. |
| Days 31–60 | Commit the expected head, immutable revision, receipt, audit event and pending work together. Reconcile staged storage after failures. Page history and add resumable transfers. | Inject failure between object storage and catalogue commit. Prove one winning write and replay from the receipt. |
| Days 61–90 | Retrieve a pinned version, verify length and digest before release, check current permission again and restore from a protected copy. | Run the same repository contract locally and in a separately approved private test environment. Record results independently. |

### Gate 1 · Internal engine alpha

Use 10,000 documents across two tenants. Reconcile every acknowledged revision. Require zero wrong versions, silent corruption, duplicate commits, cross-tenant disclosures or lost protected acknowledgements. Test access revocation during a large transfer. Resolve every orphan or retain it explicitly for investigation.

**If the gate fails** · Keep the engine isolated. Reproduce the fault and repeat the full integrity suite before either workload depends on it. This test covers custody. The complete 10,000-document workflow returns in Phase 5.

<a id="p2"></a>

## Phase 2 · Support both engine workloads

**Months 4–6 · T04 · Accountable owner — core platform lead**

Formal entry follows Gate 1. [Review the local experiments](verification.html#P2.1) for both workloads. One custody service must handle documents that people edit and reports that need to reproduce an issued record. Share identity, grants, audit and recovery.

### Working documents

- Map object stores, schema inheritance, typed properties, relationships, folders and multiple filings. Maintain distinct working, current and released references.
- Add checkout, cancellation, major and minor versions, compound files, annotations and event subscriptions. Pin every element of a released composition.
- Test concurrent edits, an older released copy, changes to inherited rights and a refile while a record is on hold.

### Statement archives

- Pin each report definition, input stream and rendering resources. Start with one synthetic bank statement layout. Exercise PDF, line data and AFP samples against the required format inventory.
- Split statements deterministically, index account and period, reconcile counts and control totals, then publish a sealed generation. Preserve superseded runs.
- Retrieve and reprint a single authorised statement. Test missing overlays, changed fonts, an interrupted load, duplicate account keys and a held statement within an expiring batch.

### Gate 2 · Dual-workload alpha

| Demonstration | Required result |
| --- | --- |
| Agreement | A released copy stays readable while a private edit is pending. A rejected writer creates no extra release. |
| Report | Every expected page appears once in its intended statement. A missing resource prevents publication. An altered template cannot change an old reprint. |
| Shared controls | Holds survive restore. Denied objects stay out of results, counts, exports and audit views available to ordinary users. |

Record every unsupported behaviour in the comparison register. Keep unsupported cohorts at source. An incomplete report or access mismatch blocks its integration path. Engine alpha establishes representative workflows. Full parity is assessed in Phase 8.

<a id="p3"></a>

## Phase 3 · Move records in both directions

[Run the local migration rehearsal](phase-3.md) · Synthetic checks passed. Formal entry and Gate 3 remain open.

**Months 7–9 · T01 + T04 · Accountable owner — integration lead**

Enter after both engine paths pass Gate 2. Deliver extract, transform and load (ETL) inside ContentDesk. An administrator must be able to plan a transfer, explain an exception and prove the result without running a separate integration product.

### Work sequence

1. **Discover and map.** Inventory file shares, a working-document repository and a report archive. Capture native IDs, versions, filing relationships, retention triggers, group mappings, report resources and the source change watermark.
2. **Preview and import.** Add a mapping editor and dry run. Show expected bytes, counts and unresolved permissions. Support reference in place and read-only copy modes. Keep the source authoritative. Resume per partition and source version.
3. **Catch up.** Replay additions, corrections, deletions and access changes. Throttle bulk jobs before they harm interactive work. If a source has no reliable change feed, rehearse a controlled freeze and final comparison.
4. **Export and reopen.** Create documented manifests, original files, resource bundles, source-to-destination ID maps, review history and integrity receipts. Validate the package independently and re-import into an empty destination.

### Gate 3 · Reversible migration

For the selected synthetic cohort, reconcile 100% of versions, byte lengths, hashes, relationships, effective permissions, holds, statement members and pages. Require zero unexplained duplicates, omissions or silent access changes. Open both test records using their historical references after re-import.

Inject a failed batch and a changed source permission during transfer. Verify that only unfinished work resumes. Demonstrate a return to the original read route and keep source writes unchanged throughout.

**If the gate fails** · Quarantine the affected cohort, retain the original identifiers and resolve discrepancies before switching any authority. Repeat the export test with evidence anchors and review decisions in Phase 5.

<a id="p4"></a>

## Phase 4 · Make every field verifiable

[Run the synthetic review and administration exercise](phase-4.md) · Degraded scans missed the printed-field target. Gate 4 remains open.

**Months 10–12 · T02 + T04 · Accountable owner — document intelligence lead**

Enter with the reconciled records from Gate 3. Deliver native optical character recognition (OCR) for print and intelligent character recognition (ICR) for handwriting. Prioritise signed agreements, scanned forms and statements. Use trustworthy embedded text or report indexes where possible.

### Work sequence

1. Preserve the original. Detect page orientation, text layers, tables, reading order and handwritten regions. Track the transform from each image crop back to its original coordinates.
2. Persist a versioned recognition layer with page, polygon, text span, engine version, language and confidence. Reprocess failed pages independently. Keep historical evidence after a recognition upgrade.
3. Give reviewers a side-by-side crop and full page. Show partial coverage and contradictory passages. Save corrections, reasons and reviewer identity separately from the signed record.
4. Establish a labelled synthetic evaluation set. Split related versions by family. Include poor scans, skew, tables, handwritten amendments and deliberately absent fields. Test each approved class and language separately.

### Gate 4 · Assisted review

| Test | Proposed acceptance rule |
| --- | --- |
| Source fidelity | Every released citation opens the correct revision and region. A broken anchor produces an explicit warning and blocks automated use. |
| Field quality | Suggested initial target of 98% exact match for printed critical fields on the held-out set, including units and conditions. Report sample size and uncertainty for each class. |
| Handwriting | Require manual confirmation for critical handwritten values. Measure correction and missed-field rates. Send uncertain initials to review. |
| Degraded operation | Disable recognition. Exact retrieval, authorised reading and manual annotation must still work. |

If a class misses its threshold, keep that class manual. Adjust recognition or the review policy and rerun against an untouched evaluation set before widening scope.

<a id="p5"></a>

## Phase 5 · Complete the business workflow

[Run the local renewal pilot](phase-5.md) · Synthetic channel checks passed. The officer study and formal Gate 5 decision remain open.

**Months 13–15 · T03 with T01, T02 and T04 · Accountable owner — product lead**

Enter with at least one approved agreement class and one validated report layout. Deliver the first complete synthetic product pilot. All channels use the same permissions, typed facts, evidence references and review decisions.

### Demonstrate a renewal from start to finish

1. Import agreement AGR-204. Ask “How much notice do we need?” Return “At least 60 calendar days before renewal, in writing.” Keep the value proposed until reviewed.
2. Open version 3, page 4, clause 7.2 in one action. Review adjacent terms and uncertain initials. A newer amendment must block stale publication.
3. Confirm the answer in the native interface. Send the value, qualifiers, review state and evidence ID together through the enterprise API. Offer read-only discovery and citation through an approved Model Context Protocol (MCP) client.
4. Revoke access and retry from all three channels. Export and re-import the cohort. Confirm that authorised historical links still resolve to the same passage.
5. Package a candidate open-source model within the approved boundary. Test rules-only operation, model refusal, prompt injection, exhausted budgets and manual fallback. Require a separate human action for consequential updates.

### Gate 5 · First complete pilot

Repeat the 10,000-document, two-tenant suite across all four pillars. Require matching facts, source links and denials across all channels. No unsupported critical answer may be published. Exercise keyboard-only and phone review.

Run balanced trials with 12 officers using equivalent fictional cases. Compare the filing task with Box and clause verification with the current renewal process. Target at least 11 unaided completions, 25% lower median time than the existing workflow, no increase in wrong approvals and zero wrong-customer disclosures. Report filing and clause verification separately.

**If the gate fails** · Keep the workflow in supervised testing. Disable the affected model or client. Preserve the ability to verify a record manually.

<a id="p6"></a>

## Phase 6 · Rehearse enterprise operations

[Local build, acceptance evidence and outstanding operational work](phase-6.md)

**Months 16–18 · All pillars · Accountable owner — service reliability lead**

Enter after Gate 5 and a separately costed test plan. Exercise one million physically stored objects containing synthetic data. Record the number of logical documents, versions, pages, stored bytes and derivatives independently.

### Pilot backlog

- Integrate a test identity provider and changing case entitlements. Separate operating, export, key administration and records roles. Exercise key rotation, audit reconciliation, retention expiry, legal holds and disposal.
- Separate interactive services from background workers on the proposed AWS platform. Use SQS queues and tenant limits for ETL, recognition and search. Prove that retries cannot duplicate a workflow action. Rebuild an index without interrupting direct reads.
- Rehearse failure of the catalogue, queues, storage access, a key and a model endpoint. Restore into isolation. Replay holds, revocations and deletion records before opening traffic.
- Complete administrator guides, incident procedures, on-call ownership and metering. Record cost per thousand verified reads, per accepted field, per thousand statements and per retained terabyte.

### Gate 6 · Operational pilot

Collect a full month of eligible reads. Target 99.95% successful verified online deliveries. For warm online originals up to 2 MB, target a 99th percentile of five seconds to the first verified byte and 500 milliseconds for exact metadata. Report larger downloads and archived restores separately.

Recover from a zone failure within 15 minutes without losing an acknowledged revision. For a permitted asynchronous standby, separately test a four-hour recovery time and a maximum 15-minute loss window. For zero-loss classes, require verified durable copies in both approved locations before acknowledgement.

**If the gate fails** · Keep pilot traffic bounded. Reconcile the missing receipts or controls, reduce concurrency and repeat the drill. No customer-data cutover is authorised by this milestone.

<a id="p7"></a>

## Phase 7 · Find the safe size of a cell

[Local four-cell rehearsal, test outcomes and remaining qualification work](phase-7.md)

**Months 19–24 · T04 under all-pillar load · Accountable owner — platform lead**

Enter with a successful million-object recovery drill and measured unit costs. A cell is an independent deployment unit with its own storage, catalogue, workers and recovery boundary. Test 100 million logical documents as a candidate limit.

### Three experiments

| Window | Experiment | Evidence required |
| --- | --- | --- |
| M19–20 | Increase stored volume in steps. Replay busy customers, long version histories, large originals and uneven report loads. | Identify the first limit hit by storage, reads, writes, backlog or recovery. Report per-tenant tails and cost. |
| M21–22 | Introduce another cell. Copy one partition while it remains active. Fence the previous writer, replay changes and switch the routing generation. | Show only one valid writer, no lost or duplicated revision, stable evidence IDs and a rehearsed reversal. |
| M23–24 | Run interactive traffic together with migration, report intake, recognition and index rebuild. Remove a zone and isolate a cell. | Prove isolation, pressure controls and recovery. Verify that unrelated tenants continue to meet their objectives. |

### Gate 7 · Capacity envelope

Sustain a representative peak and a complete nightly load. Repeat Gate 6 service tests. Require 99% of eligible text indexed within five minutes of availability and a 95th percentile within two seconds for the first 25 authorised results across up to four cells. Record partial coverage and recognition delays separately.

Publish a per-cell operating limit for documents, retained bytes, peak rates, report pages and recovery time. Start planning at 70% of the measured limiting capacity. Keep separate provision for failover and skew.

**If the cell reaches its limit early** · Lower the supported ceiling and reprice the fleet. Repeat isolation and recovery at that ceiling. A smaller validated deployment can still enter a bounded release review. Do not extrapolate a billion-document claim.

<a id="p8"></a>

## Phase 8 · Prove replacement readiness

[Local controls, reversal and outstanding evidence](phase-8.md)

**Months 25–30 · All pillars · Accountable owner — product director**

Enter with the measured cell limit, matched incumbent environments and an independently reviewed test plan. Freeze the versions, workloads, protection levels, costs, clients and acceptance thresholds before comparison. Turn generative AI off for core tests. Report p99, the time within which 99% of eligible requests finish.

| Comparison | Required behaviour | Proposed improvement |
| --- | --- | --- |
| IBM FileNet Content Engine | Match required classes, relationships, versions, ACLs, checkout, search, subscriptions and integrations. | At equal successful throughput, at least 20% lower p99 verified retrieval time during migration and 25% shorter verified recovery. |
| IBM Content Manager OnDemand (CMOD) | Match report ingestion, indexed lookup, visual fidelity, reprints, page access, retention and archive restoration. | At least 20% more reconciled statements per hour and 20% lower p99 time to the first authorised online page. |
| Combined service | Run both with a nightly batch, migration and one cell impaired. Protect interactive work and isolate failures. | Meet both workload objectives without increasing the error rate or total cost for equivalent work. |

For the illustrative archive run, target ten million three-page statements in two hours. That requires 1,389 statements and 4,167 pages per second before retries. Meeting that load alone cannot establish superiority.

### Gate 8 · Release decision

Pass every mandatory scenario and in-use integration. Repeat paired cold and warm runs in random order. Require the 95% confidence bound to clear each improvement threshold. Publish failures and native versus equivalent verified timings. No critical regression is acceptable. Missing baseline evidence leaves the comparison open.

Rehearse one synthetic cohort through read-only comparison, source write freeze, final delta, reconciliation, authority switch and reversal. Before reverting after a new write, fence the destination, replay its changes back and reconcile again. Never reopen two writers.

**Release options** · Approve a separately governed rollout within tested limits, continue coexistence, or defer. A failed workload stays at source. Both comparisons must pass before claiming replacement of both engines. A successful pilot alone cannot retire a repository.

<a id="p9"></a>

## Phase 9 · Qualify billions independently

[Local sample results, signed inventories and outstanding qualification work](phase-9.md)

**Month 31 onward · T04 and the full product · Accountable owner — capacity programme lead**

Start only with Gate 8 evidence, a funded environment, a validated service envelope and explicit authority for the proposed test volume. Recalculate the figures below from measured inventory before sourcing capacity.

| Independent campaign | Seven billion | Ten billion |
| --- | ---: | ---: |
| Retained originals at 2 MB plus 20% history | 16.8 PB | 24 PB |
| Cells if 100 million qualify and planned occupancy is 70% | 100 | 143 |
| Minimum imports per productive second over 180 days at 70% duty | 644 | 919 |
| Peak interactive reads per second at 20× mean | 1,081 | 1,544 |
| Payload with history before verification, retries and protocol overhead | 12.35 Gbit/s | 17.64 Gbit/s |

### Gate 9A · Seven billion

Verify actual bytes and version distribution, hot collections, permissions, cell placement, restore throughput, cost and cross-cell routing. Run the approved mixed workload, the two incumbent comparisons and a disruption drill. Independently reconcile every manifest. Document precisely which logical records and physical bytes were exercised.

### Gate 9B · Ten billion

Proceed only after closing 9A findings and reassessing cost. Recalculate capacity for the new distribution and sign off a fresh test plan. Repeat the full workload and recovery tests at ten billion, including first-page access and reprints. Verify old citations after partition movement and export.

**Time and cost** · The 180 days model a migration workload. Scheduling the two campaigns needs measured loading speeds, retention, backup, transfer, compute, cleanup and recovery budgets. No completion date is assumed. A simulated catalogue can test routing only. If full funding is unavailable, report the largest verified scale and label all larger scenarios as projections.

<a id="learning"></a>

## Optional track · Private model learning

[Phase 10 local extension](phase-10.md) exercises dataset boundaries, withdrawal and paired evaluation before any training decision. It runs independently of the outstanding Phase 9 capacity gates.

**Starts with Phase 5 · T02 with T01, T03 and T04 · Accountable owner — AI governance lead**

ContentDesk should ship a supported open-source model inside the enterprise boundary. Evaluate the architecture’s English-language candidate, Ai2 Olmo 3 7B Instruct, against smaller alternatives and deterministic rules. Verify licence, accuracy, language coverage and serving cost before choosing. Training remains off by default.

| Earliest window | Capability | Approval evidence |
| --- | --- | --- |
| P5 · Grounded answers | Retrieve permitted passages and require citations. Offer a pinned built-in model, an enterprise-approved endpoint or no inference. | Compare accuracy, abstentions and cost with manual and rules-only review. Enforce input, output and retry limits. |
| P6 · Feedback collection | Collect only permitted, reviewed corrections in a separate dataset. Record source, purpose, audience and expiry. | Reproduce the manifest, isolate related document families from evaluation, rehearse withdrawal and test deletion obligations. |
| P7 · Private adaptation | Train an isolated adapter on approved examples using a separate budget. Compare with the unchanged base on identical evidence. | Demonstrate a proposed 10% relative reduction in review time with no loss of full-field accuracy or critical group regression. |
| P8 onward · Recurring evaluation | Schedule batches by drift or approved volume. Trial continued pretraining only if simpler methods miss specialised terminology. | Require privacy, memorisation, access, cost and rollback tests for every release. Require model and business owner approval. |

### Protect the enterprise boundary

Never treat access or a reviewer correction as training consent. No pooling across customers. Cap training tokens, GPU-hours and retained checkpoints separately from inference. If scope is withdrawn, stop affected jobs, quarantine derived models and return to a clean release. Rebuild from a clean ancestor where needed.

**Stop rule** · Any observed disclosure or critical incorrect citation blocks model promotion. Keep the released engine, authorised original and manual workflow available.

<a id="people"></a>

## People, investment and dependencies

**Planning assumption** · The windows assume parallel work by a dedicated product team with access to enterprise specialists. These staffing ranges are estimates for sequencing. They are neither approved positions nor a cost quote.

| Window | Illustrative staffing | Primary allocation |
| --- | --- | --- |
| P1 · M1–3 | 8–10 full-time equivalents | Core engineering, reliability, test automation, product and security. Bring in records specialists for the custody contract. |
| P2–3 · M4–9 | 14–18 | Retain the engine team. Add report-format specialists and integration engineers. Secure administrators for both source systems. |
| P4–5 · M10–15 | 20–26 | Add recognition, model evaluation, experience design, accessibility and workflow integration. Reserve officer time for trials. |
| P6–8 · M16–30 | 24–32 | Add performance engineering, incident response, recovery, service support and independent benchmark oversight. |
| P9 · Separate decision | Re-estimate after P7 and P8 | Size operations and migration staffing against measured queues, exception rates, running costs and restoration time. |

### Decisions that control the schedule

- **Before Phase 1.** Product and records owners nominate the first agreement class, report layout, identity authority, retention triggers and recovery classes. Confirm allowed locations for originals, keys, derived data and backups.
- **By Phase 2.** Source owners identify installed versions, options, custom applications, print resources, data distributions and supported export methods. Missing access to a baseline blocks a comparison claim.
- **Before Phase 5.** Select pilot personas, task baselines, supported languages, critical fields, model policies and permitted workflow destinations. Freeze the evaluation dataset before tuning.

### Investment reviews

Initially estimate Phase 1 alone. At each expansion, multiply team-months by the agreed loaded monthly rate. Add physical storage, test traffic, compute, licence access, independent testing and dual operation. Track recurring service costs separately from one-time migration and verification. Pause the next volume increase if projected spend exceeds the approved envelope.

<a id="controls"></a>

## Risk controls and release decisions

**Each gate needs an evidence owner and a decision.** Product records the supported scope. Engineering records the test configuration. Security and records management review access, retention and exceptions. Operations signs off restoration and support readiness.

| Warning signal | Owner and response |
| --- | --- |
| A receipt has no retrievable version, a wrong digest or missing audit evidence | Engine lead stops affected releases, isolates the cohort and independently reconciles custody before reopening. |
| A source permission, hold or report resource cannot be represented | Migration lead keeps the source authoritative. Records and archive owners agree a mapping and rerun comparisons. |
| Busy tenants or nightly loads breach read objectives | Reliability lead throttles bulk work, isolates queues and lowers cell occupancy until the repeat test passes. |
| OCR misses a critical field or a model cites the wrong version | Intelligence lead routes the class to manual review, rolls back the release and reruns held-out tests. |
| A scale test exceeds budget or the incumbent cannot be reproduced | Programme lead pauses expansion, records the proven scope and revises the forecast. No comparative claim is released. |

### Review rhythm and evidence

Every two weeks demonstrate the relevant agreement and statement scenario. Monthly, review risks, staffing, spend, scope changes and the next decision. At each phase end, record the workload seed, environment, product versions, volumes, error counts, tail latencies, cost, exceptions, rollback evidence, owners and sign-off date.

Choose **advance**, **repeat with a named corrective action**, or **hold the affected scope**. Never waive an integrity, disclosure or prohibited-disposal failure. Retest previously accepted workflows whenever a dependency changes.

### First decision

The proposed first funding decision covers the 90-day engine plan only. Its output would be the Gate 1 evidence pack and a revised estimate for Phase 2. Product development, AWS provisioning, data migration and model training all remain outside this planning document.
