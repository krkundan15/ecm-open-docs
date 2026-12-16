# Architecture and integrity contract

This document describes the existing prototype. See the [proposed enterprise architecture](ContentDesk-Architecture.md) for the four pillars, billion-document capacity model and qualification plan.

## Running system

The [Phase 10 worker](phase-10.md) accepts only named exercises from the authenticated local admin service. It reconstructs a fixed synthetic permission register in memory, revalidates the revision manifest between steps and clears staged digests on withdrawal. A shadow comparison uses the built-in intent classifier and a constrained routing rule. No training, production model writes or external inference are available in this exercise.

The [Phase 9 inventory worker](phase-9.md) writes bounded encrypted samples, signs the expected inventory and reconstructs the stored manifest after reopening each database. The admin API runs fixed small exercises only. Extended local drills use the verifier. The notice demonstration separates issuer and filing signatures from the OCR engine.

The [Phase 8 comparison worker](phase-8.md) exercises agreement releases, access checks, statement controls, authenticated backup and scoped cell routing. A generation check and a transactional write freeze protect cutover. Reversal freezes the destination before applying its changes to the inactive source. Local self-comparisons can never authorise rollout.

The [Phase 7 capacity worker](phase-7.md) runs in isolation. It uses a local SQLite coordinator, four pairs of encrypted revision stores, scoped search and generation-checked routing. It rehearses a move, a reversal and read-only recovery on a second copy. The single-host routing authority and temporary stores are confined to synthetic tests.

The [local scan reader](native-recognition/README.md) runs on demand in a separate CPU process. The API reads and verifies one authorised revision through the repository. A worker renders the selected page, locates regions and returns proposed text. Permissions are checked again before a layer or review is appended in the operations database. These events do not change the catalogue, document bytes or renewal facts. Only the local adapter exposes the review service.

The [Phase 5 local renewal workflow](phase-5.md) binds the current customer and operator to a shared SQLite service. The native interface, enterprise API rehearsal and restricted MCP endpoint resolve the same versioned record. A local intent classifier selects the question type. Only a supported source clause supplies the fact. Confirmation and publication use separate actions, with the outbox and audit entry committed atomically.

The [Phase 6 operations guide](phase-6.md) covers tenant-scoped monthly measurements and an isolated recovery worker. The worker owns temporary SQLite copies, ephemeral encryption keys and a separate control journal. Its failure simulations and the million-revision storage benchmark leave the application repository untouched. Independent sites and managed cloud services remain future validation work.

The [Phase 4 evidence and administration guide](phase-4.md) describes the two synthetic renewal form revisions, the app's separate SQLite operations database, scoped recognition layers and manual notes. The server measures eligible API requests. Integration status, performance windows and exception decisions require a local administrator session. The existing customer demo remains a single-operator workspace.

The [Phase 3 rehearsal](phase-3.md) reads a frozen Phase 2 SQLite database and a simulated share feed. A dedicated local migration service checkpoints versions, compares privileges and signs a portable package. An independent importer checks the manifests and original bytes in an empty read-only destination. Chrome controls the synthetic workflow through a restricted Playwright binding. The normal ContentDesk service and AWS routes are unchanged.

[Run the local checks](phase-1.md) · [Inspect verification results](verification.html) · [Review acceptance criteria](acceptance.md)

The [Phase 2 service experiment](phase-2.md) is opt-in for disposable SQLite stores. It shares repository identity, current policy, audit, transaction fencing and protected snapshots. Checkout tokens belong to a single operator. Released compositions pin annex revision IDs, receipts and hashes. Sealed report generations keep their normalised input, layout and member index together. Standard local and AWS startup do not enable these tables or expose new browser routes.

```mermaid
flowchart LR
  U[Case officer] --> W[Browser on loopback]
  W --> A[Node API]
  A --> R[Customer-scoped repository]
  R -->|local mode| L[(SQLite)]
  R -->|AWS mode| S[(Private S3 versions)]
  R -->|AWS mode| D[(DynamoDB catalogue)]
  C[AWS CLI profile] --> A
```

The server loads one adapter at startup. SQLite stores metadata and bytes in one row outside the synced project by default. AWS mode resolves stack outputs via CLI and uses the same named profile in the SDK. The browser receives neither credentials nor S3 object locations. No remote compute endpoint is deployed.

## API

| Method and path | Behaviour |
| --- | --- |
| GET `/api/session` | Synthetic directory, categories, size limit, mode and `chunkBytes`. A null chunk size means single-request uploads only. |
| GET `/api/{customer}/documents` | All authorised revisions for one customer, without internal storage fields |
| GET `/api/{customer}/documents/{uuid}?limit=25&before=30` | Newest first, excluding the specified version. Omit `before` to start. Limits range from 1 to 100. The response includes `records` and a `before` value for the next page, or null at the end. |
| PUT `/api/{customer}/documents/{uuid}` | File bytes and URL-encoded JSON in `X-Document`. Supply filename, title, category and numeric base, starting at 0 |
| GET `/api/{customer}/documents/{uuid}/{version}` | Attachment with SHA-256 header after verification |
| GET the version path plus `/thumbnail` | Known sample illustration derived from the same stationery after verifying stored bytes |
| GET `/api/evidence/scans/{customer}/{uuid}?version=N&page=P` | Verify the revision and return the grayscale page, its checksum and latest scan layer. Supply `layer=L` for a specific historical result. |
| POST the scan path plus `/run` | Keep the version and page query. Send the page key as `expected`, a `mode` of `print`, `digits` or `cursive` and optionally `region` as [left, top, width, height] in rendition pixels. |
| POST the scan path plus `/note` | Send `expected`, `layer`, zero-based `field`, `value` and `reason`. For an independent manual region use a null field and provide `region`. Only the latest layer accepts notes. |

The default browser demo uses one synthetic operator on loopback. The service supplies the tenant, actor, customer grants, policy and inspection function. For authenticated local contract tests, create an [operator registry](../apps/api/operators.js), configure the operator, issue a short-lived session and pass the registry’s `authenticate` function to the server. Sessions live only in memory. Permissions are versioned per tenant and actor. Changes invalidate in-flight requests. No browser route provisions accounts or grants. Enterprise identity, live entitlements and resource-level permissions remain outstanding.

### Resumable intake in SQLite

Use `/api/{customer}/documents/{uuid}/uploads/{operationUUID}` as the operation path. The browser uses this protocol for local files larger than 1 MiB. Smaller files and AWS mode retain the single PUT path. A direct request for resumable intake against an unsupported adapter returns 501.

| Request | Contract |
| --- | --- |
| POST the operation path | Send URL-encoded JSON in `X-Document` with the usual upload metadata, integer `size` in bytes and lowercase hex `sha256`. The operation belongs to the tenant, customer and actor. Identical retries return the current offset. A different effective intent returns 409. |
| GET the operation path | Returns `offset`, `size` and the completed `version` or null. |
| PUT the operation path with `?offset=N` | Append raw bytes at a zero-based offset, up to 1 MiB. Exact duplicate bytes are accepted before completion. Gaps and conflicting retries fail. |
| POST the operation path plus `/commit` | Verify the complete length and digest, apply inspection and publish through the same revision contract. A completed operation is bound to the saved version and receipt. |

The 10 MiB file limit also applies to resumable intake. SQLite buffers the partial file and rewrites it on append. The [recovery guide](phase-1.md#recovery) describes holds, reviewed cleanup and failure cases.

## Commit and retrieval

1. Validate the customer grant, document identifier, metadata, size and expected base revision. The server computes SHA-256. Revisions inherit the original title and category.
2. Use `pk = tenant#customer` and `sk = documentUUID#zeroPaddedVersion`. A repeat at the same key with matching content and classification returns the saved record. A different winner yields HTTP 409. Identical content submitted against the latest version reuses that version.
3. Require an affirmative inspection result. The default fixture rejects a synthetic marker and checks PDF headers and end markers. It does not scan for malware. Stage bytes privately under a service-generated receipt ID in SQLite. For AWS, reserve an opaque location before uploading, require a pinned S3 version and checksum, then read it back for full verification.
4. Commit the revision with its receipt ID, the custody event and a pending work item together. Clear the intake entry in the same transaction. SQLite uses an immediate transaction and DynamoDB uses a conditional transaction. Existing revisions keep their original metadata. A lost response can be resolved by retrying the same request.
5. Resolve an authorised exact revision. Verify the returned partition, document, version, length and SHA-256. Recheck permission, persist the release decision and check permission once more before returning bytes. The browser recomputes the digest before initiating the download. A release decision does not prove the client finished receiving the bytes.

**Failure window.** S3 and DynamoDB commits are separate. A failed catalogue write or losing upload can leave an unreferenced S3 object. Preserve the intake record on ambiguous errors. The [Phase 1 evidence](phase-1.md) distinguishes local recovery from simulated cloud behaviour. Hold-aware cloud cleanup, independent audit protection and live validation remain open.

## Target pilot changes

- Put an authenticated API behind an approved ingress. Validate identity and tenant membership, then recheck live case rights at every write, preview and retrieval. Use a scoped execution role. Record decisions with actor, action, target version, timestamp and correlation ID in a separate audit store.
- Send large uploads directly to a private quarantine prefix via short-lived constrained upload grants. Verify object version, length and checksum, scan and classify before publishing. Keep original keys opaque and prohibit overwrite of committed metadata. Design retention and legal holds with records management.
- Connect the browser to bounded history and a paged current-document projection. The existing UI still loads the full customer list. The service buffers up to 10 MiB per request. Split hot customers into bounded shards when measured traffic warrants it. Route tenants to independent deployment units through a versioned directory.
- Keep the catalogue authoritative. Publish committed changes to an idempotent search pipeline. Rebuild disposable indexes from the catalogue and verify permissions again before serving results.
- Rehearse catalogue recovery into an isolated table, reconcile S3 version pointers and validate samples before switching readers. A retained bucket and point-in-time recovery alone do not establish a tested recovery objective.
