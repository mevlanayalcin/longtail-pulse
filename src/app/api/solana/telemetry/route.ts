import { NextResponse } from "next/server";
import { fetchSolanaTelemetry } from "@/lib/solana/rpc";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const telemetry = await fetchSolanaTelemetry();
    return NextResponse.json(telemetry);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to read Solana Mainnet RPC" },
      { status: 502 }
    );
  }
}
