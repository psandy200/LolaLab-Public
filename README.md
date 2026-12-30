# LolaLab Public

LolaLab is an independent engineering project exploring reliable, affordable AI-assisted development and self-hosted operations. The broader Control Center brings together task visibility, workflow scheduling, infrastructure health, and resource monitoring. Its aim is to make disciplined engineering workflows approachable for independent developers and small teams.

## Public edition

This repository is a deliberately limited, sanitized source release, not a mirror or a deployable version of the private Control Center. The initial release contains the actual standalone schedule-validation and next-run preview component extracted from the project, together with its original generic unit tests and a minimal development configuration. No private production integrations are included.

| Component | Purpose |
| --- | --- |
| `src/cron.ts` | Parse five-field cron expressions, describe common schedules, and preview future run times |
| `src/cron.test.ts` | Validate accepted and rejected expressions, weekday handling, and next-run semantics |
| `package.json` | Standalone TypeScript and Vitest development commands |

## Getting started

Requires Node.js 22 or later. From the repository directory:

```sh
npm install
npm run typecheck
npm test
```

Example (TypeScript):

```ts
import { describeCron, nextRuns, parseCron } from "./src/cron";

const expression = "*/15 * * * *";
if (parseCron(expression).ok) {
  console.log(describeCron(expression));
  console.log(nextRuns(expression, Date.now(), 3).map(t => new Date(t).toISOString()));
}
```

The utility previews schedules in local time; it does not execute jobs. It is a UI aid, not an authoritative production scheduler.

## Development direction

Planned public work includes isolated simulation components, synthetic observability examples, stronger test coverage, and clearer documentation of reproducible engineering practices. The wider LolaLab project remains independently maintained; this repository starts with a fresh public history and does not claim external adoption or downloads.

## Scope and privacy

Production source, deployment configuration, credentials, infrastructure details, operational records, and private Git history are intentionally excluded. This release contains no live service access or real task data.

No open-source license has been assigned to this public edition yet.
