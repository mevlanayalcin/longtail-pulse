import { NextRequest, NextResponse } from "next/server";
import { cgFetch, type RawOhlcvResponse, type RawPoolItem } from "@/lib/coingecko/client";
import { buildNormalizedOhlcvCurve, normalizePool } from "@/lib/analytics/survival";
import { isValidSolanaAddress } from "@/lib/solana/rpc";

export const dynamic = "force-dynamic";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ address: string }> }
) {
  try {
    const { address } = await context.params;
    if (!isValidSolanaAddress(address)) {
      return NextResponse.json({ error: "Invalid Solana pool address" }, { status: 400 });
    }

    const [poolRes, ohlcvRes] = await Promise.all([
      cgFetch<{ data: RawPoolItem }>(`/onchain/networks/solana/pools/${address}`, {
        ttlMs: 45_000,
        receiptId: `pool-${address.slice(0, 8)}`,
      }),
      cgFetch<RawOhlcvResponse>(
        `/onchain/networks/solana/pools/${address}/ohlcv/day?aggregate=1&limit=14`,
        { ttlMs: 90_000, receiptId: `ohlcv-${address.slice(0, 8)}` }
      ),
    ]);

    const pool = normalizePool(poolRes.data.data);
    if (!pool) {
      return NextResponse.json({ error: "Pool filtered or unavailable" }, { status: 404 });
    }

    const rawCandles = ohlcvRes.data.data?.attributes?.ohlcv_list || [];
    const curve = buildNormalizedOhlcvCurve(pool.address, pool.name, pool.venue, rawCandles);
    const candles = [...rawCandles]
      .sort((a, b) => a[0] - b[0])
      .map(([time, open, high, low, close, volume]) => ({
        time,
        open,
        high,
        low,
        close,
        volume,
      }));

    return NextResponse.json({
      pool,
      curve,
      candles,
      receipts: [poolRes.receipt, ohlcvRes.receipt],
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to inspect Solana pool" },
      { status: 500 }
    );
  }
}
