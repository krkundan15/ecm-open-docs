# Scale and cost assumptions

The [shared ContentDesk discussion](https://chatgpt.com/share/6b1db986-bed8-83ec-99ee-276acabfb025?no_universal_links=1) frames 7–10 billion logical documents as a design target. No production inventory, contracted price or sustained throughput result is available. Use this model to plan measurements.

## Reproduce a scenario

Run `node scripts/scale.js` for the 10,000, 7 billion and 10 billion scenarios. For a custom scenario the arguments are document count, mean decimal MB, additional retained byte fraction, illustrative USD per GiB-month, migration days and productive duty fraction.

```powershell
node scripts/scale.js 10000000000 2 0.20 0.024 180 0.70
```

The flat storage rate approximates the original planning model. It is a replaceable assumption. Validate against a current regional quote before setting budgets.

| Scenario | Original PB | Retained PB | Monthly storage only | Minimum import rate | Original payload |
| --- | ---: | ---: | ---: | ---: | ---: |
| 7 billion | 14 | 16.8 | US$375,509 | 644 docs/s | 10.29 Gbit/s |
| 10 billion | 20 | 24 | US$536,442 | 919 docs/s | 14.70 Gbit/s |

Multiply document count by mean bytes and 1.20 for retained bytes. Divide by 2^30 for GiB, then multiply by the rate. Import throughput is count divided by productive seconds and rounded up. Payload excludes retry, version and protocol overhead. The model assumes monthly writes of 0.5% of the estate, reads of 2%, external transfer of 25% of read bytes and full-text indexing of the recent 5%. At 10 billion that is 50 million writes, 200 million reads, 100 TB outbound and 500 million indexed records.

The original discussion estimated US$417k–595k per month across services, with US$5–25 per month as a separate small pilot allowance. Treat both as historical planning inputs. The calculator isolates object storage. Price the catalogue, backups, operations, indexing, compute, transfer, monitoring and security controls separately. Migration, a second region, AI/OCR, support, labour and taxes also require separate budgets. No spending cap has been configured.

## What to measure first

1. Sample FileNet by class, age, version count, access frequency and source store. Weight each stratum by its population. A mean size error of 0.1 MB adds 1 PB at 10 billion documents before revisions.
2. Replay a representative 10k dataset in two tenants. Collect read/write p50, p95 and p99, error counts, byte mismatches, permission denials, orphan count and cost per 1,000 operations. Save the workload seed and account for skew.
3. Progress to 1 million real objects with synthetic content, then qualify an isolated 100 million-document unit. This implies 70–100 such units at the target scale before headroom. Test a hot customer, import under user traffic, throttling, interruption after S3 upload, access revocation, index rebuild and point-in-time recovery.
4. Measure replay backlog, recovery time and lost acknowledgements. Increase scope only after explaining every mismatch and meeting agreed service objectives. Qualify 7 billion and 10 billion separately. Linear extrapolation alone cannot prove either.

## Model-token budget

The source discussion estimated 100k–250k build tokens for the first slice, another 720k–2.16M for a pilot and 1.44M–4.8M for scale tooling. These are inherited estimates, not metered usage. The implemented filing, lookup and download paths make zero model calls.
