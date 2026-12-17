# Morning Brief

An operations dashboard built with Next.js, TypeScript, and a small server-side API. The default dataset is **synthetic demo data**; all names, dates, and values in that mode are illustrative. No database, authentication, or external API is required.

## Project documentation

- [Project brain](docs/PROJECT_BRAIN.md): product context, architecture, constraints, and decisions.
- [Development guide](docs/DEVELOPMENT.md): setup, API, tests, and troubleshooting.
- [Planning brain](docs/ROADMAP.md): current scope, prioritized improvements, and acceptance criteria.

## Run the demo

Prerequisite: Node.js 20.9+ (Node 22 recommended). Install dependencies with `npm install`, then run:

```powershell
npm run dev
```

Open http://localhost:3000. The development server binds to localhost. For a production-style demo, run `npm run build` followed by `npm start` without setting a private data file.

## Optional: review a local dataset

To use your own copy locally, place it at `data/service-usage.json`, then in PowerShell:

```powershell
$env:USAGE_DATA_FILE = 'data/service-usage.json'
npm run dev
```

Restart the server after changing the file or variable. The page displays **Local data · Private review** and the API serves the local values to the browser. Use this only on a trusted local machine; do not expose the development server or its API publicly. Production rejects `USAGE_DATA_FILE` and serves synthetic data only. When finished, remove the variable with `Remove-Item Env:USAGE_DATA_FILE` before running demo tests or a production build. If an explicitly configured file is missing or invalid, loading fails; it does not silently fall back to demo data. The local file, local-only test directory, and `.env` files are ignored by Git. Ignore rules do not remove files already committed to history.

## Verification

Run `npm test` for public tests using synthetic inputs, and `npm run build` for the production build. Local data-specific tests, if available in `private-tests`, are intentionally excluded from public source and can be run with the local file variable set: `npx tsx --test private-tests/*.test.ts`.

## Metrics and data decisions

- **Requests:** sum of reported daily requests.
- **Error rate:** `sum(errors) / sum(requests) × 100`, weighted by request count.
- **Observed cost:** sum of non-negative reported USD costs. Negative costs are flagged and excluded until confirmed as credits; other fields remain available.
- The latest seven days are derived from the file’s maximum date. The date filter supports any range within the data; the comparison uses the immediately preceding period of equal length. Period changes require full coverage in both windows. Incomplete daily fleet totals are chart gaps. The service search narrows the cards, while the service selector retains the full fleet list.
- Service labels are normalized for grouping. Identical repeated observations are deduplicated; conflicting observations sharing a date, service, and region are excluded and flagged. Missing observations are never filled with zero. Null latency remains a gap.
- Reported daily p95 latency is charted for the selected service. Daily percentiles are not averaged to produce a period p95.

The browser fetches `/api/usage`, optionally with `?service=...&start=YYYY-MM-DD&end=YYYY-MM-DD`. The route validates service and date filters and uses the shared metrics module; invalid filters return HTTP 400. The “Worth a look” callout selects the service with the largest supported absolute change in request-weighted error rate across complete comparison periods.

## Next improvement

Add an audited workflow for resolving data-quality exceptions, such as confirming a negative cost as a credit, then recompute only affected metrics.
