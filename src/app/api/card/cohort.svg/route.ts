import { NextResponse } from "next/server";
import { loadPulseSnapshot } from "@/lib/analytics/data-loader";
import { renderCohortCardSvg } from "@/lib/analytics/media";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const snap = await loadPulseSnapshot();
    const svg = renderCohortCardSvg({
      buckets: snap.ageBuckets,
      solPriceUsd: snap.solPriceUsd,
      poolCount: snap.poolCount,
      archiveHours: snap.history.length,
      generatedAtUtc: snap.generatedAtUtc,
    });
    return new NextResponse(svg, {
      status: 200,
      headers: {
        "Content-Type": "image/svg+xml; charset=utf-8",
        "Cache-Control": "public, max-age=60",
      },
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Cohort card failed" },
      { status: 500 }
    );
  }
}
