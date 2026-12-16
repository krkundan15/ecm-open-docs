window.verification = {
  "date": "2026-12-16T01:44:54.826Z",
  "node": "v24.24.0",
  "fingerprint": "e53c6e4c224c859b3f7f603f762c5dfd8317dea4f3f123ca9743025054d00a2a",
  "local": "PASS",
  "actions": {
    "P1.A": [
      "Product and records owners nominate one agreement family and one issued statement layout. Start with AGR-204 and S-018 as synthetic examples. Inventory source IDs, versions, annexes, page resources, formats and control totals.",
      "Identify the authoritative identity provider and case directory. For each role, record the expected result for read, list, edit, release, reprint, export, hold and disposal, including cross-tenant denial.",
      "Record permitted storage and backup locations, retention triggers, legal hold priority and who can release a hold. Agree the maximum outage and acceptable data loss for each class. Require zero loss of protected acknowledgements.",
      "Obtain dated approval from both workload owners and records management. Keep the signed inventory and matrix with their revision numbers. Unset limits or missing signatures leave this item open."
    ],
    "P1.B": [
      "Security and engineering connect a test identity provider and current case entitlements. Replace the synthetic operator and in-memory test sessions in the qualification environment.",
      "Integrate the approved content scanner and quarantine review process. Exercise a safe rejection fixture, a scanner outage and an attempted bypass. No rejected or unscanned original may become public.",
      "Run the approved access matrix, including revocation during a large transfer, stale session reuse and cross-tenant lookups. Require every expected decision to match and zero releases after revocation.",
      "Send custody and access events to an independently protected audit destination. Match every commit and release to a receipt and actor. Security and records reviewers sign the decision log, exception register and audit comparison."
    ],
    "P1.C": [
      "Operations creates a separately managed, encrypted backup with a recoverable key and independent manifest. Include acknowledged receipts, permissions, revocations, legal holds and disposal history. Record the last protected receipt and UTC time.",
      "Make the primary unavailable in the approved test environment. Start the recovery clock. Restore into isolation using the recovery identity, without access to the primary process or its in-memory key.",
      "Replay holds, revocations and disposal records before admitting reads. Reconcile all receipt IDs, versions, sizes and hashes against the independent manifest. Deny revoked readers and investigate every unreferenced copy.",
      "Record elapsed time to verified service restoration and the gap to the last recovered acknowledgement. Meet every limit agreed in A with zero protected losses. Assign every retained exception an owner and obtain independent operations sign-off."
    ],
    "P1.D": [
      "Engineering lists missing AWS adapter capabilities and implements the required equivalents for interrupted intake, durable delivery, retention, writer fencing and protected restore. Prepare a cloud qualification runner. The current smoke test covers only two revisions.",
      "Obtain separate approval for the account, Sydney region, scoped roles, synthetic dataset, cost limit, test window and teardown. Verify the identity and check for existing storage before provisioning. Keep all account details outside Git.",
      "In the approved window, provision an isolated stack. Run the applicable P1.1 through P1.7 checks, including conflicting writes, a lost reply, a failed catalogue commit and pinned object-version verification. Use 10,000 documents and two tenants.",
      "Independently reconcile 15,000 protected revisions, 5,000 denied cross-tenant reads, 100 retries and 100 conflicts. Require zero wrong versions, duplicate receipts, missing receipts, corrupt bytes and disclosures. Resolve or explicitly retain all interrupted copies.",
      "Tear down the test stack on success or failure. Verify the physical bucket, versions, multipart uploads, catalogue and separately billed backups are gone. Attach sanitised logs, measured costs and cleanup evidence to the independent review."
    ]
  },
  "gate": "OPEN",
  "phases": [
    {
      "id": "P1",
      "title": "Content engine",
      "owner": "Owner — Content engineering lead. Use only disposable synthetic data. Keep the engine isolated until all local and independent checks pass.",
      "rows": [
        {
          "code": "P1.1",
          "label": "Exact versions",
          "exercise": "Save two versions, restart, request the first, race writers and corrupt equal-length bytes.",
          "rule": "Original bytes and SHA-256 match. One writer wins. Wrong customer and tenant reads fail. Corruption blocks release.",
          "evidence": "Inspect the revision key and digest if any returned byte differs."
        },
        {
          "code": "P1.2",
          "label": "Atomic commits",
          "exercise": "Lose a response, break the outbox write, change grants during a 10 MiB read and inspect history.",
          "rule": "Replay returns one receipt. Rollback exposes no revision or work. A private staged copy remains reviewable. Revoked reads release no bytes. History is bounded and ordered.",
          "evidence": "Match the receipt to the audit and work rows. Investigate any visible partial commit."
        },
        {
          "code": "P1.3",
          "label": "Resumable intake",
          "exercise": "Restart a partial upload, retry a chunk, race completion, substitute a receipt and revoke a session.",
          "rule": "Only matching bytes resume. Gaps and changed intent fail. One receipt survives concurrent completion. Revocation and rejected content prevent publication.",
          "evidence": "Inspect the operation scope, offset and final digest. Preserve mismatched intake."
        },
        {
          "code": "P1.4",
          "label": "Recovery controls",
          "exercise": "Change a hold, restart a consumer, replace a writer and tamper with encrypted backups.",
          "rule": "No held or ambiguous copy is discarded. A failed batch replays with stable event IDs. A stale writer cannot commit. Invalid restores produce no destination.",
          "evidence": "Check hold state, generation, acknowledgement cursor and authentication tag."
        },
        {
          "code": "P1.5",
          "label": "Offline AWS contract",
          "exercise": "Simulate version changes, interrupted publication, teardown and a failed build.",
          "rule": "Pin and verify the stored version. A losing upload retains a private marker. Reject unsupported chunks. Release only the test stack created by that run, even on test failure.",
          "evidence": "Inspect simulated transactions, ownership guards and cleanup order. Live AWS evidence remains separate."
        },
        {
          "code": "P1.6",
          "label": "Verification controls",
          "exercise": "Test the report against missing metrics, skipped checks and incomplete evidence. Recheck scale arithmetic.",
          "rule": "The verifier rejects absent or incorrect evidence. All regression files pass without skips. The capacity calculation counts only as arithmetic.",
          "evidence": "Repair the verifier before trusting a green result."
        },
        {
          "code": "P1.7",
          "label": "Population restore",
          "exercise": "Back up two tenants, close the primary, restore to an empty path and reconcile every revision against the independent manifest.",
          "rule": "10,000 documents, 15,000 verified revisions, receipts, reads and deliveries, 5,000 denied cross-tenant reads, 100 safe retries and 100 conflicts. Every discrepancy counter is zero.",
          "evidence": "Compare the observed and required columns. Stop at the first mismatch. Time is diagnostic only."
        },
        {
          "code": "P1.8",
          "label": "Browser recovery",
          "exercise": "Interrupt chunk two, verify no public record, reload and reselect the same file at desktop and phone widths.",
          "rule": "Both layouts resume at byte 1,048,576. Exactly one revision per case matches all 1,049,476 bytes. No horizontal overflow.",
          "evidence": "Check the offset sequence, saved tab reference and verified file. Rerun both layouts."
        },
        {
          "code": "P1.A",
          "label": "Scope approval",
          "exercise": "Review an agreement and an issued statement with records and workload owners.",
          "rule": "Both owners approve identities, source inventory, permissions, retention triggers, storage locations, recovery time and loss limits before qualification.",
          "evidence": "Dated workload inventory and signed access and recovery matrix."
        },
        {
          "code": "P1.B",
          "label": "Enterprise controls",
          "exercise": "Exercise real identity, entitlement changes, content scanning, quarantine review and audit protection with safe test fixtures.",
          "rule": "Every access-matrix case matches. Zero releases after revocation or inspection failure. Every committed and released revision reconciles to independently protected audit records.",
          "evidence": "Security and records review of denied cases, scanner outage and independent audit reconciliation."
        },
        {
          "code": "P1.C",
          "label": "Independent recovery",
          "exercise": "Disable the primary, recover a separately managed copy and reapply holds and revocations before reopening reads.",
          "rule": "Meet every approved recovery time and loss limit. Lose zero protected acknowledgements. Resolve or explicitly retain every orphan with an owner.",
          "evidence": "Timed restoration log, signed manifest comparison and exception register."
        },
        {
          "code": "P1.D",
          "label": "Private AWS contract",
          "exercise": "After separate authorisation, rerun the applicable custody suite and population checks against scoped private storage.",
          "rule": "Same integrity and isolation thresholds as P1.1–P1.7, pinned versions, zero unverified releases and all interrupted writes reconciled. Missing adapter capabilities stay open.",
          "evidence": "Independent cloud evidence with build, region, permissions, fault results and costs."
        }
      ]
    },
    {
      "id": "P2",
      "title": "Working documents and archives",
      "owner": "Owner — Core platform lead. Local experiments are isolated. Formal entry requires Gate 1 approval. Keep unsupported cohorts at source.",
      "rows": [
        {
          "code": "P2.1",
          "label": "Working copies",
          "exercise": "Check out, cancel, race edits, refile under hold and change inherited rights on a released compound agreement.",
          "rule": "All pinned elements resolve unchanged. One valid writer, zero extra releases and zero denied content in counts, exports or ordinary audit views.",
          "evidence": "Version graph, permissions matrix and event counts."
        },
        {
          "code": "P2.2",
          "label": "Sealed reports",
          "exercise": "Ingest every required format, interrupt a batch, remove a font and repeat an account key.",
          "rule": "Every expected page appears exactly once in the correct statement. Counts and control totals match. Invalid runs never publish.",
          "evidence": "Page manifest, exception list and sealed generation receipts."
        },
        {
          "code": "P2.3",
          "label": "Reprints",
          "exercise": "Change the template, expire a batch and restore a held member.",
          "rule": "Every approved historical reprint matches its frozen reference. All held items survive expiry and restore.",
          "evidence": "Render comparison and hold inventory."
        }
      ]
    },
    {
      "id": "P3",
      "title": "Reversible migration",
      "owner": "Owner — Integration lead. Enter after both Gate 2 paths pass. Keep source writes authoritative.",
      "rows": [
        {
          "code": "P3.1",
          "label": "Import and export",
          "exercise": "Inventory, dry-run, copy, export and independently reopen in an empty destination.",
          "rule": "Reconcile 100% of versions, lengths, hashes, links, effective rights, holds, report members and pages. Zero unexplained duplicates or omissions.",
          "evidence": "Signed source and destination manifests with a zero-difference report."
        },
        {
          "code": "P3.2",
          "label": "Failure and reversal",
          "exercise": "Fail a partition, change access, replay deltas and restore the original read route.",
          "rule": "Only unfinished work resumes. Zero source mutations or silent permissions changes. Both historical example links resolve correctly.",
          "evidence": "Checkpoint log, route reversal and access diff. Quarantine discrepancies."
        }
      ]
    },
    {
      "id": "P4",
      "title": "Verifiable recognition",
      "owner": "Owner — Document intelligence lead. Enter with reconciled records. Keep failing classes under manual review.",
      "rows": [
        {
          "code": "P4.1",
          "label": "Source fidelity",
          "exercise": "Reprocess rotated scans and handwriting, break an anchor, then disable recognition.",
          "rule": "100% of released citations open the correct revision, page and region. Broken references block automation. Authorised reads and manual annotations still work offline from recognition.",
          "evidence": "Anchor replay report and unchanged original hashes."
        },
        {
          "code": "P4.2",
          "label": "Field quality",
          "exercise": "Use held-out document families with absent fields, tables and low-quality scans. Score each class and language independently.",
          "rule": "At least 98% exact match on printed critical fields including units and conditions. Count missing or invented values as errors. Every critical handwritten value requires human confirmation.",
          "evidence": "Label manifest, denominators, confidence intervals, correction and missed-field rates. Retest on an untouched set."
        }
      ]
    },
    {
      "id": "P5",
      "title": "Complete workflow",
      "owner": "Owner — Product lead. Enter with an approved agreement class and report layout. Keep failing channels supervised.",
      "rows": [
        {
          "code": "P5.1",
          "label": "Channel parity",
          "exercise": "Process 10,000 documents across two tenants through native UI, API and MCP. Revoke access and repeat after export and import.",
          "rule": "100% match on permitted facts, review states, citations and denials. AGR-204 opens v3, page 4, clause 7.2 in one action and retains the 60 calendar days and written notice requirement.",
          "evidence": "Cross-channel comparison, keyboard and phone replay, and historical link checks."
        },
        {
          "code": "P5.2",
          "label": "Safe decisions",
          "exercise": "Inject a newer amendment, unsupported answer, exhausted token budget, prompt injection and model outage.",
          "rule": "Zero unsupported or stale critical publications, unauthorised transmissions or unapproved consequential changes. Manual verification remains available in every failure.",
          "evidence": "Decision log with source, reviewer, budget and refusal outcomes."
        },
        {
          "code": "P5.3",
          "label": "Usability",
          "exercise": "Counterbalance filing against Box and clause verification against the existing workflow with 12 officers.",
          "rule": "Per task, at least 11 of 12 finish unaided, median time falls at least 25%, wrong approvals never increase and wrong-customer disclosures are zero.",
          "evidence": "Paired task times, completion counts and error register."
        }
      ]
    },
    {
      "id": "P6",
      "title": "Enterprise operations",
      "owner": "Owner — Service reliability lead. Enter after Gate 5 with a costed plan and one million physically stored synthetic objects.",
      "rows": [
        {
          "code": "P6.1",
          "label": "Service levels",
          "exercise": "Run a full month of eligible online reads while rotating keys, rebuilding an index and retrying workers.",
          "rule": "At least 99.95% verified delivery. For warm originals up to 2 MB, p99 first verified byte ≤5 s and exact metadata ≤500 ms. Zero duplicate workflow effects.",
          "evidence": "Separate larger and archived cohorts. Report request counts, histograms, physical inventory and unit costs."
        },
        {
          "code": "P6.2",
          "label": "Disaster recovery",
          "exercise": "Lose a zone and separately fail the catalogue, queues, key, storage access and model endpoint.",
          "rule": "Zone recovery ≤15 min with zero lost acknowledgements. Approved asynchronous standby recovery ≤4 h with loss window ≤15 min. Zero-loss classes require two verified copies before acknowledgement.",
          "evidence": "Independent timeline, restored permissions, holds and deletion log. No pilot expansion on a miss."
        }
      ]
    },
    {
      "id": "P7",
      "title": "Cell capacity",
      "owner": "Owner — Platform lead. Enter after the million-object recovery drill and cost review. Treat 100 million logical documents per cell as a candidate.",
      "rows": [
        {
          "code": "P7.1",
          "label": "Peak and nightly load",
          "exercise": "Combine interactive reads, migration, recognition, report loading and index rebuild across up to four cells.",
          "rule": "Repeat Gate 6 targets. Index ≥99% of eligible text within five minutes. First 25 authorised results at p95 ≤2 s. Report incomplete coverage separately.",
          "evidence": "Load traces and backlog by tenant. Lower the ceiling on a miss."
        },
        {
          "code": "P7.2",
          "label": "Isolation and move",
          "exercise": "Move and reverse a live partition, fence the old writer, isolate a cell and lose a zone.",
          "rule": "Exactly one valid writer, zero duplicate or lost revisions, all evidence IDs stable and unrelated tenants within objectives. Plan occupancy at most 70% of the measured limiting capacity.",
          "evidence": "Publish tested rates, bytes, document limit, skew, failover reserve, cost and recovery envelope."
        }
      ]
    },
    {
      "id": "P8",
      "title": "Replacement readiness",
      "owner": "Owner — Product director. Enter with independently reviewed, equivalent workloads and frozen thresholds. Disable generative AI in core comparisons.",
      "rows": [
        {
          "code": "P8.1",
          "label": "Working baseline",
          "exercise": "Run paired randomised cold and warm trials at equal successful throughput during migration.",
          "rule": "All mandatory behaviours and integrations pass. Lower 95% confidence bound for improvement reaches 20% on p99 verified retrieval and 25% on recovery time.",
          "evidence": "Paired measurements, configurations, confidence method and failures. Missing baselines keep the claim open."
        },
        {
          "code": "P8.2",
          "label": "Archive baseline",
          "exercise": "Compare complete statement loads, reprints and authorised first-page access against the matched archive.",
          "rule": "All required behaviours pass. Lower 95% confidence bound reaches 20% more reconciled statements per hour and 20% lower p99 first-page latency.",
          "evidence": "Control totals, render comparisons and paired results."
        },
        {
          "code": "P8.3",
          "label": "Joint cutover",
          "exercise": "Impair one cell under both workloads. Freeze, switch, accept a change, fence, reverse-replay and reconcile.",
          "rule": "Both objectives hold with no increase in error rate or equivalent total cost. Zero critical regression, dual writers or lost changes.",
          "evidence": "Independent release decision and reversal log. Retain coexistence for any failed scope."
        }
      ]
    },
    {
      "id": "P9",
      "title": "Independent scale campaigns",
      "owner": "Owner — Capacity programme lead. Each campaign needs a separate funded plan and measured service envelope. A simulated catalogue proves routing only.",
      "rows": [
        {
          "code": "P9.A",
          "label": "Seven billion",
          "exercise": "Store and reconcile seven billion logical records with measured physical bytes and version distribution. Repeat mixed traffic, disruption and both comparisons.",
          "rule": "All manifests reconcile independently. Gates 6–8 hold at the approved volume. Zero unexplained placement, permission, version or recovery discrepancies.",
          "evidence": "Signed physical inventory, rates, cost and failure evidence. Report only the largest verified volume."
        },
        {
          "code": "P9.B",
          "label": "Ten billion",
          "exercise": "Close 9A findings, reprice and obtain fresh approval. Repeat at ten billion including movement, export, reprints and historical links.",
          "rule": "Independently meet 9A criteria at ten billion. Every tested historical link and reprint matches after movement and export.",
          "evidence": "Separate review and decision. Seven-billion results cannot substitute."
        }
      ]
    },
    {
      "id": "Learning",
      "title": "Optional private models",
      "owner": "Owner — AI governance lead. Training stays disabled until separately approved. Core release can proceed with learning disabled.",
      "rows": [
        {
          "code": "ML.1",
          "label": "Dataset boundary",
          "exercise": "Reproduce the approved manifest and withdraw a source while an adaptation is running.",
          "rule": "100% of examples have purpose, audience, expiry and permission. Zero cross-tenant pooling or evaluation-family overlap. Withdrawal stops affected work and restores a clean model.",
          "evidence": "Manifest, withdrawal, deletion and rollback records."
        },
        {
          "code": "ML.2",
          "label": "Promotion",
          "exercise": "Compare the adapter and unchanged base on the same evidence within token, compute and retention budgets.",
          "rule": "≥10% relative reduction in review time with no loss of full-field accuracy, critical group regression, disclosure, incorrect critical citation or budget breach.",
          "evidence": "Independent privacy checks and signed model and business approval. Quarantine failing versions."
        }
      ]
    }
  ],
  "required": {
    "tenants": 2,
    "documents": 10000,
    "workingDocuments": 5000,
    "issuedStatements": 5000,
    "restoredRevisions": 15000,
    "receipts": 15000,
    "authorisedReads": 15000,
    "delivered": 15000,
    "auditCheckpoints": 2,
    "crossTenantDenials": 5000,
    "replays": 100,
    "conflicts": 100,
    "unmatchedReceipts": 0,
    "byteMismatches": 0,
    "pendingUploads": 0,
    "wrongVersions": 0,
    "duplicateReceipts": 0,
    "crossTenantDisclosures": 0
  },
  "steps": [
    {
      "code": "P1.1",
      "command": "node --test tests/documents.test.js",
      "status": "PASS",
      "observations": [
        {
          "file": "documents.test.js",
          "name": "versions survive restart and preserve exact bytes",
          "status": "PASS"
        },
        {
          "file": "documents.test.js",
          "name": "replaying a request and submitting identical bytes create no extra version",
          "status": "PASS"
        },
        {
          "file": "documents.test.js",
          "name": "two writers with a single base have one winner",
          "status": "PASS"
        },
        {
          "file": "documents.test.js",
          "name": "wrong customer, missing grants and another tenant cannot read",
          "status": "PASS"
        },
        {
          "file": "documents.test.js",
          "name": "same length corruption blocks the download",
          "status": "PASS"
        },
        {
          "file": "documents.test.js",
          "name": "bad metadata, empty and oversized uploads are rejected",
          "status": "PASS"
        },
        {
          "file": "documents.test.js",
          "name": "seeding is repeatable and includes historical PDFs",
          "status": "PASS"
        },
        {
          "file": "documents.test.js",
          "name": "HTTP upload, revision, filtered catalogue and verified prior download",
          "status": "PASS"
        }
      ]
    },
    {
      "code": "P1.2",
      "command": "node --test tests/engine.test.js",
      "status": "PASS",
      "observations": [
        {
          "file": "engine.test.js",
          "name": "a lost acknowledgement replays the durable receipt after restart without another event",
          "status": "PASS"
        },
        {
          "file": "engine.test.js",
          "name": "an outbox failure rolls back revision and audit together, leaving private intake for review",
          "status": "PASS"
        },
        {
          "file": "engine.test.js",
          "name": "stage mutation, inspection rejection and scanner outage never publish content",
          "status": "PASS"
        },
        {
          "file": "engine.test.js",
          "name": "revoking grants during staging or while verifying a 10 MiB record stops publication or release",
          "status": "PASS"
        },
        {
          "file": "engine.test.js",
          "name": "the release decision is mandatory and a changed grant after the audit still blocks delivery",
          "status": "PASS"
        },
        {
          "file": "engine.test.js",
          "name": "legacy rows retain their original identity and bytes without inventing a receipt",
          "status": "PASS"
        },
        {
          "file": "engine.test.js",
          "name": "HTTP history is bounded, descending and stable across new writes, with no private fields",
          "status": "PASS"
        },
        {
          "file": "engine.test.js",
          "name": "wrong catalogue scope blocks metadata, history and exact retrieval",
          "status": "PASS"
        },
        {
          "file": "engine.test.js",
          "name": "read restrictions apply to lists, write retries and new versions of an unreadable base",
          "status": "PASS"
        }
      ]
    },
    {
      "code": "P1.3",
      "command": "node --test tests/intake.test.js",
      "status": "PASS",
      "observations": [
        {
          "file": "intake.test.js",
          "name": "interrupted upload resumes after restart and lost commit acknowledgement replays the receipt",
          "status": "PASS"
        },
        {
          "file": "intake.test.js",
          "name": "operation binds immutable intent, actor, document and scope and rejects gaps or changed bytes",
          "status": "PASS"
        },
        {
          "file": "intake.test.js",
          "name": "simultaneous completion has one receipt and a substituted receipt cannot be replayed",
          "status": "PASS"
        },
        {
          "file": "intake.test.js",
          "name": "revocation during a 10 MiB transfer prevents additional chunks and publication",
          "status": "PASS"
        },
        {
          "file": "intake.test.js",
          "name": "a no-change operation continues to resolve its exact original after newer edits",
          "status": "PASS"
        },
        {
          "file": "intake.test.js",
          "name": "inspection rejects incomplete PDFs and a synthetic quarantine marker split across chunks",
          "status": "PASS"
        },
        {
          "file": "intake.test.js",
          "name": "HTTP rechecks scoped sessions, expiry and grants between chunks and ignores forged identity",
          "status": "PASS"
        },
        {
          "file": "intake.test.js",
          "name": "a policy change and immediate reinstatement inside commit still fence the stale request",
          "status": "PASS"
        }
      ]
    },
    {
      "code": "P1.4",
      "command": "node --test tests/recovery.test.js",
      "status": "PASS",
      "observations": [
        {
          "file": "recovery.test.js",
          "name": "age, hold changes and explicit review gate abandoned transfers and prevent delayed reuse",
          "status": "PASS"
        },
        {
          "file": "recovery.test.js",
          "name": "an abandoned stage can be removed but a competing receipt is retained for investigation",
          "status": "PASS"
        },
        {
          "file": "recovery.test.js",
          "name": "outbox replays a failed batch after restart, then advances each consumer independently",
          "status": "PASS"
        },
        {
          "file": "recovery.test.js",
          "name": "writer takeover between stage and commit leaves a private orphan and fences the old handle",
          "status": "PASS"
        },
        {
          "file": "recovery.test.js",
          "name": "protected recovery rejects tampering, truncated tags, wrong keys and existing destinations",
          "status": "PASS"
        }
      ]
    },
    {
      "code": "P1.5",
      "command": "node --test tests/aws-offline.test.js tests/lifecycle.test.js",
      "status": "PASS",
      "observations": [
        {
          "file": "aws-offline.test.js",
          "name": "offline AWS adapter declines unsupported chunk operations and rechecks before publication",
          "status": "PASS"
        },
        {
          "file": "aws-offline.test.js",
          "name": "offline AWS contract pins versions, isolates journals and pages history",
          "status": "PASS"
        },
        {
          "file": "aws-offline.test.js",
          "name": "offline AWS contract leaves an intake record if final verification or publication fails",
          "status": "PASS"
        },
        {
          "file": "aws-offline.test.js",
          "name": "offline AWS conditional conflict leaves a single receipt and a traceable losing upload",
          "status": "PASS"
        },
        {
          "file": "lifecycle.test.js",
          "name": "preview is read-only and the approved inventory removes versions before the retained resources",
          "status": "PASS"
        },
        {
          "file": "lifecycle.test.js",
          "name": "changed identity, unrelated objects, separate backups and unowned stacks stop deletion",
          "status": "PASS"
        },
        {
          "file": "lifecycle.test.js",
          "name": "build cycle cleans only its own stack after success or failure and never adopts an existing stack",
          "status": "PASS"
        }
      ]
    },
    {
      "code": "P1.6",
      "command": "node --test tests/scale.test.js tests/verification.test.js",
      "status": "PASS",
      "observations": [
        {
          "file": "scale.test.js",
          "name": "10B scenario distinguishes decimal PB from billable GiB and accounts for migration duty",
          "status": "PASS"
        },
        {
          "file": "verification.test.js",
          "name": "missing, skipped, duplicate and failed tests cannot satisfy a suite",
          "status": "PASS"
        },
        {
          "file": "verification.test.js",
          "name": "every custody metric is required and discrepancies block a pass",
          "status": "PASS"
        },
        {
          "file": "verification.test.js",
          "name": "both browser sizes need byte-verified resume and exactly one visible revision",
          "status": "PASS"
        },
        {
          "file": "verification.test.js",
          "name": "the register covers all phases and preserves both independent volume decisions",
          "status": "PASS"
        }
      ]
    },
    {
      "code": "P1.7",
      "command": "node scripts/qualify-local.js",
      "status": "PASS",
      "observations": {
        "result": "PASS",
        "environment": "local SQLite, synthetic only",
        "tenants": 2,
        "documents": 10000,
        "workingDocuments": 5000,
        "issuedStatements": 5000,
        "restoredRevisions": 15000,
        "receipts": 15000,
        "authorisedReads": 15000,
        "auditCheckpoints": 2,
        "delivered": 15000,
        "pendingUploads": 0,
        "unmatchedReceipts": 0,
        "byteMismatches": 0,
        "wrongVersions": 0,
        "duplicateReceipts": 0,
        "crossTenantDisclosures": 0,
        "replays": 100,
        "conflicts": 100,
        "crossTenantDenials": 5000,
        "restoreAndReconcileMs": 3165
      }
    },
    {
      "code": "P1.8",
      "command": "node scripts/verify-phase1.js",
      "status": "PASS",
      "observations": [
        {
          "width": 1440,
          "height": 900,
          "offsets": [
            0,
            1048576,
            1048576
          ],
          "revisions": 1,
          "verifiedBytes": 1049476
        },
        {
          "width": 390,
          "height": 844,
          "offsets": [
            0,
            1048576,
            1048576
          ],
          "revisions": 1,
          "verifiedBytes": 1049476
        }
      ]
    }
  ],
  "passed": 42,
  "total": 42,
  "phase2": {
    "local": "PASS",
    "gate": "OPEN",
    "steps": [
      {
        "code": "P2.1",
        "status": "PARTIAL",
        "command": "node --test tests/phase2.test.js",
        "observations": [
          {
            "file": "phase2.test.js",
            "name": "P2.1 · a private draft leaves the released copy readable and cancellation fences old tokens",
            "status": "PASS"
          },
          {
            "file": "phase2.test.js",
            "name": "P2.1 · modified working bytes cannot be released and a failed audit leaves the checkout intact",
            "status": "PASS"
          },
          {
            "file": "phase2.test.js",
            "name": "P2.1 · only one checkout and release win across independent SQLite connections",
            "status": "PASS"
          },
          {
            "file": "phase2.test.js",
            "name": "P2.1 · compound releases pin exact original bytes and recheck document and folder rights",
            "status": "PASS"
          },
          {
            "file": "phase2.test.js",
            "name": "P2.1 · hold and revoked publishing rights are rechecked after a draft is saved",
            "status": "PASS"
          }
        ],
        "demo": "AGR-204 · Released v3 stayed readable during a private edit. Clause 7.2 · Give at least 60 calendar days of written notice before renewal."
      },
      {
        "code": "P2.2",
        "status": "PARTIAL",
        "command": "node --test tests/phase2.test.js",
        "observations": [
          {
            "file": "phase2.test.js",
            "name": "P2.2 · invalid resources, duplicate accounts, page gaps and mismatched totals never publish",
            "status": "PASS"
          },
          {
            "file": "phase2.test.js",
            "name": "P2.2 · interrupted indexing rolls back the whole run and replay preserves one receipt",
            "status": "PASS"
          }
        ],
        "demo": "Generation 1 · 2 statements, 3 reconciled pages and 7600 cents. The neighbouring account was denied."
      },
      {
        "code": "P2.3",
        "status": "PARTIAL",
        "command": "node --test tests/phase2.test.js",
        "observations": [
          {
            "file": "phase2.test.js",
            "name": "P2.3 · page two and whole reprints stay pinned after a new generation and reject corruption",
            "status": "PASS"
          },
          {
            "file": "phase2.test.js",
            "name": "P2.3 · held statements survive expiry and protected restore without exposing expired neighbours",
            "status": "PASS"
          },
          {
            "file": "phase2.test.js",
            "name": "P2.3 · isolated mode, tenant, customer and account checks protect both workloads",
            "status": "PASS"
          }
        ],
        "demo": "S-018 · Page 2 still matches its original SHA-256 after a layout change and expiry under hold. The unheld neighbour is unavailable."
      }
    ],
    "passed": 10,
    "total": 10
  }
}
