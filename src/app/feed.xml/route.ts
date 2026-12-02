import { NextResponse } from "next/server";
import { loadPulseSnapshot } from "@/lib/analytics/data-loader";
import { appendPulseHistory, loadPulseHistory, renderPulseRssXml } from "@/lib/analytics/history";

export const dynamic = "force-dynamic";

export async function GET() {
  const snap = await loadPulseSnapshot();
  appendPulseHistory(snap, 25);
  const history = loadPulseHistory(20);
  const xml = renderPulseRssXml(snap, history);
  return new NextResponse(xml, {
    status: 200,
    headers: {
      "Content-Type": "application/rss+xml; charset=utf-8",
      "Cache-Control": "public, max-age=60",
    },
  });
}
