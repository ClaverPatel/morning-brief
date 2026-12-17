import { NextRequest, NextResponse } from "next/server";
import { buildUsagePayload, canonicalService, getServices } from "../../../lib/usage";

export const dynamic = "force-dynamic";

export function GET(request: NextRequest) {
  const requested = request.nextUrl.searchParams.get("service");
  const selection = requested?.trim() ? canonicalService(requested) : null;

  if (selection && !getServices().includes(selection)) {
    return NextResponse.json(
      {
        error: "Invalid service filter.",
        requested,
        availableServices: getServices(),
      },
      { status: 400 },
    );
  }

  const start = request.nextUrl.searchParams.get("start");
  const end = request.nextUrl.searchParams.get("end");
  if (start !== null || end !== null) {
    const bounds = buildUsagePayload().sourceRange;
    const validDate = (value: string | null): value is string => {
      if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
      const date = new Date(`${value}T00:00:00Z`);
      return !Number.isNaN(date.valueOf()) && date.toISOString().slice(0, 10) === value;
    };
    if (!validDate(start) || !validDate(end) || start > end || start < bounds.start || end > bounds.end) {
      return NextResponse.json({ error: `Choose a valid date range within ${bounds.start} to ${bounds.end}.` }, { status: 400 });
    }
    return NextResponse.json(buildUsagePayload(selection, { start, end }));
  }
  return NextResponse.json(buildUsagePayload(selection));
}
