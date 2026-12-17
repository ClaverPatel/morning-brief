# Development guide

## Prerequisites and setup

- Node.js 20.9 or newer; Node 22 is recommended.
- npm and the checked-in `package-lock.json`.

From the project root:

```powershell
npm ci
npm run dev
```

Open http://localhost:3000. The development server listens on `127.0.0.1`. The initial view uses synthetic data and labels it as such. `npm install` can be used instead when intentionally updating dependencies.

## Local private review

Place a compatible JSON array at `data/service-usage.json` or use another local path. In the same PowerShell session:

```powershell
$env:USAGE_DATA_FILE = 'data/service-usage.json'
npm run dev
```

Restart the server if the file or environment variable changes. The input and exact results must stay local. The API serves the selected local observations, so do not forward or publish the local server. The project rejects `USAGE_DATA_FILE` in production mode rather than silently falling back to demo data. A missing or invalid configured file fails to load.

Before switching back to demo mode, public tests, or a production build, stop the server and run:

```powershell
Remove-Item Env:USAGE_DATA_FILE -ErrorAction SilentlyContinue
```

`.gitignore` excludes the default private file, local tests, and environment files. For another local path, ensure that path is not included in any repository or archive.

## Commands

| Command | Purpose |
| --- | --- |
| `npm run dev` | Run the local development server |
| `npm test` | Run public synthetic-data tests |
| `npm run build` | Type-check and create the production build with demo data |
| `npm start` | Serve the previously built production app |
| `npm audit` | Check the installed dependency tree against npm advisories |
| `npx tsx --test private-tests/*.test.ts` | Run optional local-only tests with `USAGE_DATA_FILE` configured |

There is no separate lint script or automated browser test suite in the current project.

## API contract

`GET /api/usage` returns JSON containing `dataSource`, `services`, `selection`, normalized `observations`, source and comparison ranges, headline `metrics`, daily `trend`, selected-service `details`, `serviceCards`, `worthALook`, and `quality`. Details are null for the all-services view. The response includes accepted observations across the available source range for the selection, not only the chosen period.

Parameters:

- `service`: optional; trimmed and matched case-insensitively against the normalized service list. An unknown service returns HTTP 400 with available service labels. An omitted or blank service selects all services.
- `start` and `end`: optional as a pair, inclusive, formatted `YYYY-MM-DD`. They must be real dates within the available source range with `start <= end`. Invalid or incomplete ranges return HTTP 400.

Example using the synthetic fixture:

```text
GET /api/usage?service=atlas&start=2025-01-15&end=2025-01-21
```

The default comparison uses the latest seven days found in the data. For a custom range, the prior comparison has equal length. Complete coverage is required on both sides before changes are shown. Check `coverage`, `previousCoverage`, and `comparisonSafe`; do not infer completeness from a non-null total.

## Manual smoke checklist

Use demo data for shareable screenshots and public checks.

1. Open the page. Confirm the source label, latest-period dates, and all three metrics appear.
2. Search for a demo service and select it. Check that the service dropdown, metrics, charts, and table match. Select a second service and reset to all services.
3. Choose a different valid date range and apply it. Confirm the displayed dates, metrics, and details change together. Choose a range whose preceding comparison is unavailable and confirm the insufficient-data state.
4. Open the service dropdown with keyboard, navigate with arrows, select with Enter, and close with Escape. Check visible focus.
5. Check a narrow mobile viewport, the search results, the dropdown, and horizontal scrolling in the table. Confirm there is no page-level horizontal overflow.
6. Request an unknown service and a reversed or incomplete date range; each should return HTTP 400. Review the browser console for errors.

## Common issues

- **Local values appear when expecting demo:** stop the server, remove `USAGE_DATA_FILE` from the current shell, and restart it.
- **Production build rejects local data:** unset `USAGE_DATA_FILE`; production is intentionally demo-only.
- **Data changes do not appear:** restart the server; source normalization happens at module initialization.
- **Port already in use:** stop only the server you own or choose another local port, for example `npm run dev -- -p 3100`.
- **Hydration warning from extension-added body attributes:** the root body has a narrowly scoped suppression. Investigate other hydration differences rather than expanding it indiscriminately.

## Working agreements

Keep the server/client boundary clear: the client should fetch the API and import only shared types. Add focused tests for metric or validation changes, and manually verify visual changes in desktop and mobile. Consult the installed Next.js documentation referenced by `AGENTS.md` before changing framework code. Do not publish or deploy as part of routine development without an explicit request.
