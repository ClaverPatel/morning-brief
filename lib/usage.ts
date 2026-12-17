import { readFileSync } from "node:fs";
import { createDemoData } from "./demo-data";

export type RawObservation = {
  date: string;
  service: string;
  region: string;
  requests: number;
  errors: number;
  p95_ms: number | null;
  cost_usd: number;
};

export type Observation = RawObservation & {
  service: string;
  sourceIndex: number;
  latencyMissing: boolean;
  costEligible: boolean;
};

export type Coverage = {
  observed: number;
  expected: number;
  complete: boolean;
};

export type Metric = {
  value: number | null;
  coverage: Coverage;
  previousValue: number | null;
  previousCoverage: Coverage;
  change: number | null;
  comparisonSafe: boolean;
};

type Candidate = Observation;

type Conflict = {
  date: string;
  service: string;
  region: string;
  sourceRows: number[];
};

export type DataQuality = {
  sourceRows: number;
  acceptedRows: number;
  invalidRowsExcluded: number;
  exactDuplicatesRemoved: number;
  conflictingRowsExcluded: number;
  normalizedServiceLabels: Array<{ from: string; to: string; sourceRow: number }>;
  conflicts: Conflict[];
  negativeCostsExcludedFromSpend: Array<{ date: string; service: string; sourceRow: number }>;
  nullLatencyValues: Array<{ date: string; service: string; sourceRow: number }>;
};

type NormalizedUsage = {
  observations: Observation[];
  services: string[];
  dates: string[];
  quality: DataQuality;
};

export type DailyAggregate = {
  date: string;
  requests: number | null;
  errors: number | null;
  errorRate: number | null;
  cost: number | null;
  coverage: Coverage;
};

export type ServiceDetailRow = DailyAggregate & {
  p95Ms: number | null;
  state: "reported" | "missing" | "conflict";
};

export type ServiceCard = {
  service: string;
  latestRequests: Metric;
  dailyRequests: Array<{ date: string; value: number | null }>;
};

export type UsagePayload = {
  dataSource: "demo" | "local";
  services: string[];
  selection: string | null;
  observations: Observation[];
  sourceRange: { start: string; end: string; days: number };
  dateRange: { start: string; end: string; days: number };
  comparisonRange: { start: string; end: string; days: number };
  metrics: {
    requests: Metric;
    errorRate: Metric;
    cost: Metric;
  };
  trend: DailyAggregate[];
  details: ServiceDetailRow[] | null;
  serviceCards: ServiceCard[];
  worthALook: {
    service: string;
    previousRate: number;
    currentRate: number;
    changePp: number;
    period: { current: string; previous: string };
  } | null;
  quality: DataQuality;
};

const localFile = process.env.USAGE_DATA_FILE;
if (localFile && process.env.NODE_ENV === "production") {
  throw new Error("USAGE_DATA_FILE is for local development only. Production must use demo data.");
}
const sourceKind = localFile ? "local" : "demo";
const rawData: RawObservation[] = localFile ? JSON.parse(readFileSync(localFile, "utf8")) : createDemoData();
if (!Array.isArray(rawData)) throw new Error("Usage data must be a JSON array.");
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

export function canonicalService(value: string): string {
  return value.trim().toLowerCase();
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function isValidRawObservation(row: RawObservation): boolean {
  return (
    ISO_DATE.test(row.date) &&
    Boolean(row.service?.trim()) &&
    Boolean(row.region?.trim()) &&
    isFiniteNumber(row.requests) &&
    row.requests >= 0 &&
    isFiniteNumber(row.errors) &&
    row.errors >= 0 &&
    row.errors <= row.requests &&
    (row.p95_ms === null || (isFiniteNumber(row.p95_ms) && row.p95_ms >= 0)) &&
    isFiniteNumber(row.cost_usd)
  );
}

function sameRawObservation(a: Candidate, b: Candidate): boolean {
  return (
    a.date === b.date &&
    a.service === b.service &&
    a.region === b.region &&
    a.requests === b.requests &&
    a.errors === b.errors &&
    a.p95_ms === b.p95_ms &&
    a.cost_usd === b.cost_usd
  );
}

function dateSequence(start: string, end: string): string[] {
  const result: string[] = [];
  const cursor = new Date(`${start}T00:00:00Z`);
  const last = new Date(`${end}T00:00:00Z`);
  while (cursor <= last) {
    result.push(cursor.toISOString().slice(0, 10));
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }
  return result;
}

function offsetDate(date: string, days: number): string {
  const value = new Date(`${date}T00:00:00Z`);
  value.setUTCDate(value.getUTCDate() + days);
  return value.toISOString().slice(0, 10);
}

export function normalizeUsage(input: RawObservation[] = rawData): NormalizedUsage {
  const candidates: Candidate[] = [];
  const quality: DataQuality = {
    sourceRows: input.length,
    acceptedRows: 0,
    invalidRowsExcluded: 0,
    exactDuplicatesRemoved: 0,
    conflictingRowsExcluded: 0,
    normalizedServiceLabels: [],
    conflicts: [],
    negativeCostsExcludedFromSpend: [],
    nullLatencyValues: [],
  };

  input.forEach((row, sourceIndex) => {
    if (!isValidRawObservation(row)) {
      quality.invalidRowsExcluded += 1;
      return;
    }

    const service = canonicalService(row.service);
    if (service !== row.service) {
      quality.normalizedServiceLabels.push({ from: row.service, to: service, sourceRow: sourceIndex + 1 });
    }

    candidates.push({
      ...row,
      service,
      sourceIndex: sourceIndex + 1,
      latencyMissing: row.p95_ms === null,
      costEligible: row.cost_usd >= 0,
    });
  });

  const grouped = new Map<string, Candidate[]>();
  for (const candidate of candidates) {
    const key = `${candidate.date}|${candidate.service}|${candidate.region}`;
    grouped.set(key, [...(grouped.get(key) ?? []), candidate]);
  }

  const observations: Observation[] = [];
  for (const group of grouped.values()) {
    if (group.length === 1) {
      observations.push(group[0]);
      continue;
    }

    if (group.every((item) => sameRawObservation(group[0], item))) {
      observations.push(group[0]);
      quality.exactDuplicatesRemoved += group.length - 1;
      continue;
    }

    quality.conflictingRowsExcluded += group.length;
    quality.conflicts.push({
      date: group[0].date,
      service: group[0].service,
      region: group[0].region,
      sourceRows: group.map((item) => item.sourceIndex),
    });
  }

  for (const observation of observations) {
    if (!observation.costEligible) {
      quality.negativeCostsExcludedFromSpend.push({
        date: observation.date,
        service: observation.service,
        sourceRow: observation.sourceIndex,
      });
    }
    if (observation.latencyMissing) {
      quality.nullLatencyValues.push({
        date: observation.date,
        service: observation.service,
        sourceRow: observation.sourceIndex,
      });
    }
  }

  quality.acceptedRows = observations.length;
  const services = [...new Set(candidates.map((item) => item.service))].sort();
  const observedDates = [...new Set(candidates.map((item) => item.date))].sort();
  const dates = observedDates.length ? dateSequence(observedDates[0], observedDates[observedDates.length - 1]) : [];
  return { observations, services, dates, quality };
}

const normalized = normalizeUsage();

export function getServices(): string[] {
  return normalized.services;
}

export function resolveServiceFilter(value: string | null): string | null {
  if (value === null || value.trim() === "") return null;
  const normalizedValue = canonicalService(value);
  return normalized.services.includes(normalizedValue) ? normalizedValue : null;
}

function coverage(observed: number, expected: number): Coverage {
  return { observed, expected, complete: observed === expected };
}

function inRange(item: Observation, start: string, end: string, service: string | null): boolean {
  return item.date >= start && item.date <= end && (service === null || item.service === service);
}

function aggregateMetric(
  observations: Observation[],
  expected: number,
  kind: "requests" | "errorRate" | "cost",
): { value: number | null; coverage: Coverage } {
  if (kind === "requests") {
    return {
      value: observations.length ? observations.reduce((sum, item) => sum + item.requests, 0) : null,
      coverage: coverage(observations.length, expected),
    };
  }

  if (kind === "errorRate") {
    const requests = observations.reduce((sum, item) => sum + item.requests, 0);
    const errors = observations.reduce((sum, item) => sum + item.errors, 0);
    return {
      value: requests ? (errors / requests) * 100 : null,
      coverage: coverage(observations.length, expected),
    };
  }

  const costRows = observations.filter((item) => item.costEligible);
  return {
    value: costRows.length ? costRows.reduce((sum, item) => sum + item.cost_usd, 0) : null,
    coverage: coverage(costRows.length, expected),
  };
}

function buildMetric(
  current: Observation[],
  previous: Observation[],
  expected: number,
  kind: "requests" | "errorRate" | "cost",
): Metric {
  const currentMetric = aggregateMetric(current, expected, kind);
  const previousMetric = aggregateMetric(previous, expected, kind);
  const comparisonSafe = currentMetric.coverage.complete && previousMetric.coverage.complete;
  return {
    value: currentMetric.value,
    coverage: currentMetric.coverage,
    previousValue: previousMetric.value,
    previousCoverage: previousMetric.coverage,
    change:
      comparisonSafe && currentMetric.value !== null && previousMetric.value !== null
        ? currentMetric.value - previousMetric.value
        : null,
    comparisonSafe,
  };
}

function buildDailyAggregate(
  dates: string[],
  observations: Observation[],
  selectedService: string | null,
): DailyAggregate[] {
  const expected = selectedService ? 1 : normalized.services.length;
  return dates.map((date) => {
    const values = observations.filter((item) => item.date === date);
    const requests = values.reduce((sum, item) => sum + item.requests, 0);
    const errors = values.reduce((sum, item) => sum + item.errors, 0);
    const costs = values.filter((item) => item.costEligible);
    return {
      date,
      requests: values.length ? requests : null,
      errors: values.length ? errors : null,
      errorRate: requests ? (errors / requests) * 100 : null,
      cost: costs.length ? costs.reduce((sum, item) => sum + item.cost_usd, 0) : null,
      coverage: coverage(values.length, expected),
    };
  });
}

function serviceDetail(service: string, dates: string[]): ServiceDetailRow[] {
  const observations = normalized.observations.filter((item) => item.service === service);
  const conflictDates = new Set(
    normalized.quality.conflicts.filter((item) => item.service === service).map((item) => item.date),
  );
  return dates.map((date) => {
    const item = observations.find((observation) => observation.date === date);
    if (!item) {
      return {
        date,
        requests: null,
        errors: null,
        errorRate: null,
        cost: null,
        p95Ms: null,
        coverage: coverage(0, 1),
        state: conflictDates.has(date) ? "conflict" : "missing",
      };
    }
    return {
      date,
      requests: item.requests,
      errors: item.errors,
      errorRate: item.requests ? (item.errors / item.requests) * 100 : null,
      cost: item.costEligible ? item.cost_usd : null,
      p95Ms: item.p95_ms,
      coverage: coverage(1, 1),
      state: "reported",
    };
  });
}

function buildServiceCards(latestStart: string, latestEnd: string, previousStart: string, previousEnd: string): ServiceCard[] {
  const days = dateSequence(latestStart, latestEnd).length;
  return normalized.services.map((service) => {
    const current = normalized.observations.filter((item) => inRange(item, latestStart, latestEnd, service));
    const previous = normalized.observations.filter((item) => inRange(item, previousStart, previousEnd, service));
    return {
      service,
      latestRequests: buildMetric(current, previous, days, "requests"),
      dailyRequests: dateSequence(latestStart, latestEnd).map((date) => ({
        date,
        value: current.find((item) => item.date === date)?.requests ?? null,
      })),
    };
  });
}

function buildWorthALook(latestStart: string, latestEnd: string, previousStart: string, previousEnd: string) {
  const days = dateSequence(latestStart, latestEnd).length;
  const candidates = normalized.services
    .map((service) => {
      const current = normalized.observations.filter((item) => inRange(item, latestStart, latestEnd, service));
      const previous = normalized.observations.filter((item) => inRange(item, previousStart, previousEnd, service));
      const metric = buildMetric(current, previous, days, "errorRate");
      return { service, metric };
    })
    .filter(
      (item): item is { service: string; metric: Metric & { value: number; previousValue: number; change: number } } =>
        item.metric.comparisonSafe &&
        item.metric.value !== null &&
        item.metric.previousValue !== null &&
        item.metric.change !== null,
    )
    .sort((a, b) => Math.abs(b.metric.change) - Math.abs(a.metric.change));

  const candidate = candidates[0];
  // Suppress an alert when the change rounds to zero at the displayed precision.
  if (!candidate || Math.abs(candidate.metric.change) < 0.005) return null;
  return {
    service: candidate.service,
    previousRate: candidate.metric.previousValue,
    currentRate: candidate.metric.value,
    changePp: candidate.metric.change,
    period: { current: `${latestStart} to ${latestEnd}`, previous: `${previousStart} to ${previousEnd}` },
  };
}

export function buildUsagePayload(selection: string | null = null, range?: { start: string; end: string }): UsagePayload {
  if (!normalized.dates.length) {
    throw new Error("No valid dated observations are available.");
  }
  const end = range?.end ?? normalized.dates.at(-1)!;
  const start = range?.start ?? offsetDate(end, -6);
  const days = dateSequence(start, end).length;
  const comparisonEnd = offsetDate(start, -1);
  const comparisonStart = offsetDate(comparisonEnd, -(days - 1));
  const expected = days * (selection ? 1 : normalized.services.length);
  const current = normalized.observations.filter((item) => inRange(item, start, end, selection));
  const previous = normalized.observations.filter((item) => inRange(item, comparisonStart, comparisonEnd, selection));
  const allSelected = normalized.observations.filter((item) => selection === null || item.service === selection);

  return {
    dataSource: sourceKind,
    services: normalized.services,
    selection,
    observations: allSelected,
    sourceRange: { start: normalized.dates[0], end: normalized.dates.at(-1)!, days: normalized.dates.length },
    dateRange: { start, end, days },
    comparisonRange: { start: comparisonStart, end: comparisonEnd, days },
    metrics: {
      requests: buildMetric(current, previous, expected, "requests"),
      errorRate: buildMetric(current, previous, expected, "errorRate"),
      cost: buildMetric(current, previous, expected, "cost"),
    },
    trend: buildDailyAggregate(dateSequence(start, end), allSelected, selection),
    details: selection ? serviceDetail(selection, normalized.dates) : null,
    serviceCards: buildServiceCards(start, end, comparisonStart, comparisonEnd),
    worthALook: buildWorthALook(start, end, comparisonStart, comparisonEnd),
    quality: normalized.quality,
  };
}

export const usageDefinitions = {
  errorRate: "sum(errors) / sum(requests) × 100",
  requests: "sum(reported daily requests)",
  cost: "sum(reported non-negative cost_usd); negative values are excluded pending credit confirmation",
};
