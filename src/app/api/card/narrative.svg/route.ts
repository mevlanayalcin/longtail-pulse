import { NextResponse } from "next/server";
import { loadPulseSnapshot } from "@/lib/analytics/data-loader";
import { renderNarrativeCardSvg } from "@/lib/analytics/media";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const snap = await loadPulseSnapshot();
    const svg = renderNarrativeCardSvg({
      narratives: snap.narratives,
      solPriceUsd: snap.solPriceUsd,
      solChange24hPct: snap.solChange24hPct,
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
      { error: err instanceof Error ? err.message : "Card generation failed" },
      { status: 500 }
    );
  }
}
