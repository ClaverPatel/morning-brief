import type { RawObservation } from "./usage";

// An original deterministic fixture. These labels and values are illustrative only.
export function createDemoData(): RawObservation[] {
  const services = ["atlas", "beacon", "cobalt", "delta", "ember", "flora", "grove", "harbor"];
  const rows: RawObservation[] = Array.from({ length: 30 }, (_, day) =>
    services.map((service, index) => {
      const requests = 10000 + index * 2300 + ((day * 173 + index * 91) % 900);
      return {
        date: `2025-01-${String(day + 1).padStart(2, "0")}`,
        service,
        region: "demo-region",
        requests,
        errors: Math.round(requests * (index === 0 && day >= 23 ? 0.035 : 0.004 + index * 0.0004)),
        p95_ms: 80 + index * 17 + (day % 9) * 3,
        cost_usd: Math.round((requests / 1200) * 100) / 100,
      };
    }),
  ).flat();

  // One exact repeat and one unreported latency, so the demo quality summary is not all zeros.
  const latencyGap = rows.find((row) => row.date === "2025-01-28" && row.service === "atlas");
  const repeated = rows.find((row) => row.date === "2025-01-12" && row.service === "beacon");
  if (latencyGap) latencyGap.p95_ms = null;
  if (repeated) rows.push({ ...repeated });
  return rows;
}
