# [ContentDesk](https://krkundan15.github.io/ecm-open-docs/vision.html)

**[Explore the interactive product vision →](https://krkundan15.github.io/ecm-open-docs/vision.html)** &nbsp; · &nbsp; [Roadmap](https://krkundan15.github.io/ecm-open-docs/vision.html#roadmap) &nbsp; · &nbsp; [Architecture](https://krkundan15.github.io/ecm-open-docs/vision.html#architecture) &nbsp; · &nbsp; [Collaborate](https://krkundan15.github.io/ecm-open-docs/vision.html#collaborate)

Watch how ContentDesk connects a business answer to the original document, then explore the engine behind it. **Unmute either video for narration.**

| Product vision · 1:59 | Core architecture · 3:29 |
| :--- | :--- |
| https://github.com/user-attachments/assets/95a18804-45d3-4ab9-adb5-03b1e4a1d6f3 | https://github.com/user-attachments/assets/63d9ed8a-6ec8-4a71-8b45-aeb86469c1fe |
| [Download MP4](docs/ContentDesk-Vision.mp4?raw=true) · [English captions](docs/ContentDesk-Vision.srt) | [Download MP4](docs/ContentDesk-Architecture.mp4?raw=true) · [English captions](docs/ContentDesk-Architecture.srt) |

> ### Help shape the ContentDesk core engine
>
> I’m looking for engineers with deep experience managing unstructured data at enterprise scale. If you share my commitment to open-source development, I’d welcome your collaboration.
>
> Our first priority is a secure content engine that can manage billions of documents while enforcing access controls, verifying document integrity and maintaining a complete audit trail.
>
> [Introduce yourself on GitHub](https://github.com/krkundan15/ecm-open-docs/issues/new?title=ContentDesk%20collaboration) and share the area you’d like to contribute to.

**Proposed development roadmap** · [Phases and milestones](https://krkundan15.github.io/ecm-open-docs/ContentDesk-Roadmap.html) · [Markdown](docs/ContentDesk-Roadmap.md) · [Printable PDF](docs/ContentDesk-Roadmap.pdf)

[Presentations](https://krkundan15.github.io/ecm-open-docs/vision.html#demo) · [Presentation slides](docs/ContentDesk-Architecture-Slides.pdf) · [Business and technology pillars](docs/ContentDesk-Pillars.svg)

[Product vision](docs/vision.md) · [Interactive brief](https://krkundan15.github.io/ecm-open-docs/vision.html)

**Proposed enterprise architecture** · [Illustrated guide](https://krkundan15.github.io/ecm-open-docs/ContentDesk-Architecture.html) · [Markdown](docs/ContentDesk-Architecture.md) · [Printable PDF](docs/ContentDesk-Architecture.pdf)

A case officer can find a customer, file a document and retrieve an exact revision without navigating folders. This repository implements the first workflow from the [shared product conversation](https://chatgpt.com/share/6b1db986-bed8-83ec-99ee-276acabfb025?no_universal_links=1). It includes a browser interface, a Node.js API, local and AWS storage, and repeatable tests.

**Use synthetic records only.** This is a single-operator development prototype. The case officer is a fictional persona. Anyone with access to the local endpoint can use the demo. Do not expose it to a network.

## Start here

From this folder on the prepared Windows machine, choose one command. Keep the terminal open. If a server is already running, use its link.

| Mode | Command | Open |
| --- | --- | --- |
| Local SQLite | `.\ContentDesk.cmd` | [Local workspace](http://127.0.0.1:4173) |
| Private AWS storage | `.\ContentDesk.cmd --aws` | [Sydney workspace](http://127.0.0.1:4174) |

The two stores are independent. On another machine install Node.js 24 and pnpm 11, then run `pnpm install --frozen-lockfile`. Use `pnpm start` or `pnpm run start:aws`. AWS mode also needs an authenticated AWS CLI v2 profile and the storage stack. [Operations and costs](docs/aws.md) covers startup, verification, stopping and retirement.

## Two-minute demo

1. Find `CUST1001` and check Olivia Bennett's name. On a phone, open the menu first.
2. Choose **Power of Attorney**, select **Version 1**, then **Download v1**. Look for the SHA-256 confirmation. Click the sample image to inspect the full page.
3. Choose **Upload document** and file [authority-v1.txt](examples/authority-v1.txt) as *Authority Review* under Legal. If the record is already there, inspect its two versions or use a different title.
4. Select **Add revision** and choose [authority-v2.txt](examples/authority-v2.txt). Refresh, search by title, then compare the two downloads. **Recent activity** shows the selected customer's revision history.
5. Switch to a different customer and verify the new filing is absent.

## Project map

| Area | Purpose |
| --- | --- |
| [Product brief and delivery gates](docs/product.md) | Vision, user experience, acceptance criteria, evidence still needed |
| [Architecture](docs/architecture.md) | Request paths, integrity rules, API and target AWS design |
| [Scale and economics](docs/scale.md) | Assumptions, workload calculator and benchmark plan |
| [AWS operations](docs/aws.md) | Deployed resources, validation, profile and cleanup |
| [Web](apps/web/) and [API](apps/api/) | Plain browser modules and Node.js service |
| [Infrastructure](infra/) | CloudFormation template and project Guard rules |
| [Tests](tests/) and [scripts](scripts/) | Local regression suite, live smoke test and calculator |
| [Contributor context](AGENTS.md) | Scope and development conventions for later sessions |

## Verify

- `pnpm test` runs the offline suite. `node --test` is equivalent.
- `pnpm run scale` prints three illustrative scenarios.
- `pnpm run aws:check` checks the signed-in identity and validates the template with AWS.
- `pnpm run aws:smoke` **writes two small synthetic revisions** to the configured development stack and reads them back. Run it only in the intended account.

No model API, access key in the repo, hosted website or public bucket is required. The prototype has not been qualified for regulated records or billion-document workloads.
