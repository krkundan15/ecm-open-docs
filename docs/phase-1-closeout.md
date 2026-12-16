# Closing Phase 1

**16 December 2026 · Gate 1 open** · [Review the four outstanding decisions](verification.html#P1.A) · [Local results](phase-1.md) · [Phase 2 laboratory](phase-2.md)

The eight local checks passed. Four independent decisions remain open. Work on the two synthetic Phase 2 cases can continue in isolation. Formal progression, production data and claims of enterprise qualification remain out of scope.

## Start with the evidence

1. Run `pnpm run verify:phase2` from the project root on Node 24. This runs both local suites, the population drill, browser recovery and the two workload demonstrations. It creates no AWS resources.
2. Open the [walkthrough](verification.html) and match the timestamp and build fingerprint to the console. Expect 42 Phase 1 tests, eight local steps, ten Phase 2 tests and two open gates.
3. Retain the run record from `.local/phase-1.json` in the approved evidence location outside Git before the next run replaces it. Record the build, configuration and test data manifest. Use synthetic records only.
4. Complete A first. Prepare B and C against its approved matrix. Run D only after separate authorisation and agreement on cost and teardown. Reconcile findings across all four before deciding.

### P1.A · Approve the workload and controls

1. Product and records owners nominate one agreement family and one issued statement layout. Start with AGR-204 and S-018 as synthetic examples. Inventory source IDs, versions, annexes, page resources, formats and control totals.
2. Identify the authoritative identity provider and case directory. For each role, record the expected result for read, list, edit, release, reprint, export, hold and disposal, including cross-tenant denial.
3. Record permitted storage and backup locations, retention triggers, legal hold priority and who can release a hold. Agree the maximum outage and acceptable data loss for each class. Require zero loss of protected acknowledgements.
4. Obtain dated approval from both workload owners and records management. Keep the signed inventory and matrix with their revision numbers. Unset limits or missing signatures leave this item open.

### P1.B · Demonstrate enterprise controls

1. Security and engineering connect a test identity provider and current case entitlements. Replace the synthetic operator and in-memory test sessions in the qualification environment.
2. Integrate the approved content scanner and quarantine review process. Exercise a safe rejection fixture, a scanner outage and an attempted bypass. No rejected or unscanned original may become public.
3. Run the approved access matrix, including revocation during a large transfer, stale session reuse and cross-tenant lookups. Require every expected decision to match and zero releases after revocation.
4. Send custody and access events to an independently protected audit destination. Match every commit and release to a receipt and actor. Security and records reviewers sign the decision log, exception register and audit comparison.

### P1.C · Prove independent recovery

1. Operations creates a separately managed, encrypted backup with a recoverable key and independent manifest. Include acknowledged receipts, permissions, revocations, legal holds and disposal history. Record the last protected receipt and UTC time.
2. Make the primary unavailable in the approved test environment. Start the recovery clock. Restore into isolation using the recovery identity, without access to the primary process or its in-memory key.
3. Replay holds, revocations and disposal records before admitting reads. Reconcile all receipt IDs, versions, sizes and hashes against the independent manifest. Deny revoked readers and investigate every unreferenced copy.
4. Record elapsed time to verified service restoration and the gap to the last recovered acknowledgement. Meet every limit agreed in A with zero protected losses. Assign every retained exception an owner and obtain independent operations sign-off.

### P1.D · Qualify private AWS storage

1. Engineering lists missing AWS adapter capabilities and implements the required equivalents for interrupted intake, durable delivery, retention, writer fencing and protected restore. Prepare a cloud qualification runner. The current smoke test covers only two revisions.
2. Obtain separate approval for the account, Sydney region, scoped roles, synthetic dataset, cost limit, test window and teardown. Verify the identity and check for existing storage before provisioning. Keep all account details outside Git.
3. In the approved window, provision an isolated stack. Run the applicable P1.1 through P1.7 checks, including conflicting writes, a lost reply, a failed catalogue commit and pinned object-version verification. Use 10,000 documents and two tenants.
4. Independently reconcile 15,000 protected revisions, 5,000 denied cross-tenant reads, 100 retries and 100 conflicts. Require zero wrong versions, duplicate receipts, missing receipts, corrupt bytes and disclosures. Resolve or explicitly retain all interrupted copies.
5. Tear down the test stack on success or failure. Verify the physical bucket, versions, multipart uploads, catalogue and separately billed backups are gone. Attach sanitised logs, measured costs and cleanup evidence to the independent review.

## Evidence required for the decision

Use one row per review in the approved evidence store. Leave private names, cloud account identifiers, secrets, test payloads and signed documents out of this public repository.

| Decision | Accountable reviewer | Evidence to attach | Current state |
| --- | --- | --- | --- |
| A | Product and records owners | Signed workload inventory, role matrix, retention and recovery limits | Open |
| B | Security and records reviewers | Identity and scanner trials, denial results, external audit reconciliation | Open |
| C | Recovery lead and independent observer | Timed recovery log, receipt comparison and exceptions with owners | Open |
| D | Cloud owner and independent reviewer | Approved test plan, workload results, costs and verified removal | Open |

Record the evidence location, build fingerprint, execution date, owner, result, unresolved defects and retest date for each row. A failed or stale check blocks the decision. Once all four reviews pass for the same scope, the content engineering lead records the decision and approved limits. The local verifier cannot award this approval.

[Local custody results](phase-1.md) · [AWS operating guide](aws.md) · [Acceptance register](acceptance.md)
