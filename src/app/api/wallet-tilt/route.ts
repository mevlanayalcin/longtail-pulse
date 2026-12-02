import { NextRequest, NextResponse } from "next/server";
import {
  cgFetch,
  type RawCategoryItem,
  type RawWalletBalanceResponse,
} from "@/lib/coingecko/client";
import { computeNarrativeRotation, computeWalletTilt } from "@/lib/analytics/narratives";
import { isValidSolanaAddress } from "@/lib/solana/rpc";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const address = (req.nextUrl.searchParams.get("address") || "").trim();
    if (!isValidSolanaAddress(address)) {
      return NextResponse.json({ error: "Enter a valid Solana wallet address" }, { status: 400 });
    }

    const [walletRes, categoriesRes, solRes] = await Promise.all([
      cgFetch<RawWalletBalanceResponse>(`/onchain/wallets/${address}/balances?networks=solana`, {
        ttlMs: 45_000,
        receiptId: `wallet-${address.slice(0, 8)}`,
      }),
      cgFetch<RawCategoryItem[]>("/coins/categories?order=market_cap_desc", {
        ttlMs: 90_000,
        receiptId: "coins-categories",
      }),
      cgFetch<{ solana?: { usd_24h_change?: number } }>(
        "/simple/price?ids=solana&vs_currencies=usd&include_24hr_change=true",
        { ttlMs: 30_000, receiptId: "sol-benchmark" }
      ),
    ]);

    const attrs = walletRes.data.data?.attributes;
    const solChange = solRes.data.solana?.usd_24h_change ?? 0;
    const narratives = computeNarrativeRotation(categoriesRes.data || [], solChange);
    const report = computeWalletTilt(
      address,
      Number(attrs?.total_value_usd || 0),
      attrs?.total_holdings ?? 0,
      attrs?.balances || [],
      narratives
    );

    return NextResponse.json({
      report,
      receipts: [walletRes.receipt, categoriesRes.receipt],
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to analyze wallet exposure" },
      { status: 500 }
    );
  }
}
