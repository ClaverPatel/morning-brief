# Morning Brief: project brain

This is the starting point for people or coding agents working on Morning Brief. It records the product's current behavior and the constraints that should survive design or implementation changes. For commands and verification see [DEVELOPMENT.md](DEVELOPMENT.md); for future work see [ROADMAP.md](ROADMAP.md). The code is the source of truth when implementation and documentation disagree.

## Product intent

An operations lead needs a quick, evidence-backed view of service usage. The dashboard should answer: **what changed, which service merits inspection, and what evidence supports the comparison?** The experience favors an understandable light interface, prominent search and filters, a compact overview, service drill-down, and a readable table alongside charts.

The app is a small vertical slice, not a full observability platform. It has no authentication, database, external service API, or incident management. Avoid inventing incidents, service objectives, or causal explanations from usage data.

## Current capabilities

- Synthetic demo data by default; an explicitly configured file may be used in local development. The page labels the source.
- `GET /api/usage` returns normalized observations and computed summaries. It validates optional service and date filters.
- The latest seven calendar days in the available data are the default. A selected inclusive date range is compared against the immediately preceding period with the same number of days.
- Three headline metrics: request count, request-weighted error rate, and observed USD cost. Service selection and date range update the summary, trends, cards, and detail view.
- Service search narrows the visible cards and offers direct selection. The service dropdown retains the full list. The detail view includes daily error-rate and reported p95 charts and a table.
- A computed notable-change callout identifies the largest supported absolute change in error rate. A difference smaller than 0.005 percentage points is omitted because it rounds to zero at the displayed precision.
- Coverage warnings, chart gaps, loading/error states, keyboard support, and reduced-motion styling are part of the experience.

## Architecture map

```text
Synthetic demo data OR local JSON file (server only)
                      |
             lib/usage.ts
   validation -> normalization -> metrics
                      |
              GET /api/usage
                      |
         components/dashboard.tsx
  filters, cards, charts, table, quality notes
```

| Location | Responsibility |
| --- | --- |
| `app/page.tsx`, `app/layout.tsx` | App Router entry point and document shell |
| `app/api/usage/route.ts` | Parse and validate HTTP filters; return JSON or HTTP 400 |
| `lib/usage.ts` | Source loading, normalization, data-quality accounting, metrics and response types |
| `lib/demo-data.ts` | Deterministic, original synthetic fixture used by default |
| `components/dashboard.tsx` | Client fetching, filter state, accessible controls and visualizations |
| `app/globals.css` | Responsive light-theme styling and reduced-motion rules |
| `tests/usage.test.ts` | Public tests with synthetic values |
| `data/service-usage.json` | Optional local file; ignored by Git, never required for a public build |
| `private-tests/` | Optional ignored local checks; not part of public source |

## Metric and data invariants

| Item | Current rule |
| --- | --- |
| Requests | Sum valid, accepted request counts for the chosen service(s) and period. |
| Error rate | `sum(errors) / sum(requests) × 100`; it is request-weighted, not the mean of daily percentages. A zero denominator yields no rate. |
| Cost | Sum non-negative reported USD values. A negative cost is flagged and excluded from spend pending credit confirmation; its other valid fields remain usable. |
| Coverage | Expected observations are calendar days × selected services. Comparisons require complete coverage in both equal-length periods; incomplete totals are labeled. |
| Duplicates | Canonicalize service casing, group by date/service/region, retain one identical observation, and exclude the entire group when values conflict. |
| Missing observations | Leave absent or conflicting days missing; never fill with zero. A zero is a valid observed value. |
| Latency | Keep null p95 values as gaps. Show daily reported p95 only; do not average daily p95s into a period percentile. |

The raw local file is not edited. Source-row numbers, issue counts, and conflict information are recorded in the normalized result. The quality summary describes the full source, not only the active date window.

## Data and privacy boundary

The demo data is fictional and may be used for public code, tests, and examples. The supplied local file and its exact values/results remain private by project choice; `.gitignore` excludes the local file, `private-tests/`, and `.env*`. The application reads a local file only when `USAGE_DATA_FILE` is set. A configured private file is rejected when `NODE_ENV=production`. Local development binds to `127.0.0.1`; still avoid exposing or forwarding its API, because local mode returns real observations to the browser.

Do not put private input, exact private outputs, screenshots of them, credentials, or employer material in public source, documentation, or demo responses. Git ignore rules do not remove a file already committed to a repository or from an archive created outside Git.

## Known limitations

- Coverage is modeled as one observation per service per day. Grouping includes region, but the detail/card calculations and expected counts are not a complete multi-region aggregation model. Revisit the model before using datasets with multiple regions for one service/day.
- Input is loaded and normalized when the server module initializes; restart the server after changing a local file or environment variable.
- Public tests exercise synthetic data handling and comparison logic. Browser and API smoke checks are currently manual; they are not a full automated end-to-end suite.
- The data-quality counts cover the full loaded source. The API returns all accepted observations for the selected service, while the selected-period trend and headline metrics use the requested dates; the client restricts the detail table to the chosen dates.
- The app is intentionally unauthenticated and has no persistent workflow for confirming credits or resolving conflicting observations.

## Decisions to preserve

1. **Evidence before conclusions.** A usage increase is neutral unless another measure supports a stronger claim.
2. **Comparability over forced deltas.** Do not display a period change when either side lacks full coverage.
3. **Separate demo from private review.** A clean public copy must work without private data, and production must never load the local file.
4. **Keep it inspectable.** Make the data path, formulas, caveats, and underlying values available to a reviewer.
5. **No external publication by default.** A public repository, deployment, or submission is a separate user decision.

When changing a decision, update this document, the developer guide, and relevant tests in the same work.
