# Product vision and experience

## The job

A banking case officer needs to answer one question quickly. Which authority was on file for this customer when the case was handled? ContentDesk organises records around the customer and version history so the officer can find an earlier document and verify the download.

The [original discussion](https://chatgpt.com/share/6b1db986-bed8-83ec-99ee-276acabfb025?no_universal_links=1) set two ambitions. Compare the core engine with an equivalently configured FileNet installation and make filing and retrieval easier for business users than Box. Both comparisons need measurements. This is a fresh implementation of that brief. No original ZIP or proprietary UI assets were imported.

## Experience design

| Moment | Interface | Acceptance check |
| --- | --- | --- |
| Locate | Name or ID search in the customer rail | Enter CUST1001 and confirm Olivia Bennett in the page header |
| File | One upload action with customer, title and category | A non-empty file up to 10 MiB becomes v1. Changing customers isolates the list |
| Find | A single list of current documents and category filter | Search by title or current filename. Historic names are searchable in Recent activity |
| Revise | Add revision from the details panel | A new file keeps the same document identity and prior versions. A stale base cannot replace a winner |
| Retrieve | Explicit version buttons, current marker and versioned download action | v1 and v2 return the original bytes. Failed integrity checks stop release |
| Recover | Retry, conflict and empty states | A retry with the same ID, base and bytes has one effect. Refresh after a conflict |

Dark navigation anchors customer selection. The light workspace keeps the identity, document list and current action visible together. The details panel moves below the list on smaller screens. Only fixture PDFs have a rendered preview. New files show type, name, size and digest to avoid executing uploaded content. Current and prior versions have text labels alongside colour cues.

## Delivery gates

1. **Working slice, delivered.** Three fictional customers, synthetic fixtures, local persistence, private cloud storage, both-version retrieval, retry and conflict handling. The activity list represents writes only. It is not a security audit.
2. **Controlled pilot.** Integrate an identity provider, current case entitlements, isolated runtime credentials, malware quarantine and durable audit. Run 10,000 synthetic documents with two tenants, revoked access, retries and interrupted uploads. Reconcile every acknowledged version and deny every unauthorised read. The small live smoke test does not establish this gate.
3. **Coexistence.** Keep one cohort authoritative in FileNet. Persist source object store, version series and immutable version identifiers. Compare hashes, version order, permissions and holds before cutover. Replay source deltas from a checkpoint, prove routing rollback and retain the source during reconciliation.
4. **Usability benchmark.** Recruit 12 case officers. Alternate Box-first and ContentDesk-first groups. Use equivalent fictional cases. Time filing a power of attorney, locating it by ID and downloading the requested prior version. Require at least 11 of 12 unaided completions, at least 25% lower median elapsed time, and zero wrong-customer disclosures. Log wrong versions separately and review every failed task.
5. **Scale qualification.** Follow the [workload plan](scale.md) while simulating concurrent migration, live reads, permission changes, index rebuild and recovery. Agree latency, availability, RPO and RTO with operations before running tests. Measure both baselines under identical workloads.

## Decisions still needed

Identify authoritative customer and access systems, document classes and retention rules, required recovery objectives, regions permitted for backups and whether historical search needs full text. These choices materially change both the architecture and the cost model.
