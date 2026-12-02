import { NextResponse } from "next/server";
import { loadPulseSnapshot } from "@/lib/analytics/data-loader";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const snapshot = await loadPulseSnapshot();
    return NextResponse.json(snapshot);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load pulse snapshot" },
      { status: 500 }
    );
  }
}
