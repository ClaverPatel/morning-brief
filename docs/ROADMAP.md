# Planning brain

This is a working plan, not a claim that future items have been approved or scheduled. Priorities describe a sensible order for improving the current vertical slice; update them as requirements change. No release, deployment, or submission is implied.

## Current baseline

The app has a synthetic-by-default dashboard, a validated usage API, service selection and search, a custom date range, three metrics, a computed change callout, service trends and table, coverage handling, and synthetic tests. Private data can be reviewed locally with an explicit environment variable. See [PROJECT_BRAIN.md](PROJECT_BRAIN.md) for decisions and limitations.

## Priority 1: strengthen correctness and test coverage

**Goal:** Make future changes safe to review and catch behavior regressions.

- Add API tests for invalid dates/services, incomplete periods, zero requests, and filtered response shape.
- Add browser tests for search, keyboard dropdown selection, date application/reset, error states, and a mobile viewport.
- Make the validation boundary more robust for malformed rows and invalid calendar dates, with tests for null/non-object records and unexpected field types.
- Clarify multi-region semantics before accepting more than one region per service/day; align expected coverage, aggregation, tables, and charts with the chosen model.

**Done when:** Tests cover the agreed edge cases, comparisons never appear for incomplete periods, and demo/private boundaries remain intact. A multi-region change must include explicit examples and no silent double counting.

## Priority 2: make data quality actionable

**Goal:** Help an operator understand and resolve exceptions without concealing uncertainty.

- Design a compact exception view with counts, affected service/date, and field-level impact.
- Explore an explicit credit/conflict resolution workflow with an audit trail. Decide persistence and authorization requirements before implementation.
- Keep the original input immutable and recompute only affected metrics after a confirmed decision.

**Done when:** Every resolution is attributable, reversible where appropriate, and reflected consistently in totals, coverage, charts, and the table. Until then, the existing conservative exclusions remain in effect.

## Priority 3: usability and maintainability

**Goal:** Keep the dashboard quick to understand as it grows.

- Validate contrast, focus order, screen-reader output, and keyboard operation with an accessibility review; retain the table as a chart alternative.
- Split the large dashboard component and consolidate layered CSS when making related UI changes, without altering behavior.
- Consider date presets or shareable filter state only if they reduce friction for the intended user.
- Recheck the dependency security posture and framework support before any public deployment.

**Done when:** Core tasks work at desktop and mobile widths, filter state is understandable, no critical accessibility issue remains, and documented commands match the actual project.

## Decision log

| Decision | Reason | Revisit when |
| --- | --- | --- |
| Default to labeled synthetic data | A clean public copy can run without exposing the supplied dataset. | The data owner supplies explicit distribution terms. |
| Require complete equal-length comparisons | Partial windows can mislead. | A defensible, explicitly labeled comparison method is agreed and tested. |
| Flag conflicting rows and negative costs | The correct interpretation is unknown. | An authorized, audited resolution process exists. |
| Use a lightweight single-repo app | Keeps review and local setup straightforward. | Product scope actually requires persistence, authentication, or external integration. |

## Planning template

For each new piece of work, record:

1. **Problem and user:** Who is blocked, and what decision or task becomes easier?
2. **Scope:** What changes, what stays unchanged, and which data source is used?
3. **Acceptance criteria:** Observable behavior, including empty/error states and accessibility.
4. **Data and privacy:** Metrics, coverage, and any exposure of local or public data.
5. **Verification:** Specific tests, build, and manual checks actually performed.
6. **Follow-up:** Remaining risks or decisions, without presenting proposed work as complete.
