# ContentDesk Sydney development runbook

## Current state

The original Sydney development stack was retired on 13 December 2026 with approval. The teardown removed 26 S3 object versions, the bucket and its policy, the DynamoDB catalogue and the CloudFormation stack. An independent check returned DELETE_COMPLETE, zero matching buckets and zero matching tables. The remaining DynamoDB system backup is [automatically retained by AWS for 35 days without additional cost](https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/PointInTimeRecovery_Howitworks.html). This is historical evidence for the original storage. The new build cycle has been tested with local doubles only.

The local application and [Phase 1 verification](verification.html) run without AWS. Keep storage absent outside an approved build or test. The account-wide monitoring budget is separate from test infrastructure. It tracks monthly cost before credits and refunds and does not cap spending. Do not store billing data, profile caches, credentials, account IDs or customer records in the repository.

## Historical deployment record · 13 December 2026

Stack `casedesk-dev` reached `CREATE_COMPLETE` in `ap-southeast-2` using the existing `default` profile. The UI and API run on the local workstation. Only storage is provisioned. Resources carry the CaseDesk project and dev environment stack tags. Physical names are discovered from the stack.

| Layer | Evidence |
| --- | --- |
| Local syntax and schema | cfn-lint 1.63.0 reported 0 errors, 0 warnings and 0 informational findings for Sydney |
| Project policy | cfn-guard 3.4.0 passed three rules for private versioned storage, TLS denial and recoverable catalogue. These rules are deliberately narrow |
| AWS service | ValidateTemplate passed. CreateStack completed. DescribeEvents returned no validation error events |
| Deployed storage | S3 reported non-public policy, four public-access blocks enabled, AES256 and versioning enabled. DynamoDB reported active, on-demand, encrypted and point-in-time recovery enabled |
| Live SDK test | Stored two synthetic revisions, read back exact bytes for both, retried v2 without creating v3, refused a conflicting write and checked repository tenant isolation |
| Browser | Filed Authority Review under CUST1001, added v2, reloaded, searched and verified the v1 download. Also checked the sample PDF and phone layout |

CloudTrail history had recent CloudFormation management events. No configured trail was found for durable retention. No account logging settings were changed. Establish durable management and appropriate object-level audit coverage before a controlled pilot. These checks do not certify compliance.

## Temporary build and test

1. **Start locally.** Use `.\ContentDesk.cmd` for everyday work. Verify the target profile and region before a funded AWS test. Keep local environment values outside version control. Check the account against an independent source. Never point these commands at production.
2. **Check the template.** Review [storage.yaml](../infra/storage.yaml) and [Guard rules](../infra/storage.guard). Use the approved validators and AWS service validation below. The stack is create-only and the region is Sydney.
3. **Set the account guard.** In the current PowerShell session set `CONTENTDESK_ACCOUNT` to the independently confirmed 12-digit development account. The commands below request it interactively. No secrets are needed in the project.
4. **Choose one test.** Run `pnpm run aws:cycle` for the short synthetic smoke test or `pnpm run start:aws` for the interactive loopback test. Each attempts to create its own temporary stack. An existing name blocks creation. The smoke test writes two synthetic revisions and checks retry, conflict, SHA-256 and tenant isolation. The browser test seeds synthetic samples at [127.0.0.1:4174](http://127.0.0.1:4174). Stop it with Ctrl+C and allow cleanup to finish. The browser child has a one-hour timeout.
5. **Verify removal.** The [cycle](../scripts/aws-cycle.js) attempts teardown in a finally block after success or error using only the stack ID returned by creation and an ephemeral lifecycle tag. Wait for physical removal and the stack deletion waiter. Review the budget for delayed costs. A local crash, lost connection, expired credentials or stopped process can interrupt cleanup. Follow the recovery procedure below.

```powershell
$env:AWS_PROFILE = "default"
$env:AWS_REGION = "ap-southeast-2"
aws sts get-caller-identity --profile default --region ap-southeast-2
$env:CONTENTDESK_ACCOUNT = Read-Host "Independently confirmed development account ID"
cfn-lint -t infra/storage.yaml -r ap-southeast-2
cfn-guard validate --data infra/storage.yaml --rules infra/storage.guard --show-summary all
pnpm run aws:check
```

The earlier deployment used a broad account role. Use scoped development permissions. Separate deployment and retirement permissions from runtime reads and writes. Review access to CloudFormation stack operations, object versions, multipart uploads, tags, table identity, backup inventory and resource removal. Runtime access needs stack discovery, S3 version operations and DynamoDB conditional transactions for revisions, audit, work and pending records. Do not expand unrelated policies.

## Recovery after an interrupted cycle

Stop all test writers. Reconcile any holds, data requiring preservation, external dependencies and the approved scope. A failed cleanup can leave billable resources. Do not delete the stack in isolation. Its retention policies would orphan the bucket, policy and table.

1. Run `pnpm run aws:destroy` for a **read-only preview**. The [destroy script](../scripts/aws-destroy.js) verifies account, region, stack identity, resource types, names, tags, catalogue status and backup types. It refuses foreign keys and separately managed backups. Investigate any mismatch. No stack found does not prove absence of previously orphaned resources.
2. Only after approval for permanent loss of the listed synthetic data, run `node scripts/aws-destroy.js --confirm=PREVIEW_VALUE` with the value printed by the preview. This fingerprint binds the stack and listed storage inventory. It does not detect row changes within the same table. Keep all writers stopped.
3. The script aborts listed incomplete uploads, removes pinned versions and delete markers, deletes the empty bucket with its policy, removes the table, verifies absence and then retires the stack by ID. If interrupted, inventory again. Never retry against a replacement stack without fresh review.
4. Independently verify the stack status, physical bucket, table and any separately billed backups in the same account and region. Record masked evidence outside the repository. An AWS-managed system backup can remain after table deletion. Escalate unowned storage and unexpected ongoing charges to the account owner.

## Evidence boundary

The [local walkthrough](phase-1.md) covers resumable intake, hold-aware review, consumer checkpoints, writer generations and protected restore. The historical live smoke test predates the transactional adapter. AWS mode uses single-request uploads. Its offline contract tests and the live retirement check do not close P1.D. A separate authorised private run is still required.
