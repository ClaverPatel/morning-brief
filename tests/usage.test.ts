import assert from "node:assert/strict";
import test from "node:test";
import { buildUsagePayload, normalizeUsage, type RawObservation } from "../lib/usage";

test("normalization preserves zero, flags conflicting rows and excludes negative spend only", () => {
  const row: RawObservation = { date: "2025-02-01", service: "Example", region: "test", requests: 0, errors: 0, p95_ms: null, cost_usd: -5 };
  const conflict: RawObservation = { ...row, date: "2025-02-02", service: "example", requests: 10, errors: 1, cost_usd: 3 };
  const result = normalizeUsage([row, { ...row }, conflict, { ...conflict, requests: 11 }]);
  assert.equal(result.quality.exactDuplicatesRemoved, 1);
  assert.equal(result.quality.conflictingRowsExcluded, 2);
  assert.equal(result.quality.normalizedServiceLabels.length, 2);
  assert.equal(result.observations[0].requests, 0);
  assert.equal(result.observations[0].p95_ms, null);
  assert.equal(result.observations[0].costEligible, false);
  assert.equal(result.quality.conflicts[0].date, "2025-02-02");
});

test("demo summary compares complete periods using request-weighted error rates", () => {
  const payload = buildUsagePayload("atlas");
  assert.equal(payload.dataSource, "demo");
  assert.equal(payload.observations.length, 30);
  const sumRate = (start: string, end: string) => {
    const rows = payload.observations.filter((row) => row.date >= start && row.date <= end);
    return 100 * rows.reduce((sum, row) => sum + row.errors, 0) / rows.reduce((sum, row) => sum + row.requests, 0);
  };
  assert.ok(Math.abs(payload.metrics.errorRate.value! - sumRate(payload.dateRange.start, payload.dateRange.end)) < 1e-12);
  assert.ok(Math.abs(payload.metrics.errorRate.previousValue! - sumRate(payload.comparisonRange.start, payload.comparisonRange.end)) < 1e-12);
  assert.equal(payload.metrics.errorRate.comparisonSafe, true);
  assert.equal(payload.worthALook?.service, "atlas");
  assert.equal(payload.quality.exactDuplicatesRemoved, 1);
  assert.equal(payload.quality.nullLatencyValues.length, 1);
  assert.equal(payload.quality.nullLatencyValues[0].date, "2025-01-28");
  assert.equal(payload.quality.nullLatencyValues[0].service, "atlas");
  assert.equal(payload.details?.find((row) => row.date === "2025-01-28")?.p95Ms, null);
});

test("date filters change the full summary and refuse incomplete comparisons", () => {
  const recent = buildUsagePayload("atlas", { start: "2025-01-24", end: "2025-01-30" });
  const earlier = buildUsagePayload("atlas", { start: "2025-01-01", end: "2025-01-03" });
  assert.equal(recent.dateRange.days, 7);
  assert.equal(earlier.dateRange.days, 3);
  assert.equal(earlier.trend.length, 3);
  assert.equal(earlier.comparisonRange.start, "2024-12-29");
  assert.equal(earlier.metrics.requests.coverage.observed, 3);
  assert.equal(earlier.metrics.requests.comparisonSafe, false);
  assert.equal(earlier.metrics.requests.change, null);
  assert.notEqual(earlier.metrics.requests.value, recent.metrics.requests.value);
  assert.equal(earlier.serviceCards[0].dailyRequests.length, 3);
});
