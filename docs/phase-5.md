# Phase 5 · Renewal pilot

**Local synthetic verification · 16 December 2026 · Gate 5 open**

[Acceptance criteria](acceptance.md#p5--complete-workflow) · [Phase 4 recapture](phase-4.md#second-capture-results) · [Roadmap](ContentDesk-Roadmap.md#p5)

## Start a review

Double-click **[ReviewPhase5.cmd](../ReviewPhase5.cmd)** locally or run `pnpm run review:phase5` from the repository root with Node 24, Playwright and Chrome. The window starts paused. Approve one test at a time. Inspect captures or assertions, then choose **Accept & continue**. Rejection or failure requires a passing retry. Closing the window ends the session. The log stays in `.local/reviews/`.

The queue includes two renewal journeys, two recapture journeys, one two-tenant comparison and ten individual service checks. They use disposable stores. The browser cases simulate a reviewer on fictional data. They cannot publish to the running workspace or an external system.

For separate developer verification, run `pnpm run verify:phase5` or `.\scripts\pnpm.cmd run verify:phase5`. The command writes `evidence.json`, `scan-manifests.json` and `trial-plan.json` to a fresh `.local/phase5/<run-id>/` directory. Run `node --test` for the full regression suite. Developer runs leave the manual approval queue untouched.

## Verify AGR-204 yourself

1. Start `.\ContentDesk.cmd` and open the [local customer workspace](http://127.0.0.1:4173/). Select CUST1001 and **Renewal review**. On a phone, open the menu first.
2. Ask “How much notice do we need?” Expect **At least 60 calendar days before renewal, in writing.** The first review starts as proposed. A previously reviewed local agreement retains its state.
3. Choose **Open v3 · page 4 · clause 7.2**. Inspect the highlighted clause, surrounding terms, ambiguous initials, evidence ID and SHA-256. The synthetic page is a fixed four-page representation. The migration test imports the clause itself from the verified Phase 3 export. Adjacent terms and pagination are synthetic fixture content.
4. Check the initials and surrounding terms, enter a reason and select **Confirm answer**. The confirmed fact is available to readers. Nothing has been sent.
5. Open the evidence again and select **Publish to local outbox**. The transaction records the final fact, unit, minimum, condition, delivery method, review state and evidence ID exactly once. No external workflow is connected.
6. Use the [fact API](http://127.0.0.1:4173/api/renewal/fact?id=AGR-204) and compare the result. Try an unrelated request in the UI. The manual fallback leaves the passage accessible without suggesting a critical answer.

The local classifier uses word counts learned from packaged examples. Only the supported clause structure supplies the value. The default budget is 32 input words per question. Tests cover a disabled classifier, refusal, outage, insufficient budget, unsupported clauses and attempted instruction changes. The classifier has no external network calls or authority to update a record. This is a bounded intent classifier. Qualification of a general enterprise model remains open.

## Integration and administration

In [Admin login](http://127.0.0.1:4173/admin), use the temporary code in the interactive ContentDesk terminal. The admin inventory includes renewal, local model inference and restricted MCP. Their HTTP operations use provisional 500 ms p99 ceilings for renewal and MCP traffic. Use the [performance exception procedure](phase-4.md#p4a--admin-login-and-performance) for a miss. Performance decisions never authorise a business change.

| Channel | Available operations |
| --- | --- |
| Native review | Ask, inspect, confirm, separately publish, and compare lists of up to 100 agreements |
| Loopback API | GET `/api/renewal/fact?id=AGR-204`. POST JSON to `/api/renewal/ask`, `/api/renewal/cite` or `/api/renewal/batch` |
| Read-only MCP | POST JSON-RPC to `http://127.0.0.1:4173/mcp`. Use `renewal_find`, `renewal_cite` or `renewal_batch` |

Select **Grant local access** in the admin console only for an approved test client. Supply the temporary bearer value to that client's in-memory configuration. Never save it to a file, log, URL or screenshot. A new grant replaces the old one. Use **Revoke access** or sign out to invalidate the grant. It expires with the administrator session. The restricted HTTP implementation follows the [MCP transport](https://modelcontextprotocol.io/specification/2025-06-18/basic/transports) and [tools](https://modelcontextprotocol.io/specification/2025-06-18/server/tools) contracts for the synthetic client. The local delegation is a prototype. Production OAuth, named operator identity and independent second approvers remain outstanding.

## Acceptance evidence

| Check | Local observation | Remaining decision |
| --- | --- | --- |
| P5.1 | 10,000 synthetic agreement records across two tenants with overlapping IDs and different notice periods. All three channels agreed on each permitted view and each denial. The same checks passed after signed re-import. Keyboard and phone journeys verified the exact passage. | Extend to a mixed enterprise corpus and independently managed permissions. |
| P5.2 | Changed amendments, stale approvals, unsupported content, replay, refused requests and audit-write failure did not produce unsupported outbox events. Historical citations and review state survived re-import. | Qualify real integration identities, key custody and consequential actions in the receiving system. |
| P5.3 | The counterbalanced assignment plan and scoring logic were tested with synthetic inputs. No measured participant results exist. | Run the actual 12-officer study before deciding the gate. |

The comparison renders batches of 100 through the UI and compares their underlying records with API and MCP output. The two tenants share an isolated SQLite store. Both access checks repeat against an empty database populated from signed snapshots. The verification counts record-level checks. Human interaction and recognition have separate test cohorts. The approval queue keeps the population exercise as one case.

### Complete the officer study

Use the generated trial plan with 12 authorised officers. Counterbalance filing against Box and clause verification against the current process. Use matched fictional cases, alternate task order and collect paired measurements separately for each task. Record participant alias, first interface, both times in milliseconds, unaided completion, wrong approvals in each workflow and wrong-customer disclosures. The scorer in [phase5-trials.js](../scripts/phase5-trials.js) requires complete pairs.

Require at least 11 unaided completions per task, a reduction in median time of at least 25%, no increase in wrong approvals and zero disclosures. Missing participants leave the result untested. Keep all release gates open pending the required evidence and owner decisions.
