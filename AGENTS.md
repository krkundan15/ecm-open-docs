# ContentDesk project context

Start with [README](README.md), [product scope](docs/product.md) and [architecture](docs/architecture.md). The shared conversation is the source of the design goals. Treat its estimates as assumptions. The working baseline lives in this folder.

- Keep the browser and API on loopback. Make developer tests local by default. Synthetic data only.
- Use Node 24, plain ECMAScript modules and pnpm with the checked-in lockfile. Serve only approved static assets. The Windows launcher can use the Codex bundled Node runtime.
- Keep customer and tenant scoping in the service. Treat every browser field as untrusted. Never use filenames as storage keys. Every download must reference one exact revision and pass SHA-256 before release.
- Keep SQLite and AWS behaviours aligned through the repository contract. Add regression coverage under tests and run `node --test`. Check both a desktop and phone layout when changing the web client.
- The private development stack is `casedesk-dev` in `ap-southeast-2`. Inspect the profile and account before cloud writes. Do not place credentials, AWS session caches, customer payloads or real identifiers in source control. Avoid changes to unrelated profiles and workloads.
- Update the operating guide and evidence when changing infrastructure or release gates. Preserve the distinction between local tests, live synthetic checks and future performance targets.
- For every new AWS resource with an ongoing cost, provide a scoped destroy script and a read-only inventory before provisioning. Provision only for the approved build or test window. Tear down on success and failure, verify physical removal including retained versions and separately billable backups, and report any residual cost. Never adopt another run’s stack. Preserve the no-action budget and credit monitoring.
