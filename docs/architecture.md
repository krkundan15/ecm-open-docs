# Architecture and integrity contract

This document describes the existing prototype. See the [proposed enterprise architecture](ContentDesk-Architecture.md) for the four pillars, billion-document capacity model and qualification plan.

## Running system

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
| GET `/api/session` | Synthetic directory, categories, size limit and mode |
| GET `/api/{customer}/documents` | All authorised revisions for one customer, without internal storage fields |
| PUT `/api/{customer}/documents/{uuid}` | File bytes and URL-encoded JSON in `X-Document`. Supply filename, title, category and numeric base, starting at 0 |
| GET `/api/{customer}/documents/{uuid}/{version}` | Attachment with SHA-256 header after verification |
| GET the version path plus `/thumbnail` | Known sample illustration derived from the same stationery after verifying stored bytes |

The prototype fixes the tenant and allowed customers on the server. Different-tenant tests exercise repository scoping. Real identity, dynamic authorisation, row-level IAM separation and a trusted customer directory are outstanding.

## Commit and retrieval

1. Validate the customer grant, document identifier, metadata, size and expected base revision. The server computes SHA-256. Revisions inherit the original title and category.
2. Use `pk = tenant#customer` and `sk = documentUUID#zeroPaddedVersion`. A repeat at the same key with matching content and classification returns the saved record. A different winner yields HTTP 409. Identical content submitted against the latest version reuses that version.
3. SQLite inserts one immutable row at the composite key. In AWS mode, write to a random S3 key with an explicit [SHA-256 checksum](https://docs.aws.amazon.com/AmazonS3/latest/API/API_PutObject.html). Require the returned checksum and version ID. Conditionally [insert the catalogue row](https://docs.aws.amazon.com/amazondynamodb/latest/APIReference/API_PutItem.html) only if the key is vacant. Acknowledge after commit.
4. Resolve an authorised revision with a consistent read. Fetch its pinned S3 version or local blob. Compare size and SHA-256. Block mismatches. The browser recomputes the digest before initiating the download.

**Failure window.** S3 and DynamoDB commits are separate. A failed catalogue write or losing writer can leave an unreferenced object. Preserve it on ambiguous errors. Before larger pilots, add a pending-upload ledger, age-based reconciliation against confirmed references, and a reviewed cleanup process that respects holds. Hash verification alone cannot prove integrity against an administrator able to replace both bytes and metadata.

## Target pilot changes

- Put an authenticated API behind an approved ingress. Validate identity and tenant membership, then recheck live case rights at every write, preview and retrieval. Use a scoped execution role. Record decisions with actor, action, target version, timestamp and correlation ID in a separate audit store.
- Send large uploads directly to a private quarantine prefix via short-lived constrained upload grants. Verify object version, length and checksum, scan and classify before publishing. Keep original keys opaque and prohibit overwrite of committed metadata. Design retention and legal holds with records management.
- Add paged current-document projections and on-demand history. The prototype reads every revision for one customer and buffers up to 10 MiB per request. Split hot customers into bounded shards when measured traffic warrants it. Route tenants to independent deployment units through a versioned directory.
- Keep the catalogue authoritative. Publish committed changes to an idempotent search pipeline. Rebuild disposable indexes from the catalogue and verify permissions again before serving results.
- Rehearse catalogue recovery into an isolated table, reconcile S3 version pointers and validate samples before switching readers. A retained bucket and point-in-time recovery alone do not establish a tested recovery objective.
