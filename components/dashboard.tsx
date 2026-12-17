"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { DailyAggregate, Metric, ServiceCard, UsagePayload } from "../lib/usage";

type Point = { date: string; value: number | null };

function ServiceSelect({ services, value, onChange }: { services: string[]; value: string | null; onChange: (value: string | null) => void }) {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const trigger = useRef<HTMLButtonElement>(null);
  const options = useRef<Array<HTMLLIElement | null>>([]);
  const values = ["", ...services];
  const show = (index: number) => { setActive(index); setOpen(true); requestAnimationFrame(() => options.current[index]?.focus()); };
  const choose = (index: number) => { onChange(values[index] || null); setOpen(false); requestAnimationFrame(() => trigger.current?.focus()); };
  return (
    <div className="service-select" onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false); }}>
      <button ref={trigger} id="service-filter" className="select-trigger" type="button" aria-haspopup="listbox" aria-expanded={open} aria-labelledby="service-label service-filter" onClick={() => open ? setOpen(false) : show(Math.max(0, values.indexOf(value ?? "")))} onKeyDown={(event) => { if (!open && (event.key === "ArrowDown" || event.key === "ArrowUp")) { event.preventDefault(); show(Math.max(0, values.indexOf(value ?? ""))); } }}>
        <span>{value ?? "All services"}</span><span className={`select-chevron ${open ? "up" : ""}`} aria-hidden="true" />
      </button>
      {open && <ul className="select-menu" role="listbox" aria-labelledby="service-label" onKeyDown={(event) => {
        if (event.key === "Escape") { event.preventDefault(); setOpen(false); trigger.current?.focus(); return; }
        if (event.key === "Enter" || event.key === " ") { event.preventDefault(); choose(active); return; }
        let next = active;
        if (event.key === "ArrowDown") next = Math.min(active + 1, values.length - 1);
        else if (event.key === "ArrowUp") next = Math.max(active - 1, 0);
        else if (event.key === "Home") next = 0;
        else if (event.key === "End") next = values.length - 1;
        else return;
        event.preventDefault(); setActive(next); options.current[next]?.focus();
      }}>
        {values.map((item, index) => <li key={item} ref={(element) => { options.current[index] = element; }} role="option" aria-selected={(value ?? "") === item} tabIndex={index === active ? 0 : -1} onFocus={() => setActive(index)} onClick={() => choose(index)}><span>{item || "All services"}</span>{(value ?? "") === item && <span aria-hidden="true">✓</span>}</li>)}
      </ul>}
    </div>
  );
}

const number = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 });
const decimal = new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 });
const rateDetail = new Intl.NumberFormat("en-US", { maximumFractionDigits: 6 });
const money = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 2 });

function dateLabel(value: string, compact = false) {
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: compact ? undefined : "numeric",
    timeZone: "UTC",
  }).format(new Date(`${value}T00:00:00Z`));
}

function rangeLabel(start: string, end: string) {
  return `${dateLabel(start)} – ${dateLabel(end)}`;
}

function coverageLabel(metric: Metric) {
  if (!metric.coverage.complete) return `${metric.coverage.observed}/${metric.coverage.expected} current`;
  if (!metric.previousCoverage.complete) return `Prior: ${metric.previousCoverage.observed}/${metric.previousCoverage.expected}`;
  return "Complete coverage";
}

function signed(value: number, suffix = "") {
  if (suffix === " pp" && value !== 0 && Math.abs(value) < 0.005) return `${value > 0 ? "+" : "−"}<0.01 pp`;
  return `${value > 0 ? "+" : ""}${decimal.format(value)}${suffix}`;
}

function formatMetric(kind: "requests" | "errorRate" | "cost", value: number | null) {
  if (value === null) return "—";
  if (kind === "requests") return number.format(value);
  if (kind === "errorRate") return `${decimal.format(value)}%`;
  return money.format(value);
}

function MiniSparkline({ points, label = "Request trend for the selected period" }: { points: Point[]; label?: string }) {
  const values = points.map((point) => point.value).filter((value): value is number => value !== null);
  if (!values.length) return <span className="mini-empty">No reported values</span>;
  const minimum = Math.min(...values);
  const maximum = Math.max(...values);
  const amplitude = maximum - minimum || 1;
  const segments: string[][] = [];
  let segment: string[] = [];
  points.forEach((point, index) => {
      if (point.value === null) {
        if (segment.length) segments.push(segment);
        segment = [];
        return;
      }
      const x = (index / Math.max(points.length - 1, 1)) * 100;
      const y = 32 - ((point.value - minimum) / amplitude) * 28;
      segment.push(`${x},${y}`);
    });
  if (segment.length) segments.push(segment);

  return (
    <svg className="sparkline" viewBox="0 0 100 36" aria-label={label} role="img">
      {segments.map((coordinates, index) => <polyline key={index} points={coordinates.join(" ")} fill="none" stroke="currentColor" strokeWidth="2.5" vectorEffect="non-scaling-stroke" />)}
    </svg>
  );
}

function DetailChart({
  title,
  points,
  unit,
  format,
}: {
  title: string;
  points: Point[];
  unit: string;
  format: (value: number) => string;
}) {
  const [active, setActive] = useState<number | null>(null);
  const reported = points.map((point) => point.value).filter((value): value is number => value !== null);
  if (!reported.length) {
    return (
      <section className="chart-card">
        <div className="chart-heading"><h3>{title}</h3></div>
        <p className="no-data">No reported values in this range.</p>
      </section>
    );
  }

  const minimum = Math.min(...reported);
  const maximum = Math.max(...reported);
  const range = maximum - minimum || Math.max(maximum * 0.1, 1);
  const x = (index: number) => 34 + (index / Math.max(points.length - 1, 1)) * 330;
  const y = (value: number) => 118 - ((value - minimum) / range) * 92;
  const segments: string[][] = [];
  let segment: string[] = [];
  points.forEach((point, index) => {
    if (point.value === null) {
      if (segment.length) segments.push(segment);
      segment = [];
    } else {
      segment.push(`${x(index)},${y(point.value)}`);
    }
  });
  if (segment.length) segments.push(segment);
  const chosen = active === null ? null : points[active];

  return (
    <section className="chart-card">
      <div className="chart-heading">
        <div>
          <h3>{title}</h3>
          <p>Reported daily values · missing values remain gaps</p>
        </div>
        <span className="axis-unit">{unit}</span>
      </div>
      <svg className="detail-chart" viewBox="0 0 400 150" role="img" aria-label={`${title}. Focus a plotted point for its exact value.`}>
        <line x1="34" x2="364" y1="26" y2="26" className="chart-grid" />
        <line x1="34" x2="364" y1="72" y2="72" className="chart-grid" />
        <line x1="34" x2="364" y1="118" y2="118" className="chart-grid" />
        <text x="0" y="30" className="chart-axis">{format(maximum)}</text>
        <text x="0" y="122" className="chart-axis">{format(minimum)}</text>
        {segments.map((pointsInSegment, index) => (
          <polyline key={index} points={pointsInSegment.join(" ")} fill="none" className="detail-line" vectorEffect="non-scaling-stroke" />
        ))}
        {points.map((point, index) =>
          point.value === null ? null : (
            <circle
              key={point.date}
              className="chart-point"
              cx={x(index)}
              cy={y(point.value)}
              r="4.5"
              tabIndex={0}
              aria-label={`${dateLabel(point.date)}: ${format(point.value)} ${unit}`}
              onMouseEnter={() => setActive(index)}
              onFocus={() => setActive(index)}
              onMouseLeave={() => setActive(null)}
              onBlur={() => setActive(null)}
            />
          ),
        )}
        <text x="34" y="142" className="chart-axis">{dateLabel(points[0].date, true)}</text>
        <text x="300" y="142" className="chart-axis">{dateLabel(points.at(-1)!.date, true)}</text>
      </svg>
      <p className="chart-readout" aria-live="polite">
        {chosen?.value !== null && chosen ? `${dateLabel(chosen.date)} · ${format(chosen.value)} ${unit}` : "Hover or focus a point for the exact reported value."}
      </p>
    </section>
  );
}

function MetricIcon({ kind }: { kind: "requests" | "errorRate" | "cost" }) {
  return <span className={`metric-icon ${kind}`} aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">{kind === "requests" ? <><path d="M4 16h4l3-8 3 11 2-6h4" /><path d="M4 5h16v14H4z" opacity=".35" /></> : kind === "errorRate" ? <><circle cx="12" cy="12" r="8" /><path d="M12 7.5v5m0 3.2h.01" /></> : <><path d="M4 7.5h16v11H4zM4 10h16" /><path d="M15 14h2" /></>}</svg></span>;
}

function KpiCard({ kind, title, metric, formula, days, trend }: { kind: "requests" | "errorRate" | "cost"; title: string; metric: Metric; formula: string; days: number; trend?: Point[] }) {
  const change = metric.change;
  const delta =
    change === null
      ? "Not enough like-for-like data"
      : kind === "errorRate"
        ? `${signed(change, " pp")} vs previous ${days} days`
        : kind === "cost"
          ? `${change > 0 ? "+" : ""}${money.format(change)} vs previous ${days} days`
          : `${change > 0 ? "+" : ""}${number.format(change)} vs previous ${days} days`;
  return (
    <article className={`kpi-card metric-${kind}`}>
      <div className="metric-top"><MetricIcon kind={kind} /><span className={metric.coverage.complete && metric.previousCoverage.complete ? "coverage" : "coverage warning"}>{coverageLabel(metric)}</span></div>
      <div className="kpi-meta"><span>{title}</span></div>
      <strong>{formatMetric(kind, metric.value)}</strong>
      <p className={change === null ? "delta muted" : "delta"}>{delta}</p>
      <div className="metric-bottom"><small>{formula}</small>{trend && <MiniSparkline points={trend} label={`${title} trend for the selected period`} />}</div>
    </article>
  );
}

function ServiceButton({ card, active, onChoose, days }: { card: ServiceCard; active: boolean; onChoose: (service: string) => void; days: number }) {
  const metric = card.latestRequests;
  return (
    <button className={`service-card ${active ? "selected" : ""}`} type="button" onClick={() => onChoose(card.service)} aria-pressed={active}>
      <span className="service-card-top"><span className="service-identity"><span className="service-avatar" aria-hidden="true">{card.service.slice(0, 1).toUpperCase()}</span><span>{card.service}</span></span><span className="arrow" aria-hidden="true">↗</span></span>
      <strong>{formatMetric("requests", metric.value)}</strong>
      <span className="service-unit">requests</span>
      <span className={metric.change === null ? "service-delta muted" : "service-delta"}>
        {metric.change === null ? "Not enough comparable data" : `${signed(metric.change)} vs previous ${days} days`}
      </span>
      <MiniSparkline points={card.dailyRequests} />
    </button>
  );
}

function AggregateTrend({ trend }: { trend: DailyAggregate[] }) {
  return <DetailChart title="Daily fleet requests" points={trend.map((day) => ({ date: day.date, value: day.coverage.complete ? day.requests : null }))} unit="requests" format={(value) => number.format(value)} />;
}

function DetailTable({ data }: { data: NonNullable<UsagePayload["details"]> }) {
  return (
    <section className="table-card" aria-labelledby="reported-values-title">
      <div className="section-title"><div><p className="eyebrow">Source values</p><h2 id="reported-values-title">Daily reported observations</h2></div><span>{data.length} days</span></div>
      <div className="table-scroll">
        <table>
          <thead><tr><th>Date</th><th>Requests</th><th>Errors</th><th>Error rate</th><th>p95 latency</th><th>Cost</th><th>Status</th></tr></thead>
          <tbody>
            {data.map((row) => (
              <tr key={row.date} className={row.state === "reported" ? "" : "row-warning"}>
                <td>{dateLabel(row.date)}</td>
                <td>{row.requests === null ? "—" : number.format(row.requests)}</td>
                <td>{row.errors === null ? "—" : number.format(row.errors)}</td>
                <td>{row.errorRate === null ? "—" : `${decimal.format(row.errorRate)}%`}</td>
                <td>{row.p95Ms === null ? "—" : `${number.format(row.p95Ms)} ms`}</td>
                <td>{row.cost === null ? "—" : money.format(row.cost)}</td>
                <td><span className={`status ${row.state === "reported" && row.cost === null ? "missing" : row.state}`}>{row.state === "reported" ? (row.cost === null ? "Negative cost excluded" : "Reported") : row.state === "conflict" ? "Conflicting rows" : "Missing"}</span></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

export function Dashboard() {
  const [selected, setSelected] = useState<string | null>(null);
  const [data, setData] = useState<UsagePayload | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [retry, setRetry] = useState(0);
  const [range, setRange] = useState<{ start: string; end: string } | null>(null);
  const [draftStart, setDraftStart] = useState("");
  const [draftEnd, setDraftEnd] = useState("");
  const [dateError, setDateError] = useState("");
  const [search, setSearch] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    const params = new URLSearchParams();
    if (selected) params.set("service", selected);
    if (range) { params.set("start", range.start); params.set("end", range.end); }
    fetch(`/api/usage?${params}`, { signal: controller.signal })
      .then(async (response) => {
        const body = await response.json();
        if (!response.ok) throw new Error(body.error ?? "The usage data could not be loaded.");
        return body as UsagePayload;
      })
      .then((response) => {
        setData(response);
        if (!range) { setDraftStart(response.dateRange.start); setDraftEnd(response.dateRange.end); }
      })
      .catch((reason: unknown) => {
        if ((reason as Error).name !== "AbortError") setError((reason as Error).message);
      })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [selected, retry, range]);

  const selectedDetail = useMemo(() => data?.details?.filter((row) => row.date >= data.dateRange.start && row.date <= data.dateRange.end) ?? null, [data]);
  if (loading && !data) {
    return <main className="state-page"><div className="loader" aria-hidden="true" /><p>Preparing the morning brief…</p></main>;
  }
  if (error && !data) {
    return <main className="state-page"><p className="error-mark">Data unavailable</p><h1>Morning Brief could not load.</h1><p>{error}</p><button type="button" onClick={() => setRetry((value) => value + 1)}>Try again</button></main>;
  }
  if (!data) return <main className="state-page"><p>No usage observations are available.</p></main>;

  const rangeText = rangeLabel(data.dateRange.start, data.dateRange.end);
  const comparison = rangeLabel(data.comparisonRange.start, data.comparisonRange.end);
  const serviceTitle = data.selection ?? "All services";
  const filteredCards = data.serviceCards.filter((card) => card.service.toLowerCase().includes(search.trim().toLowerCase()));
  const applyRange = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!draftStart || !draftEnd || draftStart > draftEnd || draftStart < data.sourceRange.start || draftEnd > data.sourceRange.end) {
      setDateError(`Choose dates between ${dateLabel(data.sourceRange.start)} and ${dateLabel(data.sourceRange.end)}.`);
      return;
    }
    setDateError("");
    setRange({ start: draftStart, end: draftEnd });
  };
  const resetFilters = () => {
    const latest = new Date(`${data.sourceRange.end}T00:00:00Z`);
    latest.setUTCDate(latest.getUTCDate() - 6);
    setSelected(null); setRange(null); setSearch(""); setDateError("");
    setDraftStart(latest.toISOString().slice(0, 10)); setDraftEnd(data.sourceRange.end);
  };

  return (
    <main className="dashboard-shell">
      <aside className="sidebar" aria-label="Dashboard navigation">
        <a className="brand" href="#brief"><span className="brand-mark" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none"><path d="M4 16V8l8-4 8 4v8l-8 4-8-4Z" stroke="currentColor" strokeWidth="1.6"/><path d="m8 13 2.5-3 2.5 3 3-4" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"/></svg></span><span>Morning Brief<small>OPERATIONS</small></span></a>
        <p className="nav-label">WORKSPACE</p>
        <nav className="side-nav" aria-label="Sections">
          <a href="#brief">Overview</a>
          <a href="#fleet-title">Services <small>{data.services.length}</small></a>
          <a href="#detail-title">Daily trends</a>
          <a href="#quality-title">Data quality</a>
        </nav>
        <div className="sidebar-foot"><strong>DATA SOURCE</strong><p>{data.dataSource === "demo" ? "Synthetic demo data" : "Local private data"}<br />{rangeLabel(data.sourceRange.start, data.sourceRange.end)}</p></div>
      </aside>
      <header className="topbar">
        <a className="mobile-brand" href="#brief"><span aria-hidden="true">M</span> Morning Brief</a>
        <div className="header-search" onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) setSearchOpen(false); }}>
          <label className="sr-only" htmlFor="service-search">Search services</label>
          <span className="search-icon" aria-hidden="true">⌕</span>
          <input id="service-search" type="search" placeholder="Search services..." value={search} autoComplete="off" onFocus={() => setSearchOpen(true)} onChange={(event) => { setSearch(event.target.value); setSearchOpen(true); }} onKeyDown={(event) => { if (event.key === "Escape") setSearchOpen(false); }} aria-describedby="search-help" />
          <span id="search-help" className="sr-only">Search by service name, then select a result to view its details.</span>
          {searchOpen && search.trim() && <div className="search-results" aria-label="Matching services">
            {filteredCards.length ? filteredCards.map((card) => <button key={card.service} type="button" onClick={() => { setSelected(card.service); setSearch(""); setSearchOpen(false); }}><span className="result-mark" aria-hidden="true">▦</span><span>{card.service}</span><span aria-hidden="true">↗</span></button>) : <p>No matching services. Try another name.</p>}
          </div>}
        </div>
        <div className="topbar-right"><span className="topbar-tag">{data.dataSource === "demo" ? "Demo data" : "Local data"}</span></div>
      </header>

      <div id="brief" className="content">
        <section className="hero" aria-labelledby="brief-title">
          <div>
            <p className="breadcrumb">OPERATIONS <span>/</span> OVERVIEW</p>
            <h1 id="brief-title">Service overview</h1>
            <p className="hero-copy">Monitor usage, reliability and cost across your services.</p>
          </div>
          <div className="data-stamp"><div><span>AVAILABLE DATA</span><strong>{rangeLabel(data.sourceRange.start, data.sourceRange.end)}</strong><small>{data.dataSource === "demo" ? "Synthetic demo data" : "Local private data"}</small></div></div>
        </section>

        <section className="filter-panel" aria-label="Dashboard filters">
          <div className="filter-heading"><div><strong>Make it yours</strong><span className="filter-subtitle">Select a service and reporting period</span></div><button className="reset" type="button" onClick={resetFilters}>Reset filters</button></div>
          <form className="filter-controls" onSubmit={applyRange}>
            <div className="filter-field"><span id="service-label" className="field-label">Service</span><ServiceSelect services={data.services} value={selected} onChange={setSelected} /></div>
            <div className="filter-field"><label htmlFor="date-start">From</label><input id="date-start" type="date" min={data.sourceRange.start} max={data.sourceRange.end} value={draftStart} onChange={(event) => setDraftStart(event.target.value)} required /></div>
            <div className="filter-field"><label htmlFor="date-end">To</label><input id="date-end" type="date" min={data.sourceRange.start} max={data.sourceRange.end} value={draftEnd} onChange={(event) => setDraftEnd(event.target.value)} required /></div>
            <button className="apply-button" type="submit">Apply dates <span aria-hidden="true">→</span></button>
          </form>
          {dateError && <p className="filter-error" role="alert">{dateError}</p>}
        </section>

        {loading && <p className="refreshing" aria-live="polite">Updating view…</p>}
        {error && <p className="inline-error" role="alert">The latest selection could not be loaded: {error}. Showing {serviceTitle}. <button type="button" className="text-button" onClick={() => setRetry((value) => value + 1)}>Try again</button></p>}

        <div className="overview-heading"><div><p className="section-kicker">THE SNAPSHOT</p><h2>At a glance <span className="heading-pill">{serviceTitle}</span></h2></div><span className="period-chip">{rangeText}</span></div>
        <section className="kpi-grid" aria-label="Decision metrics">
          <KpiCard kind="requests" title="Total requests" metric={data.metrics.requests} formula="Sum of daily requests" days={data.dateRange.days} trend={data.trend.map((day) => ({ date: day.date, value: day.coverage.complete ? day.requests : null }))} />
          <KpiCard kind="errorRate" title="Error rate" metric={data.metrics.errorRate} formula="Errors ÷ requests" days={data.dateRange.days} trend={data.trend.map((day) => ({ date: day.date, value: day.coverage.complete ? day.errorRate : null }))} />
          <KpiCard kind="cost" title="Observed cost" metric={data.metrics.cost} formula="Non-negative USD cost" days={data.dateRange.days} trend={data.trend.map((day) => ({ date: day.date, value: data.observations.filter((item) => item.date === day.date && item.costEligible).length === day.coverage.expected ? day.cost : null }))} />
        </section>
        <p className="comparison-note">Comparing {rangeText} with {comparison}. Incomplete periods are not compared.</p>

        {data.worthALook && (
          <button className="worth-look" type="button" onClick={() => setSelected(data.worthALook!.service)}>
            <span><span className="eyebrow">NOTABLE CHANGE</span><strong>{data.worthALook.service}: error rate changed {signed(data.worthALook.changePp, " pp")}</strong><small>{decimal.format(data.worthALook.previousRate)}% to {decimal.format(data.worthALook.currentRate)}% across the two complete periods.</small></span>
            <span className="worth-arrow">View service <span aria-hidden="true">→</span></span>
          </button>
        )}

        <section className="detail-section" aria-labelledby="detail-title">
          <div className="section-title"><div><h2 id="detail-title">{data.selection ? `${data.selection} detail` : "Usage over time"}</h2><p className="section-description">Daily observations for the selected period.</p></div>{data.selection ? <button className="text-button" type="button" onClick={() => setSelected(null)}>View all services</button> : <span>Daily requests · {rangeText}</span>}</div>
          {data.selection && selectedDetail ? (
            <>
              <div className="detail-grid">
                <DetailChart title="Daily error rate" points={selectedDetail.map((row) => ({ date: row.date, value: row.errorRate }))} unit="percent" format={(value) => rateDetail.format(value)} />
                <DetailChart title="Reported daily p95 latency" points={selectedDetail.map((row) => ({ date: row.date, value: row.p95Ms }))} unit="milliseconds" format={(value) => number.format(value)} />
              </div>
              <DetailTable data={selectedDetail} />
            </>
          ) : (
            <div className="fleet-detail"><AggregateTrend trend={data.trend} /><aside><p className="eyebrow">GO A LITTLE DEEPER</p><h3>The details tell the story.</h3><p>Choose a service to explore its daily error rate, reported p95 latency and underlying values.</p><a className="aside-link" href="#fleet-title">Explore services <span aria-hidden="true">↘</span></a></aside></div>
          )}
        </section>

        <section className="services-section" aria-labelledby="fleet-title">
          <div className="section-title services-title"><div><h2 id="fleet-title">Services <span className="count-pill">{data.services.length}</span></h2><p className="section-description">Select a service to inspect its daily trends.</p></div><span>Requests in selected period</span></div>
          <div className="service-grid">
            {filteredCards.map((card) => <ServiceButton key={card.service} card={card} active={data.selection === card.service} onChoose={setSelected} days={data.dateRange.days} />)}
          </div>
          {!filteredCards.length && <p className="search-empty">No services match “{search}”. Try another search.</p>}
        </section>

        <section className="quality-note" aria-labelledby="quality-title">
          <div><h2 id="quality-title">Data quality</h2><p className="section-description">Summary of issues in the source data.</p></div>
          <ul>
            <li><strong>{data.quality.exactDuplicatesRemoved}</strong> exact duplicate rows removed.</li>
            <li><strong>{data.quality.conflictingRowsExcluded}</strong> conflicting source rows excluded pending review.</li>
            <li><strong>{data.quality.negativeCostsExcludedFromSpend.length}</strong> negative cost excluded from observed spend pending credit confirmation.</li>
            <li><strong>{data.quality.nullLatencyValues.length}</strong> null latency values shown as chart gaps.</li>
          </ul>
        </section>
      </div>
    </main>
  );
}
