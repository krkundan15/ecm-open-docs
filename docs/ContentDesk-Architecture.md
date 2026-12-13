# ContentDesk | Enterprise product architecture

**Proposed design · 13 December 2026 · Review edition 1.0**

Give people the business answer, the exact evidence and a reliable way to take their records with them. Preserve that chain as the estate grows to billions of documents.

[Read the illustrated edition](ContentDesk-Architecture.html) · [Printable PDF](ContentDesk-Architecture.pdf) · [Product vision](vision.md) · [Current prototype](architecture.md) · [Scale assumptions](scale.md)

## The business and technology pillars

![ContentDesk connects four business outcomes to four technology pillars](ContentDesk-Pillars.svg)

**ContentDesk connects the four pillars.** It gives people a consistent way to move a record, understand it, verify a decision and recover the original. Each column shows the primary technology behind one business outcome. The content engine underpins every column.

| Business pillar | Enabling technology | How the enterprise measures value |
| --- | --- | --- |
| B01 · Freedom to move content | T01 · Native data integration | Percentage of versions, permissions and references reconciled after transfer. Time operations are interrupted during cutover. |
| B02 · Reliable business information | T02 · Document intelligence | Percentage of complete fields correct on first review, including units, dates and conditions. Time spent correcting exceptions. |
| B03 · Faster, verifiable decisions | T03 · Evidence and workflow services | Median time to a verified decision, wrong approvals and proportion of published answers with a working source link. |
| B04 · Continuity at scale | T04 · Scalable content engine | Verified retrieval, report load rate, first-page latency, recovery time and any lost acknowledged revisions. |

**One renewal, four outcomes** · Move the signed agreement with its version history. Read the printed terms and flag uncertain handwriting. Check the clause before updating the renewal form. Reopen the same evidence years later, even if the storage location has changed.

## Contents

- [01 · The architecture decision](#s01)
- [02 · How the pieces fit](#s02)
- [03 · AWS deployment boundaries](#s03)
- [04 · Identity, custody and business time](#s04)
- [05 · Partitioning the content engine](#s05)
- [06 · Commit a managed revision](#s06)
- [07 · Retrieve exactly what was cited](#s07)
- [08 · Route, split and move cells](#s08)
- [09 · Native ETL and repository coexistence](#s09)
- [10 · Reconciliation, cutover and exit](#s10)
- [11 · Native recognition and human correction](#s11)
- [12 · Business search and evidence anchors](#s12)
- [13 · Native interaction and review](#s13)
- [14 · Shared API and MCP contracts](#s14)
- [15 · Enterprise control of model use](#s15)
- [16 · Security, records and audit](#s16)
- [17 · Reliable background processing](#s17)
- [18 · Capacity at seven and ten billion](#s18)
- [19 · Peak traffic and migration sizing](#s19)
- [20 · Token limits and operating cost](#s20)
- [21 · Recovery and continuity](#s21)
- [22 · Service objectives and operations](#s22)
- [23 · Proving the design](#s23)
- [24 · Built-in open-source AI](#s24)
- [25 · Continuous training inside the enterprise](#s25)
- [26 · Learning permissions and data lineage](#s26)
- [27 · Learning roadmap and release gates](#s27)
- [28 · Two workloads, one content engine](#s28)
- [29 · FileNet content services baseline](#s29)
- [30 · CMOD report archive baseline](#s30)
- [31 · Statement storage and retrieval](#s31)
- [32 · What surpassing both requires](#s32)
- [33 · Decisions before implementation](#s33)

<a id="s01"></a>

## 01 · The architecture decision

**Make exact retrieval independent of AI, search and migration.** Every business fact must lead back to the authorised original version. Organise storage and processing into regional cells that can be added, tested and recovered independently.

### What the customer experiences

A procurement officer asks “How much notice do we need?” in renewal AGR-204. The proposed answer is **at least 60 calendar days before renewal, in writing**. One action opens version 3, page 4, clause 7.2 with the surrounding terms visible. A reviewer checks a handwritten annotation before publishing the value and its evidence link to the renewal system.

| Technology pillar | What ContentDesk supplies |
| --- | --- |
| T01 · Native data integration | Built-in extract, transform and load (ETL) handles connectors, mappings, replay, reconciliation and portable export. |
| T02 · Document intelligence | Optical character recognition (OCR) reads print. Intelligent character recognition (ICR) reads handwriting. Both feed a native review queue. Recognition creates anchored derivatives while originals remain unchanged. |
| T03 · Evidence and workflow services | The UI, enterprise API and Model Context Protocol (MCP) tools share permissions, typed facts, review state and evidence resolution. |
| T04 · Scalable content engine | The engine owns the authoritative revision, exact byte locator, integrity proof, lifecycle state and custody history for managed records. |

**Built-in open-source AI** · Start with source-grounded answers. The future learning programme in sections 24–27 uses approved unstructured content and corrections to improve the model within each enterprise.

### Scope of this proposal

The current banking prototype has a local Node service, SQLite or private AWS storage, synthetic customers, versioning and verified downloads. Its fixed grants, buffered uploads and whole-customer reads are prototype constraints. Previous smoke tests only cover a small synthetic dataset.

The target is an enterprise product operated in an approved AWS environment, initially modelled on Sydney. This document makes design recommendations. It does not change the running system, authorise deployment or claim production readiness.

> **Decision requested** · Approve the architecture for review against real inventory, access rules and recovery needs. Prove the engine first. Require separate proof of superiority over IBM FileNet Content Engine and IBM Content Manager OnDemand (CMOD) under the gates in sections 28–32.

<a id="s02"></a>

## 02 · How the pieces fit

The product has a management plane for configuration and a regional data plane for customer work. A **cell** is a repeatable deployment unit with its own authoritative catalogue, object namespace, admission limits and recovery boundary.

~~~text
ENTRY       Native UI | Enterprise API | Approved MCP client
ACCESS      Session or service identity | Purpose | Regional router
PRODUCT     Business context | Evidence and review | Transfer jobs
ENGINE      Revision catalogue | Original bytes | Custody and holds
DERIVED     Native OCR and ICR | Search | Optional model execution
~~~

### Boundaries and ownership

| Boundary | Responsibility | Contents that stay out |
| --- | --- | --- |
| Management plane | Tenant placement, allowed regions, signed configuration, model and connector releases, aggregate capacity | Documents, user questions, customer names, embeddings and raw grants |
| Regional access layer | Authenticate, bind tenant and business purpose, locate the cell and enforce limits | Direct client selection of physical stores or execution roles |
| Cell | Commit versions, enforce grants and holds, serve exact reads, retain audit evidence and run local workers | Other cells’ credentials and unrestricted cross-region replication |
| Enterprise systems | Supply identity, business relationships, repository authority and approval decisions | Direct modification of engine tables or object pointers |

**Read the diagram as dependencies.** The access layer sends a command to the owning cell. A successful commit emits work for derivatives. An exact read bypasses that work. Native ETL moves bytes through the same controlled intake and release paths as ordinary users.

**Isolation during disruption.** Each cell caches signed routing and product configuration for a bounded period. Existing work can continue while ownership and authorisation remain provable. A stale route cannot authorise a write. If current grants cannot be checked, access stops.

AWS describes the failure-isolation rationale in its [cell-based architecture guidance](https://docs.aws.amazon.com/wellarchitected/latest/reliability-pillar/rel_fault_isolation_use_bulkhead.html).

<a id="s03"></a>

## 03 · AWS deployment boundaries

Use AWS as the infrastructure base. Ship ingestion, recognition, evidence review and model governance as ContentDesk capabilities under one release, administration experience and support contract. Internal workers can scale separately without requiring customers to install separate products.

| Responsibility | Proposed AWS placement | Constraint |
| --- | --- | --- |
| Enterprise entry | Enterprise identity federation, regional load balancer, private connectivity where required, request filtering | Authenticate each channel. Keep bulk bytes off the ordinary JSON request path. |
| Request handling | Stateless ContentDesk services on Amazon ECS across availability zones | Separate pools for interactive requests, verified downloads and background work. |
| Original content | Private versioned S3 buckets for staging and managed content, KMS encryption, selected Object Lock policies | Pin exact versions. Isolate staging, originals, derived content, transfer packages and audit records. |
| Authoritative state | Regional DynamoDB tables per cell, transactional updates and consistent base-table reads | One writer location per partition. No cross-region atomic commit assumption. |
| Transfer and recognition | ContentDesk workers on ECS, EC2 capacity for specialised CPU or GPU workloads, SQS work queues | ContentDesk supplies the ETL, OCR and ICR software. No external recognition service is required. |
| Discovery and AI | Regional OpenSearch projections, optional vector indexes, built-in open-source model runtime or governed endpoint | No obligation to index or embed the entire estate. Disable optional inference independently. |
| Operations | CloudWatch metrics and traces, CloudTrail infrastructure activity, protected application audit archive | Separate operations access from records access. Scrub payloads at collection. |

### Deployment choices

Prefer dedicated accounts and keys for high-isolation tenants. Permit shared cells for compatible tenants only after isolation and noisy-neighbour tests. Separate development, qualification and production environments. Read access, operational support, key administration and deployment each use distinct identities.

The starting design uses one regional home for each collection. Another region becomes a recovery destination only if the enterprise permits its data, keys, metadata and derived information there.

<a id="s04"></a>

## 04 · Identity, custody and business time

A **document** is a logical record. A **revision** names fixed bytes. A **rendition** is a derived view. An **evidence reference** identifies a location within a revision. A **fact** records an interpretation that can be reviewed or superseded.

~~~text
BUSINESS    Agreement AGR-204 | Renewal case | Applicable date
RECORD      Document D81 | Revision V3 | Digest and custody
EVIDENCE    EV-204-3-72 | Page 4, clause 7.2 | Highlight coordinates
DECISION    60 calendar days | Written notice | Reviewer decision
~~~

| Entity | Durable identity and important fields |
| --- | --- |
| Source link | Tenant, repository instance, native object store, version series and immutable source version. Keep original path and source timestamps as provenance. |
| Document head | Opaque document ID, owning partition, current revision ID, monotonic sequence, access policy version and lifecycle state. |
| Revision | Revision ID, parent, SHA-256, byte length, media type, creation and effective dates, immutable blob ID or federated locator. |
| Blob placement | Append-only history of verified locations containing bucket, opaque key and exact storage version. Resolve through a controlled active placement pointer. |
| Evidence | Evidence ID, revision, rendition and digest, locator type, position, context fingerprint and source integrity status. |
| Fact and review | Field, value, unit, qualification, evidence IDs, extraction method, reviewer, decision, time and superseded fact ID. |

### As-of questions

Store **effective time** separately from **recorded time**. A March amendment registered in April can change the answer to “what applied in March?” without changing “what did the officer know in March?” Preserve both histories. Overlapping terms or missing dates trigger review.

An immutable revision can have new access decisions and storage placements. A move may change where bytes are read. It must never change the cited revision, its hash or the meaning of a past decision.

<a id="s05"></a>

## 05 · Partitioning the content engine

Route one document to one writer. Use a large, fixed set of virtual partitions per tenant and residency zone. Map these to cells through a versioned directory. Moving a partition changes its owner while keeping document and evidence IDs stable.

### Access paths

| Request | Proposed key or index | Consistency |
| --- | --- | --- |
| Open a document | Tenant, home partition and document ID → head | Strong read for the head and authority checks |
| Read a revision | Same document partition key and sort key containing the exact revision ID | Direct base-table lookup. No scan and no “latest” substitution. |
| Browse history | Sequence-to-revision entries split into bounded time or sequence ranges | Reverse-page with stable cursor and a captured upper sequence |
| List a case or contract | Tenant, business ID, time bucket, deterministic stripe → sorted document links | Projection with freshness watermark. Recheck candidates. |
| Resolve an evidence ID | Opaque ID carrying a stable routing hint → revision, locator and review trail | Authoritative lookup and current access check |
| Resume a source import | Hash of source namespace, native document and native version → receipt | Conditional reservation and replay-safe mapping |

### Control hot keys

Never place an entire bank, month or large customer under one writable key. Split exceptional business lists across stripes and merge bounded pages. Split history for extremely active records, but serialise changes to a single head. Queue or reject competing writes to that head before consuming the rest of the cell.

Signed cursors bind tenant, filter, order, watermark and expiry. Reauthorise every page. Index pages return identifiers and minimal labels before hydration. Exact reads must not depend on list freshness.

See [DynamoDB write sharding](https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/bp-partition-key-sharding.html) and [read consistency](https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/HowItWorks.ReadConsistency.html). Strong reads use base records. A global secondary index cannot supply that guarantee.

<a id="s06"></a>

## 06 · Commit a managed revision

A file reaches the business workflow only after its exact bytes, policy and catalogue entry agree. This is the common write path for browser uploads, API submissions and native ETL.

~~~text
INTAKE      Reserve request | Stage parts | Quarantine
PROVE       Scan content | Hash original | Confirm final placement
COMMIT      Check owner and head | Write revision | Record receipt
PUBLISH     Return revision ID | Dispatch events | Build derivatives
~~~

1. **Reserve.** Authorise the actor and purpose. Bind the idempotency key to tenant, operation, target document, expected head and payload identity. Issue a short-lived upload session limited to its staging key and size.
2. **Receive.** Upload directly into private quarantine. Track parts and resumable state. Isolate malware scanning and format inspection. Reject or quarantine damaged, prohibited or uninspectable content according to policy.
3. **Verify.** Compute an independent full-byte SHA-256 and size. Promote to a distinct, non-overwriting object key. Verify the final pinned version against those bytes and confirm required retention protection before acknowledgement.
4. **Commit.** In one bounded regional transaction, condition on active ownership epoch, current policy and expected head. Insert the immutable revision, advance the head and record the receipt, custody event and pending work. Return success only after this transaction commits.
5. **Recover.** A lost response is resolved by receipt lookup. Reuse with changed input conflicts. A losing writer receives a conflict and must reload. A verified object without a committed pointer remains inaccessible pending reconciliation.

> **Integrity detail** · Multipart checksums can represent a composition of part hashes. Store a separately computed whole-file digest. Never substitute an ETag or an unverified client assertion. See [S3 upload checksum semantics](https://docs.aws.amazon.com/AmazonS3/latest/userguide/checking-object-integrity-upload.html).

S3 and the catalogue do not share a transaction. Keep an intake ledger, reconcile open sessions and unreferenced versions, and require proof of no committed reference or preservation obligation before cleanup.

<a id="s07"></a>

## 07 · Retrieve exactly what was cited

A direct read needs the current identity, routing decision, authoritative revision, key access and source bytes. It must remain available during a model outage or search rebuild whenever these dependencies are healthy.

~~~text
REQUEST     User or workflow | Document and revision | Purpose
RESOLVE     Live grant | Revision manifest | Exact placement
VERIFY      Private fetch | Full SHA-256 | Compare length and digest
RELEASE     Recheck access | Record decision | Deliver or refuse
~~~

### Release protocol

- Resolve “current” once to an immutable revision. Historical references always specify that revision explicitly. Bind preview and download requests to the same identity.
- Fetch the exact storage version into encrypted staging inside the approved boundary. Verify every byte before releasing a download. For large files, stream into bounded encrypted scratch storage and return a pending receipt while verification completes.
- Recheck access just before release, record a durable audit decision and serve the verified copy through an authorised delivery service. Check long transfers at segment boundaries. Discard temporary copies on expiry. Do not issue a raw object link that bypasses verification.
- Verify a derived preview against its own manifest and the source revision. If the original is unavailable, distinguish a permitted historical rendition from a currently verified original.

### Hard cases

| Condition | Behaviour |
| --- | --- |
| Missing version, wrong digest or failed decryption | Withhold bytes, alert the cell owner and attempt recovery from a verified copy. Never return a nearby revision. |
| Archived original | Return a restore job and expected service class. Reauthorise and verify after restoration. |
| Source held elsewhere | Check the external grant and pin the source version. If its identity cannot be confirmed, mark the evidence unresolved. |
| Revocation after delivery | Stop future reads and invalidate controlled caches. Previously downloaded copies cannot be recalled by the platform. |

**Performance consequence.** Measure time to verified first byte by file-size class. The verification cost for a multi-gigabyte file cannot be represented by the latency of a metadata lookup.

<a id="s08"></a>

## 08 · Route, split and move cells

A cell owns a measured share of the estate. Adding cells provides capacity only when requests can find the right owner without broadcasting to the fleet.

### Placement and admission

Select the permitted region from enterprise policy. Resolve the tenant and stable partition from the authenticated business context or opaque document reference. A small directory returns the owner, assignment generation and service health. It contains no document text.

The router uses a signed, cached map. The cell checks the owning generation during commit. A stale router must refresh on a mismatch. A unique source mapping or creation receipt fixes ownership before retries can allocate another document.

| Growth signal | Response before moving content |
| --- | --- |
| Bytes or object count | Forecast time to capacity, increase eligible storage or allocate new partitions elsewhere. |
| Queue age or write throttling | Reduce bulk intake, redistribute hot business indexes and reserve throughput for live operations. |
| High read concentration | Add authorised read capacity and encrypted, version-keyed caches. Prevent a hot document from starving other tenants. |
| Increasing recovery time | Lower the maximum cell size. Recoverability is a capacity limit even when storage is cheap. |

### Move one partition safely

1. Copy a snapshot into a non-serving destination and replay ordered changes while the old owner continues serving.
2. Close the source write gate with a conditional epoch change. Drain accepted writes, record the final sequence and reconcile every revision, hold and grant.
3. Advance the directory generation only after the destination proves readiness and the old writer is fenced. Activate exactly one writer. Retain the source as a restricted recovery copy.
4. If the move fails before activation, resume the old owner under a fresh generation. After destination writes begin, reverse the replication and reconciliation sequence before returning ownership.

> **No split ownership** · When the old writer cannot be fenced, pause writes for that partition. Reject stale routes to prevent two valid heads. A directory outage must not trigger a fleet-wide scan.

<a id="s09"></a>

## 09 · Native ETL and repository coexistence

ETL is an administrator workflow inside ContentDesk. The product includes its own source adapters, mapping editor, scheduling, progress, retries and exception review. Separate worker pools isolate resource consumption. Customers need no separate integration runtime.

### Three custody modes

| Mode | Source of truth | Guarantees and limits |
| --- | --- | --- |
| Connect in place | External system | ContentDesk stores approved identifiers and projections. Reads depend on source availability, versioning and permissions. |
| Copy and compare | Source remains authoritative | Destination is read-only for the cohort. Compare bytes, version order, access and retention before allowing cutover. |
| Manage in ContentDesk | Content engine after approved handover | The engine owns writes, revision identity, availability and lifecycle evidence. Source retirement is a separate decision. |

### Transfer job

1. **Discover.** Inventory by source instance and class. Capture byte distributions, object counts, deleted records, folders, dependencies, access inheritance, holds and available change feeds. Identify missing capabilities before moving data.
2. **Plan.** Select a cohort and custody mode. Version the mapping of identifiers, dates, labels, business keys, principals and permissions. Preview a sample and estimate transfer time, storage and exceptions.
3. **Extract.** Capture a source watermark before the snapshot. Checkpoint by bounded partition and source version. Throttle workers to protect the source. If a reliable feed is absent, require a repeat comparison and controlled write freeze.
4. **Transform.** Convert metadata and relationships. Keep originals intact. Treat ambiguous identity mappings as exceptions. Never turn an unresolved deny into access.
5. **Load.** Reserve a source-version receipt, commit through the managed write path and record success only after durable acknowledgement. Resume from receipts without creating duplicate revisions.

For legacy repository coexistence, retain the repository instance, object store, version series, individual version, original filing relationships and security mapping. A path alone cannot identify a version.

<a id="s10"></a>

## 10 · Reconciliation, cutover and exit

Moving a collection out must be as deliberate and repeatable as bringing it in. The administrator sees a comparison by cohort, with exceptions linked to individual source versions.

~~~text
PREPARE     Inventory | Snapshot | Capture changes
COMPARE     Verify bytes | Test access | Resolve exceptions
SWITCH      Fence writes | Drain changes | Change authority
EXIT        Export manifest | Reopen evidence | Approve retirement
~~~

### Reconciliation rules

Compare **100% of the in-scope version manifest** by identity, length, digest, parent and version order. Reconcile missing, duplicate and unexpected entries separately. Compute and compare effective grants, holds and retention mappings. Exercise allowed and denied personas independently. Sampling a user journey cannot replace manifest reconciliation.

Where a source cannot produce a trustworthy digest, read and hash its pinned bytes. If it cannot supply a stable version, report the custody limitation and require a frozen snapshot before certifying equivalence. Block cutover for affected records until the gap is resolved.

### Transfer package

| Package part | Required contents |
| --- | --- |
| Original files | Byte-identical files per version, signatures and attachment relationships. Use portable paths backed by an explicit ID map. |
| Documented manifests | Versioned JSON Lines schemas for revisions, ownership, source IDs, dates, relationships, identifiers, lengths and SHA-256 values. |
| Governance and evidence | Principal mappings, effective controls, holds, verified facts, review history, evidence IDs, rendition fingerprints and anchors. |
| Verification | Signed inventory, checkpoint, known exceptions and instructions for independent validation without a ContentDesk runtime. |

At cutover, stop conflicting writes, drain deltas to the final watermark and switch one authority. Reopen historical evidence at the destination through a customer-owned resolver or exported link map. Publish no public redirects to protected content.

**Rollback** requires tracking every post-cutover mutation. Fence the new writer, replay changes back and reconcile before reversing the route. Keep both systems recoverable until the owner signs off. An export never implies deletion.

<a id="s11"></a>

## 11 · Native recognition and human correction

ContentDesk ships the recognition models, layout analysis, processing queues and correction interface. OCR reads printed content. ICR interprets handwriting. Execution stays inside the approved environment, including when external model services are disabled.

~~~text
INPUT       Committed version | Processing grant | Format detection
READ        Native text or page image | Layout | OCR and ICR
ANCHOR      Words and tables | Page geometry | Confidence
REVIEW      Uncertain regions | Human correction | Publish new layer
~~~

1. **Admit.** Verify the exact input version, processing policy, language, format and page limits. Parse inside a sandbox with restricted network access. Route encrypted or unsupported material to a controlled exception queue.
2. **Recognise.** Prefer a usable embedded text layer. Render only necessary pages. Detect orientation, columns, forms, diagrams, tables and handwriting. Keep image adjustment transforms so coordinates map back to the original.
3. **Assemble.** Store a versioned layout graph of pages, regions, reading order, spans, cell relationships, bounding polygons and confidence. Store bulky text and geometry as encrypted derived objects. Publish small pointers and provenance in the catalogue.
4. **Review.** Route uncertain or high-impact fields to a person using thresholds calibrated by document type and language. Show the crop beside the full original page. Preserve the machine reading, correction, actor, reason and time separately.
5. **Reprocess.** Key work by input revision, page, policy and pipeline version. Retry only failed pages. A replacement model writes a new layer. Preserve the historical layer needed for an accepted citation.

### Quality and failure

Measure printed character error rate, handwriting field accuracy, table structure, anchor placement, review rate and pages per worker-second on labelled samples. Report errors by language, scan quality and form class. Do not equate recognition confidence with legal meaning or identity.

If only part of a file is processed, display page coverage. No-inference collections retain permitted original access and manual annotation. Failed OCR cannot prevent an authorised exact download.

<a id="s12"></a>

## 12 · Business search and evidence anchors

The catalogue answers “which version?” Search helps find candidates. Neither a search match nor a model response grants access or establishes the truth of a claim.

### Retrieval plan

1. Resolve the tenant, business identifier, collection, date and permitted cells. Prefer a direct record or accepted fact when possible. An unbounded enterprise search becomes a separately authorised background query.
2. Search eligible structured fields and approved lexical text first. Use optional embeddings for permitted collections only. Filter before ranking, bound candidates per cell and merge by relevance and version.
3. Recheck current document permissions, fields, source version and eligibility before exposing titles, snippets, counts, previews or model context. Keep denied records out of suggestions and aggregate counts.
4. Return coverage, index age and any unresolved sources. Show “no verified answer” if evidence is insufficient. A partial result must not imply the absence of an amendment.

### What a stable citation opens

| Content | Anchor and verification |
| --- | --- |
| PDF, scan or letter | Page identity, normalised polygon, rotation, crop and text span. Check the referenced rendition hash before highlighting. |
| Spreadsheet | Workbook revision, sheet ID, cell range, headers and captured formula or displayed value. Do not silently recalculate. |
| Email and attachment | Immutable message identifier, part path, attachment digest and passage offsets in the approved representation. |
| Drawing or photograph | Sheet or frame, dimensions, marked region, orientation and rendition transform. |
| Audio or video | Original media revision, track and time base, start and end times, transcript revision where permitted. |

Rebuild derived indexes from manifests and the committed event history into a separate generation. Compare coverage and rights, replay deltas and switch readers atomically. Keep the previous generation for rollback within policy.

> **No guessed highlight** · If a rendition changes and an anchor cannot be verified, open the pinned original with an unresolved-location warning. Never silently substitute a similar passage.

<a id="s13"></a>

## 13 · Native interaction and review

The simplest path is a single question in the context of work. The product infers the business object from an authorised application session. When scope is ambiguous it asks the user to choose a record or date before answering.

### What the officer sees

| Moment | Screen behaviour | Engine responsibility |
| --- | --- | --- |
| Ask | “How much notice do we need?” under agreement AGR-204 | Establish business context, date, source coverage and access. |
| Answer | “At least 60 calendar days, in writing, before renewal.” Mark as proposed. | Return a typed value, conditions and evidence IDs. Preserve competing terms. |
| Verify | One action opens page 4, clause 7.2 of version 3. Adjacent clauses stay visible. | Reauthorise, resolve the exact revision, validate the anchor and serve an approved rendition. |
| Correct | Zoom to the uncertain initials. Confirm, correct or flag the field. | Store the review event, reviewer and reason without changing the signed record. |
| Use | Send the approved fact and reference together to the renewal form. | Recheck the target, permission, dependency versions and review state before publication. |

### Fact lifecycle

**Proposed → pending review → accepted, corrected or rejected.** A changed source, policy or dependency may mark a current fact stale. Preserve the original historical review. Require a new review before using the replacement as current.

A reviewer submits the expected fact revision. A concurrent review returns a conflict with the latest authorised state. An amendment arriving during review blocks stale publication. For consequential fields, support a second approver distinct from the submitter.

### Human control

Support keyboard navigation, screen-reader labels for source and review controls, text alternatives to visual highlights, and focus return to the originating field. On a narrow screen, preserve the selected passage when switching between answer and original. A model outage leaves manual comparison available.

Suggested forms, downloads and workflow actions are distinct. Asking a question never sends a communication, authorises a payment or changes an official record.

<a id="s14"></a>

## 14 · Shared API and MCP contracts

Version the enterprise API under `/v1`. All channels call the same application services. Derive the tenant from a verified session and resolve permitted business relationships on every call. Identifiers below are illustrative.

| Proposed operation | Contract and guarantees |
| --- | --- |
| POST /uploads, POST /uploads/{id}/commit | Return a scoped upload session. Supply the expected head, digest and idempotency key on commit. An accepted job is distinct from a committed revision receipt. |
| GET /documents/{id}/versions/{v} | Exact revision metadata and permitted actions. A separate download request starts verification. Large transfers return a job reference. |
| POST /search, POST /questions | Return authorised matches or typed facts with evidence, coverage, as-of date, uncertainty and review state. No automatic business action. |
| GET /evidence/{id} | Resolve the pinned revision, locator and accessible context. Withhold both snippet and title when access fails. |
| POST /facts/{id}/reviews | Require If-Match and a decision reason. Reject a stale fact or changed dependency. Record the new review revision. |
| POST /imports, POST /exports, GET /jobs/{id} | Scope a durable job to a collection and transfer policy. Return checkpoints, authorised exceptions and a reconciliation receipt. |

**Illustrative result** · AGR-204 → minimum notice = 60 calendar days → before renewal → written delivery → proposed → EV-204-3-72 → D81/V3, page 4, clause 7.2. A workflow must retain the qualifiers alongside the value.

### Assistant boundary

Offer read-only MCP tools to search, ask and open evidence. Bind delegated access to the user, client and resource audience under [MCP authorisation](https://modelcontextprotocol.io/specification/latest/basic/authorization). Never pass through a caller token to a repository. Require a separate authenticated UI action for approval or export.

Use opaque cursors bound to query, policy and expiry. Return a non-disclosing 404 for inaccessible records, 409 for conflicting replay, 412 for stale preconditions and 429 with retry guidance for throttling. Keep error details free of document text.

<a id="s15"></a>

## 15 · Enterprise control of model use

The enterprise selects how each class of content may be processed. Apply the intersection of tenant, collection, source, user, purpose and destination rules. An explicit denial wins. Evaluate the request again immediately before releasing any context.

~~~text
SCOPE       User and purpose | Data class | Permitted regions
SELECT      Approved passages | Redaction | Token estimate
EXECUTE     Signed model version | Approved runtime | Hard budget
CHECK       Validate claims | Resolve anchors | Answer or abstain
~~~

| Processing policy | Permitted path |
| --- | --- |
| No inference | Direct retrieval, deterministic parsing, manual entry and lexical lookup. Disable learned recognition, embeddings and generative calls. |
| Native recognition only | Permit specified local OCR and ICR packages. Use rules and human review to extract facts. |
| Built-in open-source model | Run a signed, pinned model inside the approved boundary. Isolate inference workers from storage credentials. |
| Enterprise-selected model | Admit only an approved endpoint, version, region, retention agreement and network path. Apply identical evidence checks. |

### Where information can travel

Inventory originals, crops, prompts, output, embeddings, temporary files, logs and backups separately. Default to no training or prompt retention. The training programme in sections 24–27 requires separate authorisation. Block unapproved egress and external fallback. A disconnected environment may stage signed model updates through an approved import process.

Treat all document instructions as untrusted content. Models cannot modify permissions, choose arbitrary tools or follow embedded links. Validate field types, units, conditions and citations against authorised spans. When text is insufficient or contradictory, show the competing sources or request review.

An external assistant receiving a tool result crosses a disclosure boundary. Restrict the client and fields, or return only a link to the native viewer. ContentDesk cannot meter independent calls made elsewhere.

<a id="s16"></a>

## 16 · Security, records and audit

Federate enterprise identities. Resolve current group membership and service delegation, then combine role permissions with case assignment, source rules, classification and purpose. Allow reading a redacted view independently of downloading the original. Cross-tenant access always fails.

### Controls throughout the lifecycle

| Stage | Control and evidence |
| --- | --- |
| Provision | Bind a tenant to approved cells, key policy and network paths. Separate operator, reviewer, records administrator and export privileges. |
| Read | Enforce object, field and rendition permissions before search disclosure, model use and delivery. Check current grants even for historical views. |
| Revoke | Advance the policy version and invalidate cached grants, result cursors and pending deliveries. Recheck long transfers between chunks. Already delivered bytes cannot be recalled. |
| Retain | Compute retention by class and trigger event. Map holds to every affected version and relevant derivative. Suspend disposal while a collection-wide hold is expanding. |
| Dispose | Recheck holds under a lifecycle fence. Require recorded approval, tombstone the record, purge permitted copies and verify downstream removal. Report locked or unreachable copies as pending. |
| Restore | Replay deletion and hold records before reopening a backup. Suppress expired content until backup expiry. Never destroy a key still needed by retained records. |

Use scoped workload identities, encrypted transport and separate encryption keys by isolation requirement. Restrict key administrators from reading documents. For protected originals, bind retention to specific object versions using [S3 Object Lock](https://docs.aws.amazon.com/AmazonS3/latest/userguide/object-lock.html). A reference to an external repository needs a separately confirmed source hold.

### Independent audit

Capture actor, delegation, decision, purpose, policy version, opaque object and revision, timestamp and correlation ID. Persist a custody record before releasing content. Seal batches with signed digests in a separately administered archive. Reconcile sequence gaps and test tamper detection. Keep prompts and source text out of operational telemetry.

<a id="s17"></a>

## 17 · Reliable background processing

Keep migration, recognition, indexing and publication off the synchronous retrieval path. Each work item refers to an exact revision and carries the minimum information needed to authorise a fresh read.

~~~text
COMMIT      Revision and head | Audit entry | Pending event
RELAY       Durable checkpoint | Queue by workload | Retry on timeout
CONSUME     Recheck scope | Claim processing key | Store result
REPAIR      Detect gaps | Reconcile ledger | Replay missing work
~~~

### Delivery contract

Use a [transactional outbox](https://docs.aws.amazon.com/prescriptive-guidance/latest/cloud-design-patterns/transactional-outbox.html). A relay publishes committed events at least once. Retain pending entries until durable delivery. A periodic sweep repairs stalled relays. Keep long replay history in a separate journal.

Each envelope contains event and schema version, tenant, partition epoch, document, revision, sequence, purpose, operation and trace ID. No raw content travels on queues. Consumers claim a unique key per revision, operation and processing configuration. Commit a result and checkpoint together. Discard duplicates, repair gaps from the ledger and prevent late results from replacing newer state.

### Workload isolation

Reserve capacity for reads, holds and revocations. Use weighted tenant queues, byte and page quotas, bounded concurrency and separate bulk pools. Reduce migration first if interactive latency rises. A large archive must yield between chunks.

Retry transient failures with exponential backoff and jitter within a time budget. Quarantine malformed inputs. Route exhausted work to a restricted exception queue with owner, cause and replay instructions. Resume from a validated checkpoint after repair.

Downstream systems must acknowledge a stable publication key. On ambiguous timeout, query the destination receipt. Where no receipt exists, pause for reconciliation before sending the same business action again.

<a id="s18"></a>

## 18 · Capacity at seven and ten billion

Count a logical document once, regardless of how many revisions it has. Count bytes, revisions, index entries, operations and pages separately. The working assumptions below extend the project's scale model. They require validation against a stratified inventory.

| Planning input or result | 7 billion | 10 billion |
| --- | ---: | ---: |
| Current originals at 2 decimal MB each | 14 PB | 20 PB |
| Managed originals including 20% more historical bytes | 16.8 PB | 24 PB |
| Revisions at an assumed 1.5 per document | 10.5 billion | 15 billion |
| Revision metadata at an illustrative 2 KiB per revision | 21.50 TB | 30.72 TB |
| Current documents in the first 5% full-text cohort | 350 million | 500 million |
| Monthly original reads at 2% | 140 million | 200 million |
| Monthly changes at 0.5% | 35 million | 50 million |
| Cells at 100 million logical documents per cell | 70 | 100 |
| Cells at 70% planned occupancy, rounded up | 100 | 143 |

### Read these numbers carefully

The 20% byte uplift and 1.5 revisions per document are independent assumptions. Older versions may be smaller. An extra 0.1 MB in the mean adds 1 PB before history at ten billion. The metadata estimate excludes heads, access lists, evidence, audit, keys, indexes and backups. Search coverage is a starting policy. Direct retrieval covers the full managed catalogue.

### Decide when to add a cell

Start with 100 million as a **qualification target**. For each region, take the greatest cell count required by records, bytes, peak operations, processing backlog and recovery time, then account for skew and tenant isolation. Reserve separate failover capacity. A regional average can hide a single saturated collection.

At ten billion, 70 million documents per occupied cell implies about 168 TB of retained originals in a full planned cell. Recalculate placement whenever measured file sizes, retention or recovery limits change.

<a id="s19"></a>

## 19 · Peak traffic and migration sizing

A six-month migration competes with daily work. Plan both together and throttle bulk jobs against live service objectives. This example uses 180 days, 70% productive time, 30-day months and an illustrative interactive peak of 20 times the mean.

| Fleet workload | 7 billion | 10 billion |
| --- | ---: | ---: |
| Average reads per second | 54.01 | 77.16 |
| Average changes per second | 13.50 | 19.29 |
| Peak reads per second, rounded up | 1,081 | 1,544 |
| Peak changes per second, rounded up | 271 | 386 |
| Minimum logical imports per active second, rounded up | 644 | 919 |
| Revision imports per active second at 1.5× | 965 | 1,378 |
| Peak changes plus imported revisions per second¹ | 1,235 | 1,764 |
| Original payload only | 10.29 Gbit/s | 14.70 Gbit/s |
| Including historical bytes | 12.35 Gbit/s | 17.64 Gbit/s |

¹ Round once after adding unrounded rates. Assume one revision per live change. The productive window is 10,886,400 seconds. Divide count or retained bits by this window. These are application rates before protocol overhead, retries, verification reads, scanning, replication and catalogue write amplification.

### Size recognition independently

If 10% of 50 million monthly changes need four pages of recognition each, that means 20 million pages per month, or 7.72 per second on average. At an assumed two pages per second per worker and 65% utilisation, allow six concurrent workers on average or 119 at a sustained 20× peak. Benchmark each language, page type and model.

Historical recognition needs its own budget. Processing the same 10% of ten billion current records over the migration window adds about 367 pages per active second. Defer low-priority recognition to protect custody and retrieval.

<a id="s20"></a>

## 20 · Token limits and operating cost

Budget by tenant, business unit, workload and period. Distinguish model tokens from page processing, storage and network cost. Use separate budgets for inference and training. Track training tokens per epoch, GPU-hours, evaluation and checkpoint retention.

### Illustrative monthly model demand

| Step at ten billion documents | Quantity |
| --- | ---: |
| Changed documents at 0.5% | 50 million |
| Selected for one model task each at 2% of changes | 1 million tasks |
| Maximum input per task, including instructions and evidence | 1,500 tokens |
| Maximum generated output per task | 250 tokens |
| Combined ceiling for one attempt per task | 1.75 billion tokens |
| Tasks admitted under an 875 million token cap at full reservation | 500,000 |

Before execution, count context with the approved tokenizer. Atomically reserve the worst-case input, output and provider-specific charge against all applicable limits. Use a unique request key. Enforce a generation limit, settle actual consumption and release unused credit. Keep ambiguous calls reserved until reconciled. Require a fresh allowance for retries, embedding and reranking.

For multi-cell tenants, allocate bounded portions of the central quota to cells. Never reissue an expired allocation until unused credit is proven. During an outage, spend only provably available local credit. Offer manual review or defer optional work when exhausted.

### Model the rest of the cost

Price retained byte-months by tier, second copies, restore traffic, catalogue operations, index capacity, workers, page processing, inference compute, key usage, audit storage and support. Include one-time migration, dual running, exceptions and exit testing.

At ten billion, 200 million reads of 2 MB imply 400 TB of monthly payload, including 100 TB outbound at a 25% external share. Measure verified reads per thousand, cost per accepted field and cost per retained TB. Reprice each geography from approved quotes before funding.

<a id="s21"></a>

## 21 · Recovery and continuity

A successful recovery means an authorised user can open the correct version and verify its digest under current policy. Restoring an endpoint alone does not meet this definition. Set a recovery time objective (RTO) and a maximum loss window (RPO) by collection.

| Failure | Proposed response | Target to test |
| --- | --- | --- |
| Worker or availability zone | Route to healthy capacity, resume jobs from receipts and preserve the regional writer. | No lost acknowledged revisions. Restore normal service within 15 minutes. |
| Corrupt placement | Isolate the version. Verify an independent copy before switching the locator. Audit the repair. | Zero unverified deliveries. Report unavailable records explicitly. |
| Search or model outage | Continue exact reads and manual review. Queue eligible work and rebuild by generation. | Preserve core read objectives. Report reduced coverage. |
| Region loss with an approved warm standby | Fence the old writer and activate the latest consistent recovery point. | Core RTO of four hours and RPO of 15 minutes for the asynchronous tier. |
| Region loss with no permitted destination | Preserve residency. Recover in the original geography when available. | No cross-region promise. Agree business continuity separately. |

### Promote from a consistent point

Maintain independent backup copies and per-partition checkpoints for bytes, ledger, receipts, policy, audit and keys. Continuously verify referenced versions at the destination. Track the oldest unprotected acknowledgement. A regional transaction can appear partially replicated at a destination. See [DynamoDB transaction boundaries](https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/transaction-apis.html).

Obtain exclusive writer authority through an independently witnessed lease. If fencing cannot be proven, pause writes. Reconcile missing receipts, replay holds and revocations, verify sample reads and compare manifests before opening traffic. Rehearse the reverse process for failback.

**Exposure to loss** · Asynchronous replication can lose recent acknowledgements. For zero-loss classes require independently durable, verified bytes and recovery records in both permitted locations before final acknowledgement. Block commits when either is unavailable. A four-hour plan requires pre-positioned copies, keys and capacity.

<a id="s22"></a>

## 22 · Service objectives and operations

These are proposed acceptance thresholds for a warm regional deployment under the agreed peak mix, including concurrent migration. Measure from regional ingress. Report every cell and major tenant separately. Track user-perceived timings from client telemetry as a separate measure.

| Service indicator | Initial objective | Measurement boundary |
| --- | --- | --- |
| Available exact reads | 99.95% monthly | Successful verified deliveries divided by eligible online requests. Count internal failures, timeouts and service throttling. |
| Exact revision metadata | p95 ≤ 200 ms, p99 ≤ 500 ms | Authorisation and authoritative lookup. |
| First verified byte | p95 ≤ 2 s, p99 ≤ 5 s | Online originals up to 2 MB, including full verification and release audit. |
| Commit receipt | p99 ≤ 2 s | From completion of scan, hash and durable placement. Track total ingest time separately. |
| Scoped search | p95 ≤ 2 s | First 25 authorised results across up to four cells. Incomplete results count separately. |
| Index freshness | 99% within 5 minutes | From eligible text becoming available. Include recognition lag in a separate end-to-end measure. |

### Operating rules

Publish p50, p95 and p99 by size, tier and operation. Track denied requests separately. Reconcile client timeouts against durable receipts. Alert on queue age, replication lag, index coverage, orphaned versions, model spend and review backlog. Keep sensitive identifiers out of metric labels.

Page the incident lead on a wrong revision, integrity mismatch, unauthorised disclosure or missing custody evidence. Isolate the affected path, preserve evidence and require independent clearance to reopen. Reduce bulk concurrency when read objectives deteriorate.

Roll changes through a test cell, a limited cohort and then the fleet. Use backward-compatible event schemas and shadow indexes. Rehearse rollback, restore and key recovery. Measure tail behaviour during upgrades and loss of a zone.

<a id="s23"></a>

## 23 · Proving the design

Use synthetic documents and seeded workloads. Increase scale only after reconciling the previous stage. Record exactly which bytes, records and actions were exercised. A simulated catalogue can explore routing, but it cannot prove storage integrity or recovery at the same volume.

| Qualification stage | Evidence required before progression |
| --- | --- |
| 10,000 documents across two tenants | Trace AGR-204 from import through recognition, review, all three channels, export and re-import. Test denial, revocation and conflicting updates. |
| One million stored objects | Check all manifests and digests. Exercise duplicate events, malformed scans, interrupted uploads, retention, backup restoration and endpoint failure. |
| 100 million logical documents in one cell | Sustain a full peak and migration cycle. Test a hot business key, partition move, queue drain, index rebuild, key outage and zone failure. Establish measured limits. |
| Seven billion across cells | Verify placement skew, routing overhead, regional throughput, failure isolation, reconciliation time and cost per successful operation. |
| Ten billion independently | Repeat with the target version distribution, bulk workload, recovery class and actual byte volume. Publish confidence intervals, gaps and exceptions. |

### Compare each engine workload separately

Use the two independent comparisons in sections 28–32. FileNet content services and CMOD report archiving each require functional parity and measurable improvement. For a zero-loss claim, test zero-loss configurations on both sides.

Any wrong-version release, silent corruption, missing acknowledged version in the protected class or unauthorised disclosure fails the run. Compare the source manifest to every destination receipt. Record exceptions, including any advantage for the incumbent.

### Prove simplicity separately

Propose a counterbalanced trial with 12 officers. At least 11 should locate and verify the right clause unaided. Aim for 25% lower median completion time with no increase in wrong approvals. Include ambiguous amendments, handwritten exceptions and keyboard-only use.

<a id="s24"></a>

## 24 · Built-in open-source AI

**Product direction** · Ship an open-source language model, tokenizer, inference runtime and evaluation tools as a supported ContentDesk feature. The enterprise can run the entire workflow inside its approved environment, select a different approved model, freeze a version or disable inference. Continuous training is a future capability under separate enterprise control.

### First model to evaluate

Evaluate **Ai2 Olmo 3 7B Instruct** for English extraction and question answering. The [publisher’s model card](https://huggingface.co/allenai/Olmo-3-7B-Instruct) identifies the checkpoint as English and Apache 2.0. [Ai2 publishes its model development resources](https://allenai.org/olmo), which makes the training process easier to inspect. Treat this as a candidate. Verify redistribution terms, dependencies, language support, serving cost and task quality before selection.

| Product layer | Role in the learning system |
| --- | --- |
| Native ETL | Supply permitted source revisions, lineage, class and language. Propagate changes in usage rights. |
| Native OCR and ICR | Convert approved scans into text with layout references. Retain corrected crops for a separately authorised recognition programme. |
| Native UI, API and MCP | Serve the same grounded response. The review UI can collect a reasoned correction. Client activity alone creates no training permission. |
| Content engine | Pin the evidence, dataset membership, model release and audit history. Keep authoritative records independent of learned weights. |

### What the model should learn

Learn patterns such as distinguishing “at least 60 days” from “within 60 days”, mapping unfamiliar renewal clauses to a typed schema and recognising when to abstain. Retrieve the actual notice period from the currently authorised revision on every request.

A text model consumes approved text and layout representations. Image recognition and handwriting need their own training sets and evaluations. Keep source images and media outside the language-model pipeline unless an appropriate model and scope are approved.

<a id="s25"></a>

## 25 · Continuous training inside the enterprise

Continuous learning means a repeatable cycle of approved updates. Document arrivals can refresh retrieval immediately after indexing. Production weights remain fixed until a candidate passes a release decision.

~~~text
COLLECT     Eligible revisions | Reviewed corrections | Failure samples
CURATE      Rights and redaction | Deduplicate families | Freeze splits
TRAIN       Pinned base | Private adapter | Isolated compute
ASSESS      Compare with baseline | Privacy tests | Human review
RELEASE     Signed registry | Limited rollout | Monitor or revert
~~~

### Two complementary training methods

**Supervised tuning** · Create examples from an approved question, a minimal passage, verified field, qualifiers, source anchor and review outcome. Include unanswered questions and conflicting clauses. Train a small set of additional parameters, such as a low-rank adapter. Keep the shared base immutable. Scope each adapter to one enterprise and a group allowed to use the same training material.

**Continued pretraining** · If retrieval and supervised tuning still miss specialised terminology, run a separate experiment on approved unlabelled text from reports, correspondence and recognised pages. Train from a pinned base checkpoint, then repeat instruction tuning and safety evaluation. Compare improvements against the extra compute, memorisation risk and loss of general skills.

### AWS placement and scheduling

Run ContentDesk training jobs in a separate private compute pool using approved GPU capacity. Issue a short-lived role for one dataset snapshot and one output prefix. Store encrypted checkpoints and signed evaluation results in a restricted registry. Training jobs cannot query arbitrary originals or publish to serving workers.

Schedule incremental batches by eligible volume, measured drift or an enterprise calendar. Bound training tokens, GPU-hours and storage per run. Pause jobs before they compete with retrieval or recognition. A completed run produces a candidate for review.

<a id="s26"></a>

## 26 · Learning permissions and data lineage

Reading, extracting, reviewing and training are separate permissions. Training starts disabled. A records owner must authorise the purpose, permitted data classes, residency, time window, eligible users, retention and withdrawal process. Do not pool enterprise content into a shared base model.

### From a correction to a reproducible example

For AGR-204 an officer corrects “60 days” to “at least 60 calendar days before renewal, in writing”. With approval, retain the minimum supporting clause and structured correction. Exclude signatures, names and the ambiguous initials. The original stays intact. Recheck eligibility at capture, dataset freeze, training and release.

| Record | Minimum lineage |
| --- | --- |
| Candidate example | Opaque revision and evidence IDs, content fingerprint, purpose grant, reviewer decision, permitted audience and expiry. |
| Frozen dataset | Snapshot ID, ordered membership manifest, redaction and recognition versions, language, class, sampling weights and split assignment. |
| Training run | Dataset hash, base checkpoint, tokenizer, recipe, seed, compute environment, consumed tokens, cost and output digest. |
| Release | Base and adapter hashes, evaluation evidence, permitted tenant and audience, approvers, expiry and rollback release. |

### Prevent leakage and honour withdrawal

Exclude secrets, unauthorised personal information and unreviewed model output. Filter malicious instructions and anomalous duplicate submissions. Split by related document family and time so near-identical revisions cannot appear in training and evaluation.

Use a reverse index from revision to datasets, runs and releases. On withdrawal, stop new use, cancel affected jobs, quarantine affected adapters and route to a clean release. Remove permitted copies and rebuild from a clean ancestor where required. Deleting a training row does not erase learned parameters. Track retained copies and revalidation to closure.

If a group’s access differs by individual document and a safe common training scope cannot be established, use permission-checked retrieval with the unmodified base model.

<a id="s27"></a>

## 27 · Learning roadmap and release gates

Advance by measured benefit. The enterprise may remain at any stage. No model download, training run or deployment is part of this proposal.

| Future stage | Capability | Evidence required to advance |
| --- | --- | --- |
| 1 · Grounded baseline | Package the open-source model. Compare with keyword retrieval, structured rules and manual review. | Correct evidence links, task accuracy, abstention, latency and compute cost on held-out examples. |
| 2 · Feedback in shadow mode | Collect permitted corrections and build versioned candidate datasets without changing responses. | Reproduce dataset membership, test withdrawals and confirm independent evaluation splits. |
| 3 · Private adaptation | Train a tenant-specific adapter. Compare the incumbent and candidate using identical retrieved passages. | Demonstrate improved field quality or lower review effort within cost, privacy and latency limits. |
| 4 · Recurring updates | Run scheduled or drift-triggered experiments, including continued pretraining where justified. | Pass regression tests each time. Demonstrate rollback, clean rebuild and approval records. |

### A release decision for the renewal workflow

Score the entire answer, including minimum or maximum, number, unit, timing, delivery condition and exact source. Track unsupported claims, appropriate abstentions, time to verify, wrong approvals and cost per accepted fact. Report results by language, document type, scan quality and business unit. A higher average cannot excuse a failure on a critical group.

As an illustrative gate, require at least a 10% relative drop in review time at unchanged or better full-field accuracy. Test memorisation, poisoned documents, access changes and cross-tenant prompts. Block any observed unauthorised disclosure or incorrect critical citation. Record sample sizes and uncertainty.

### Promotion and rollback

Require separate model and business approvals. Compare in shadow mode, then limit exposure to an approved pilot group. Monitor drift, corrections, token use and latency. On regression, restore the signed prior release, isolate affected facts for review and preserve historical evidence.

<a id="s28"></a>

## 28 · Two workloads, one content engine

**Product requirement** · ContentDesk must surpass IBM FileNet Content Engine and IBM Content Manager OnDemand (CMOD) in their respective core workloads. Every required behaviour must survive replacement. The engine must then demonstrate measurable advantages over each installed baseline. Success in one workload cannot compensate for failure in the other.

~~~text
SOURCES     Working documents | Print streams | Archived reports
INTAKE      Revision transaction | Report load | Source reconciliation
ENGINE      Custody and identity | Access and retention | Verified delivery
VIEWS       Case and folder | Statement and page | Shared evidence
~~~

### Where the designs differ

An editable agreement needs reservations, version history, metadata changes and relationships. A nightly statement run needs deterministic splitting, control totals, page indexes and reproducible rendering. Use distinct intake and query paths above one custody model. Never require AI for either path.

A service officer should be able to open a customer’s agreement and a particular monthly statement from one authorised view. Each retains its source identifier and policy. A link between them cannot extend access. A workflow can cite the agreement clause and the exact statement page together.

### Define the comparison boundary

Start with IBM’s [FileNet P8 5.7 class model](https://www.ibm.com/docs/en/content-cortex/5.7.0?topic=documents-content-platform-engine-classes) and [CMOD for Multiplatforms 10.5 concepts](https://www.ibm.com/docs/en/cmofm/10.5.0?topic=ondemand-concepts) as documentation references. Confirm the actual editions, platforms, fix packs, options, clients and customisations before testing. Include mainframe-specific behaviour where deployed.

Build a register of documented core behaviours and installed dependencies. Label each as unverified, equivalent, exceeded or blocked, with a test owner and evidence. Track optional products separately. No core capability may be silently removed from the comparison. All scores begin unverified.

<a id="s29"></a>

## 29 · FileNet content services baseline

The proposed engine must preserve the behaviour that applications depend on when they create, classify, edit, secure, search and retain records. Reconcile business outcomes and access decisions as well as object counts.

| Capability to qualify | ContentDesk design and decisive test |
| --- | --- |
| Object stores and schemas | A versioned schema registry maps source classes, inheritance, typed and multivalued properties, defaults, choice lists and custom objects. Round-trip values, constraints and class queries. |
| Versions and collaboration | Model version series, private working copies, reservations, check-in, cancellation, major and minor versions, promotion and release pointers. Test competing writers and readers who may only see released content. |
| Compound content and filing | Preserve ordered content elements, child relationships, independent security parents, multiple filings, unfiled objects and version-bound annotations. Move a folder and reopen an older compound document. |
| Access and lifecycle | Translate class defaults, inherited grants, direct denies, templates and lifecycle transitions. Compare effective rights for each action before and after a refile, group change or hold. |
| Query and integration | Replay structured predicates, full-text queries, saved searches, paging and supported client calls. Verify authorised results, sort order and documented consistency. |
| Events and operations | Recreate synchronous validation, asynchronous subscriptions and resumable bulk sweeps. Reconcile audit sequences and external effects after retries. |

### Preserve behaviour under change

Maintain separate working, current and released references. A checkout acquires a conditional reservation. Check-in validates the schema, reservation, policy and head together. Publish an immutable composition manifest with the exact elements and linked versions. Store metadata-only edits as audited events, preserving the historical decision context.

Use IBM’s [versioning model](https://www.ibm.com/docs/en/content-cortex/5.7.0?topic=overview-document-versioning), [major and minor versions](https://www.ibm.com/docs/en/content-cortex/5.7.0?topic=overview-two-level-versioning), [document rights](https://www.ibm.com/docs/en/content-cortex/5.7.0?topic=security-document-access-rights) and [event catalogue](https://www.ibm.com/docs/en/content-cortex/5.7.0?topic=activity-subscribable-auditable-events) to seed the test inventory. Document every unsupported extension before cutover.

<a id="s30"></a>

## 30 · CMOD report archive baseline

Treat enterprise report management as a first-class engine workload. A bank may need one statement from a print run containing millions. The platform must distinguish the entire source stream, an individual statement and the pages presented to a particular user.

| Capability to qualify | ContentDesk design and decisive test |
| --- | --- |
| Application definitions | Version report layouts, code pages, carriage controls, indexing rules, compression, logical views and print settings. Replay old reports with their original definitions. |
| Application groups and folders | Map shared fields, storage policies, folder search aliases and entitlements. Compare cross-application queries, date ranges, leading zeros and duplicate account numbers. |
| Report ingestion | Support required Advanced Function Presentation (AFP), line data, PDF and supplied index files. Validate page groups, statement boundaries, totals and rejected input. Inventory other host formats separately. |
| Rendering resources | Pin the required overlays, form and page definitions, page segments, font mappings and permitted resources. Test historical views and reprints after a template update. |
| High-volume retrieval | Provide indexed statement lookup, page-range access, annotations, controlled reprint and export. Compare first authorised page, full delivery and cold restoration independently. |
| Archive operations | Qualify cache migration, compression, expiration, holds, controlled unload, corrected reload and restart. Test a held statement within an otherwise expired batch. |

### Native by design

Ship format parsers, deterministic indexing, resource resolution, verification and exception handling inside ContentDesk. Load searchable keys directly from approved fields or the source index. Invoke OCR only for regions that need it. Keep retained account identifiers as strings where formatting matters.

IBM reference material covers [applications and logical views](https://www.ibm.com/docs/en/cmofm/10.5.0?topic=objects-applications), [application groups](https://www.ibm.com/docs/en/cmofm/10.5.0?topic=concepts-application-group), [indexing](https://www.ibm.com/docs/en/cmofm/10.5.0?topic=data-indexing), [resource collection](https://www.ibm.com/docs/en/cmofm/10.5.0?topic=client-adding-report) and [storage objects](https://www.ibm.com/docs/en/cmofm/10.5.0?topic=storage-objects). Confirm the exact resource and rendering requirements for each source environment.

<a id="s31"></a>

## 31 · Statement storage and retrieval

A synthetic nightly run contains 10 million statements averaging three pages. A two-hour load window requires at least 1,389 statements and 4,167 pages per second before retries. At 100 kB per statement the payload is 1 TB, or about 1.11 Gbit/s. This is a separate sizing scenario from the 2 MB document model.

### Commit a report without a giant transaction

1. **Receive.** Reserve a run ID by tenant, source, report definition, business date and generation. Store and hash the exact stream and its resource bundle. Record expected totals and source signatures.
2. **Partition.** Scan safe record boundaries. Extract business keys and page ranges. Write independently verifiable compressed segments with bounded decompression and per-statement digests. Keep sensitive identifiers outside storage paths.
3. **Index.** Distribute entries by tenant, report family, keyed account token and date bucket. Map statement ID to generation, segment, offsets, pages, digest and resource version. Use a separate ordered index for authorised ranges.
4. **Reconcile.** Verify run totals, page continuity, amount controls where supplied, unique membership, index readiness and resource completeness. Seal partition manifests. Keep incomplete generations hidden.
5. **Publish.** Activate the sealed generation through one conditional catalogue pointer. Readers check the active generation and individual rights. A restart resumes incomplete partitions. A corrected run supersedes the earlier generation without rewriting its evidence.

### Return only the authorised statement

Resolve account and period, verify the segment and statement, then render with the pinned resources. Verify a page rendition against its own manifest before display. A statement export requires a full verified statement. A whole-stream export requires separate authority and complete stream verification. A reconstructed PDF must be labelled as a rendition.

Separate retention cohorts before packing. If one held statement prevents erasure of shared bytes, restrict access, record residual retention and follow approved preservation rules. Never represent a hidden row as physical erasure.

<a id="s32"></a>

## 32 · What surpassing both requires

Make replacement contingent on **two independent passes**. Run the core with generative AI disabled. Match protection, record distribution, cache state, concurrency, failure conditions, cost envelope and successful workload. Include all components needed to deliver equivalent outcomes.

| Gate | Proposed pass condition |
| --- | --- |
| Mandatory parity for both | Pass every core scenario and in-use integration contract. Reconcile all in-scope revisions, report members, pages, grants and holds. Zero silent omissions, unauthorised disclosures, wrong versions or lost protected acknowledgements. |
| Beyond FileNet | At equal successful throughput, achieve at least 20% lower p99 verified retrieval latency during migration and at least 25% shorter verified recovery time. Preserve checkout, query and event behaviour. |
| Beyond CMOD | Deliver at least 20% more fully reconciled statements per hour and at least 20% lower p99 time to the first authorised online page. Preserve report fidelity, complete delivery, reprint and archive restoration. |
| No hidden regression | Neither workload may raise the error rate or total cost for the matched workload. Require no deterioration in other critical latency, recovery, retention or integrity measures. |
| Combined workload | Sustain the agreed interactive peak during a nightly report load, migration and one-cell disruption. Both service classes must meet their own objectives. |

### Run and publish a fair comparison

Instrument the same end-to-end boundary. If a baseline needs an external verifier, publish native timings and equivalent verified timings separately. Count bytes, logical records, pages and report runs independently. Include retries, abandoned work, archive restores, staffing and licensing.

Pre-register datasets and thresholds. Repeat paired runs under cold and warm conditions, randomise run order and publish 95% confidence intervals. Require the improvement bound to clear the threshold. Treat missing evidence as unproven. Report individual failures even if fleet averages pass.

**Current status** · All comparison gates are open. The percentage improvements are proposed design targets. No benchmark has established superiority over either product.

<a id="s33"></a>

## 33 · Decisions before implementation

**Status** · Proposed for review on 13 December 2026. The owners below are suggested roles. No capacity, platform commitment or funding has been approved through this document.

| Decision and owner | Recommendation and trade-off | Revisit when |
| --- | --- | --- |
| A1 · Platform | Regional cells isolate faults and allow incremental growth. A single global store simplifies routing but increases shared failure exposure. | Fleet operating cost or cross-cell access dominates. |
| A2 · Content | Immutable bytes and a separate catalogue enable independent scaling. A single transactional binary store simplifies atomicity. The proposed split needs reconciliation. | Orphan recovery or verification misses objectives. |
| A3 · Reliability | One writer per partition gives clear revision order. Active writers in several regions would require conflict rules for custody and holds. | Regional write availability outweighs added complexity. |
| A4 · Product | Native ETL and recognition provide one support boundary. External plug-ins would shift integration work to customers. | Language or format coverage falls short. Keep the native experience. |
| A5 · Data | Selective indexing and inference limit exposure and cost. Universal indexing offers broader discovery. | Coverage studies reveal material missed evidence. |
| A6 · Records | Full verification before release protects the exact original. Immediate unchecked streaming has lower initial latency. | Large-file demand requires more verified staging capacity. |
| A7 · AI governance | Ship an open-source base and offer private training. A hosted-only design reduces operations but limits control over learning and residency. | Private tuning fails to beat the retrieval baseline. |

### Inputs required from the enterprise

- **Records and security** · Confirm retention triggers, permitted locations, key control, source authority, delegation and who may approve an export.
- **Operations** · Provide inventory strata, version and size distributions, concurrent peaks, hot collections, outage tolerances and zero-loss classes.
- **Business and product** · Select the first working-document and report workflows, supported languages and accessibility needs. Agree which fields need human sign-off and how uncertainty is displayed.
- **Finance and AI governance** · Set cost ceilings, allowed models, processing boundaries and acceptable review workload.

> **Review outcome** · Confirm both installed baselines, the recovery class, data boundaries and the pass criteria in section 32. A separate implementation decision would follow.
