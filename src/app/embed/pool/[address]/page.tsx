import { cgFetch, type RawOhlcvResponse, type RawPoolItem } from "@/lib/coingecko/client";
import { buildNormalizedOhlcvCurve, normalizePool } from "@/lib/analytics/survival";
import { isValidSolanaAddress } from "@/lib/solana/rpc";
import { CandleChart } from "@/components/CandleChart";

export const dynamic = "force-dynamic";

function fmtUsd(n: number) {
  if (n >= 1e9) return `$${(n / 1e9).toFixed(2)}B`;
  if (n >= 1e6) return `$${(n / 1e6).toFixed(2)}M`;
  if (n >= 1e3) return `$${(n / 1e3).toFixed(1)}K`;
  return `$${n.toFixed(0)}`;
}

export default async function EmbedPoolPage({
  params,
  searchParams,
}: {
  params: Promise<{ address: string }>;
  searchParams: Promise<{ theme?: string }>;
}) {
  const { address } = await params;
  const { theme } = await searchParams;
  const dark = theme === "dark";

  if (!isValidSolanaAddress(address)) {
    return (
      <div className="p-6 font-mono-num text-sm text-[#C4452B]">
        Invalid Solana pool address.
      </div>
    );
  }

  const [poolRes, ohlcvRes] = await Promise.all([
    cgFetch<{ data: RawPoolItem }>(`/onchain/networks/solana/pools/${address}`, { ttlMs: 45_000 }),
    cgFetch<RawOhlcvResponse>(
      `/onchain/networks/solana/pools/${address}/ohlcv/day?aggregate=1&limit=14`,
      { ttlMs: 90_000 }
    ),
  ]);

  const pool = normalizePool(poolRes.data.data);
  if (!pool) {
    return (
      <div className="p-6 font-mono-num text-sm text-[#C4452B]">Pool unavailable.</div>
    );
  }

  const rawCandles = ohlcvRes.data.data?.attributes?.ohlcv_list || [];
  const curve = buildNormalizedOhlcvCurve(pool.address, pool.name, pool.venue, rawCandles);
  const candles = [...rawCandles]
    .sort((a, b) => a[0] - b[0])
    .map(([time, open, high, low, close, volume]) => ({ time, open, high, low, close, volume }));

  return (
    <div
      className={`min-h-screen p-4 ${
        dark ? "bg-[#0f141b] text-[#f3f4f6]" : "bg-[#FFFDF8] text-[#151412]"
      }`}
    >
      <div
        className={`mx-auto max-w-3xl border-t-4 p-4 ${
          dark
            ? "border-[#e05a3f] bg-[#161d26] border border-[#273242]"
            : "border-[#C4452B] bg-[#FFFDF8] border border-[#DCD4C6]"
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-current/15 pb-2">
          <div>
            <p className="font-mono-num text-[10px] font-semibold uppercase tracking-widest text-[#C4452B]">
              LongTail Pulse · {pool.venue} · {pool.status}
            </p>
            <h1 className="font-editorial text-xl font-bold">{pool.name}</h1>
          </div>
          <div className="text-right font-mono-num text-xs">
            <div>LP {fmtUsd(pool.reserveUsd)} · 24h Vol {fmtUsd(pool.volume24hUsd)}</div>
            <div className={pool.priceChange24h >= 0 ? "text-[#1B6B4A]" : "text-[#C4452B]"}>
              24h {pool.priceChange24h >= 0 ? "+" : ""}{pool.priceChange24h.toFixed(1)}% · Max DD {curve.maxDrawdownPct}%
            </div>
          </div>
        </div>
        <div className="mt-3">
          <CandleChart candles={candles} height={210} theme={dark ? "dark" : "editorial"} />
        </div>
        <div className="mt-3 flex items-center justify-between font-mono-num text-[10px] opacity-70">
          <span>Data powered by CoinGecko Analyst API</span>
          <a
            href={`https://solscan.io/account/${pool.address}`}
            target="_blank"
            rel="noreferrer"
            className="underline"
          >
            Solscan {pool.address.slice(0, 8)}… →
          </a>
        </div>
      </div>
    </div>
  );
}
