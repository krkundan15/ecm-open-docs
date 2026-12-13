# ContentDesk | Enterprise product vision

**Unstructured information management at any scale**  
[Explore the HTML vision](vision.html) · [Watch the narrated concept demo](ContentDesk-Vision.mp4)

> Give people the business information they need at the moment they need it, with one click back to the exact evidence in the original file. Let the enterprise keep control of the record, wherever it lives and however large the collection becomes.

## The experience

A procurement officer opens a renewal and asks, **“How much notice do we need?”** ContentDesk answers **“At least 60 calendar days before renewal, in writing.”** The answer links to agreement AGR-204, version 3, page 4, clause 7.2.

One click opens the signed page at that clause. The officer can see the adjacent delivery requirements, check a handwritten note, and confirm the answer. The renewal form receives both the verified value and its source reference. A future amendment can change the current answer without rewriting the evidence behind the earlier decision.

This is the experience we want across contracts, customer files, correspondence, engineering drawings, claims and media. Users should never need to know a folder path, repository name, query syntax or model name to complete a routine task.

## Four business outcomes, one product

![ContentDesk connects the four business pillars to their enabling technologies](ContentDesk-Pillars.svg)

The [enterprise architecture](ContentDesk-Architecture.md) links each business outcome to a technology pillar and a measure of success. The content engine supports all four.

ContentDesk includes the tools to move, read, review and preserve unstructured content. **ETL, OCR and ICR ship and operate inside the product.** A customer can complete the workflow without buying, installing or running separate integration or recognition products, plug-ins or external services.

### 1. Freedom to move content through native data integration

Extract, transform and load content from file shares, archives, business applications and legacy repositories such as FileNet. Let an administrator connect a source in place, import selected records or move a collection out of ContentDesk.

- **Extract** original files, versions, folder relationships, metadata, ownership, access rules, retention and holds. Report unsupported items before moving anything.
- **Transform** field names, classifications, business identifiers and permissions through mappings that users can preview and reuse. Preserve original bytes and source identifiers. Keep converted formats as separate renditions.
- **Load** in resumable batches, replay changes made during migration and reconcile every revision. Show progress and exceptions. Keep the original authoritative until the destination is verified.

The proof is a **round trip**. Export the original files, history, verified facts, evidence locations and documented machine-readable mappings. A receiving team must be able to validate the package and reopen a historical citation without relying on a ContentDesk licence. Block cutover where permissions or holds cannot be preserved.

### 2. Reliable business information through document intelligence

Optical character recognition (OCR) reads printed text. Intelligent character recognition (ICR) interprets handwriting. Both run inside the enterprise-approved environment as native product functions.

Preserve page order, tables, columns, attachments and handwritten annotations. Keep extracted text and field values as a separate layer linked to the original page and coordinates. Let the reviewer switch between the image and the recognised text, zoom into a word and correct a doubtful reading. Preserve the correction, author and reason without modifying the original.

In the renewal example, OCR identifies the printed notice period. ICR flags uncertain initials on a handwritten note. The officer can inspect the mark without treating an uncertain reading as a fact.

### 3. Faster, verifiable decisions through evidence and workflow services

Start with one question inside the user's existing business context. Return a short answer, its conditions and the exact source. The user can confirm, correct or flag the answer without leaving the workflow. Show conflicts and missing evidence explicitly. If a location cannot be resolved reliably, say so and open the original version for review.

| Entry point | Experience |
| --- | --- |
| Native ContentDesk interface | Ask in ordinary language. Read the answer beside a highlighted original and expand to the whole document. |
| Enterprise API | A case, claims or procurement application requests a field and receives the typed value, units, conditions, review state and evidence link. |
| Model Context Protocol (MCP) | An approved assistant requests the same permitted information for the signed-in user. Where model disclosure is prohibited, provide a permitted human handoff or decline. |

Every channel uses the same access rules. A reference identifies the original source, record, immutable revision, integrity digest where available and exact location. It can open a page rectangle, spreadsheet cell, message attachment, drawing region or media time range. Recheck access on every open. Preserve citations across moves by mapping stable evidence IDs to the new location.

### 4. Continuity at scale through the content engine

**The first obligation is to store the right bytes and retrieve the right version for the right person, every time.** The engine must remain useful when AI, indexing or migration is unavailable. This is the foundation on which the other three pillars depend.

| Commitment | What the enterprise should be able to prove |
| --- | --- |
| Faithful preservation | Every acknowledged revision retains its bytes, checksum, origin, identity and history. A retry cannot silently overwrite a version. |
| Predictable retrieval | Direct retrieval by stable identifier works during an index rebuild. The returned revision is checked against its stored digest. |
| Governance throughout the lifecycle | Authorisation, audit, retention, holds and approved disposition cover originals and derivatives. Revoked users cannot open old links or cached answers. |
| Growth without a fixed product ceiling | Add storage, catalogue and retrieval capacity independently. Distribute collections across regional deployments while keeping business IDs and references stable. |
| Resilience | Isolate faults, protect live reads from bulk work, resume interrupted writes, restore catalogues and reconcile every pointer against the original bytes. |

The design ambition is to accommodate any enterprise content volume without forcing a platform replacement. **Seven and ten billion logical files are the first large-scale qualification targets.** At an illustrative 2 MB average plus 20% retained revision bytes, that is 16.8–24 PB. Count logical files, versions, stored bytes and derivatives separately. These figures are planning scenarios, not proven capacity.

## Enterprise control of AI and data

The [learning roadmap](ContentDesk-Architecture.md#s24) starts with a built-in open-source model that answers from authorised evidence. Future releases would let enterprises train private versions on approved unstructured documents and reviewer corrections. Training requires a separate grant. Every candidate must pass evaluation and approval before release, with a tested rollback path.

Treat model use as a policy across all four pillars. The enterprise decides what a model may see, where it runs, how long it may retain data and how much it can consume. Employees need only see the answer, its evidence and any review required.

| Choice | Purpose |
| --- | --- |
| Generative AI off | Keep filing, retrieval, standard search, ETL and permitted native recognition available. A stricter no-inference policy also skips model-based recognition and routes the item for manual review. |
| Built-in open-source model | Run a supplied, versioned model inside the customer's approved environment. |
| Enterprise model | Use the organisation's own approved on-premises or private-cloud endpoint. |
| Approved managed service | Allow selected tasks and eligible content only when the enterprise explicitly authorises the processor, region and retention terms. |

**Data boundary.** Reading a file and sending it to a model are separate permissions. Limit each request to the necessary authorised passages. Apply policy to prompts, scans, OCR and ICR text, embeddings, logs, caches, answers and backups. Prohibit training and secondary use by default. A failed service cannot silently reroute content to another provider or region.

**Token and cost controls.** Set limits per task, team and enterprise. Reserve input and maximum output before dispatch, account for retries, then reconcile actual usage. Pause optional processing when a budget is exhausted. Measure recognition pages, compute, storage and human review separately. Judge value by total cost per correctly completed task.

For example, if 0.5% of 10 billion files change monthly, 50 million versions enter consideration. If 2% qualify for one comparison each, one million tasks at 1,500 input and 250 output tokens require up to 1.75 billion tokens. A cap of 875 million admits 500,000 such tasks. Filing and exact retrieval require no generative tokens. The [HTML edition](vision.html) includes an adjustable planning example.

## What the core must prove

ContentDesk must surpass both IBM FileNet Content Engine for working documents and IBM Content Manager OnDemand (CMOD) for report archives. Match every required capability and demonstrate improvement under comparable loads, protection and cost. The [two independent acceptance tests](ContentDesk-Architecture.md#s32) are proposed targets. Neither has been run.

| Test | Evidence required |
| --- | --- |
| Integrity under interruption | Zero lost acknowledged revisions, undetected byte mismatches or duplicate commits during concurrent writes and retries. |
| Recovery | Restore verified service faster than the baseline without sacrificing acknowledged records, permissions or holds. Measure the complete recovery, including reconciliation. |
| Retrieval during migration | Lower 99th-percentile time to first byte at equal successful throughput and no higher error rate. Include hot customers, large files and index rebuilds. |
| Report archiving | Increase reconciled statements per hour and reduce time to the first authorised page. Preserve the original stream, page boundaries, resources, historical rendering, holds and reprints. |
| Portability and trust | Historical citations reopen at the correct location after export and re-import. No unauthorised disclosures or prohibited disposals in the test set. |
| Ease of use | Measure time to a correctly verified fact, unaided completion, wrong-version errors, recognition corrections and cost per confirmed case. |

## What to prove first

1. **Trust the engine.** Reconcile 10,000 synthetic records across two tenants under failures and access changes. Prove retrieval with model services disabled.
2. **Complete one business workflow.** Bring in a signed agreement through native ETL, recognise text and handwriting, ask a question, inspect the clause, confirm the value and carry the reference through UI, API and MCP.
3. **Prove freedom to leave.** Export the collection, validate it independently and reopen the same cited passage in the destination.
4. **Qualify growth.** Exercise one million objects, then a 100 million-document deployment unit. Test seven billion and ten billion independently during live reads, migration and recovery.

**Success means a person can obtain a correct business fact, verify it against the original and use it in the next step of work.** The enterprise retains custody of its information, can move it freely under its own policies and can prove the engine's reliability at its required scale.

*This is a product vision. The narrated example uses synthetic records. The capabilities and benchmark outcomes described here are proposed requirements.*
