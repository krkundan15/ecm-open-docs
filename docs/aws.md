# ContentDesk Sydney development runbook

## Deployment record · 13 December 2026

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

## Connect to the existing stack

Use the AWS CLI profile outside the repository. The original session used a broad account role. Replace it with a dedicated development role before shared use. The server needs stack discovery, S3 writes and version reads in the revision prefix, and DynamoDB GetItem, Query and PutItem on the catalogue. Keep deployment permissions separate. Never paste session tokens into the app.

```powershell
$env:AWS_PROFILE = "default"
$env:AWS_REGION = "ap-southeast-2"
aws sts get-caller-identity --profile default --region ap-southeast-2
# Renew only when expired
aws login --profile default --region ap-southeast-2
pnpm run aws:check
aws cloudformation describe-stacks --stack-name casedesk-dev --query 'Stacks[0].Outputs'
.\ContentDesk.cmd --aws
```

Open [ContentDesk](http://127.0.0.1:4174). The sidebar must show **AWS storage**. Startup creates any missing sample revisions. Use `pnpm run aws:smoke` only for purposeful live checks. Each run retains two tiny test records and objects. The AWS adapter never falls back to local storage after an error.

For offline use run `.\ContentDesk.cmd`. New local data defaults to `%LOCALAPPDATA%\.contentdesk\contentdesk.sqlite` on Windows. Set `CONTENTDESK_HOME` to use another private directory and `PORT` to change the port. Start from the repository root and use the numeric loopback address.

The rename preserves the existing AWS stack name and project tag. When no new database exists, ContentDesk opens the original `%LOCALAPPDATA%\.casedesk\casedesk.sqlite` or `casedesk.sqlite` in the configured directory. Legacy `CASEDESK_HOME` and `CASEDESK_ACCOUNT` settings still work. Existing documents and their checksums remain unchanged.

## Stop or restart

For a foreground process use Ctrl+C. For a background server, identify the listener and inspect its path before stopping. The following PowerShell commands print the candidate without affecting it.

```powershell
$listener = Get-NetTCPConnection -LocalAddress 127.0.0.1 -LocalPort 4174 -State Listen
Get-CimInstance Win32_Process -Filter "ProcessId=$($listener.OwningProcess)" | Select-Object ProcessId,CommandLine
```

After verifying the command line points to this checkout's `apps\api\start.js` with `--aws`, stop that specific process with `Stop-Process -Id $listener.OwningProcess`. Restart with the launcher. If AWS reads fail, confirm the account, region, profile session and stack outputs. A checksum mismatch should trigger investigation. Preserve the affected version and compare against a trusted copy.

## Reproduce in a new development account

Review [storage.yaml](../infra/storage.yaml) and the [Guard rules](../infra/storage.guard). Run these checks using the approved validator versions if installed. The first deployment used temporary binaries outside the project.

```powershell
cfn-lint -t infra/storage.yaml -r ap-southeast-2
cfn-guard validate --data infra/storage.yaml --rules infra/storage.guard --show-summary all
pnpm run aws:check
```

For an explicitly funded new deployment, set `CONTENTDESK_ACCOUNT` to the independently confirmed target account ID, then run `pnpm run aws:deploy`. It checks identity and region and uses create-only CloudFormation semantics. Do not rerun to update this live stack. Review a change set before any future update. Never repoint the application to production data.

## Cost and retirement

Stored objects, versions, requests, table data and recovery backups can incur charges after closing the app. Review actual spend in the target account. No automatic teardown or budget alert is configured. No public hosting, API Gateway, managed search or always-on server was created.

All three stack resources have explicit retention policies. Deleting the stack alone leaves the data and bucket policy in place. For approved retirement, stop clients, record physical names, reconcile holds and obtain deletion approval. Export any required records, retire the stack, then remove retained data and resources separately, including all object versions, delete markers and any backups that are no longer required. Confirm absence in the account and review subsequent billing. Never run destructive cleanup as part of a test.
