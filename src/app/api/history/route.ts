import { NextResponse } from "next/server";
import { loadPulseSnapshot } from "@/lib/analytics/data-loader";
import { loadPulseHistory } from "@/lib/analytics/history";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const url = new URL(req.url);
  if (url.searchParams.get("record") === "1") {
    await loadPulseSnapshot();
  }
  const rows = loadPulseHistory(168);
  return NextResponse.json({
    count: rows.length,
    rows,
  });
}
