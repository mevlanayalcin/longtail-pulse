import { loadPulseSnapshot } from "@/lib/analytics/data-loader";

export const dynamic = "force-dynamic";

function fmtUsd(n: number) {
  if (n >= 1e9) return `$${(n / 1e9).toFixed(2)}B`;
  if (n >= 1e6) return `$${(n / 1e6).toFixed(1)}M`;
  if (n >= 1e3) return `$${(n / 1e3).toFixed(1)}K`;
  return `$${n.toFixed(0)}`;
}

export default async function EmbedSurvivalPage({
  searchParams,
}: {
  searchParams: Promise<{ theme?: string }>;
}) {
  const { theme } = await searchParams;
  const dark = theme === "dark";
  const snap = await loadPulseSnapshot();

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
        <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-current/15 pb-2">
          <div>
            <p className="font-mono-num text-[10px] font-semibold uppercase tracking-widest text-[#C4452B]">
              LongTail Pulse · Live Embed
            </p>
            <h1 className="font-editorial text-xl font-bold">
              Solana DEX Liquidity Survival Scoreboard
            </h1>
          </div>
          <span className="font-mono-num text-xs opacity-75">
            SOL ${snap.solPriceUsd.toFixed(2)} ({snap.solChange24hPct >= 0 ? "+" : ""}
            {snap.solChange24hPct}%) · {snap.poolCount} pools
          </span>
        </div>

        <div className="mt-3 space-y-3">
          {snap.venues.map((v) => (
            <div key={v.venue} className="space-y-1">
              <div className="flex items-center justify-between text-xs">
                <span className="font-editorial text-sm font-bold">{v.venue}</span>
                <span className="font-mono-num opacity-80">
                  {v.poolCount} pools · Med LP {fmtUsd(v.medianReserveUsd)} · 24h Vol{" "}
                  {fmtUsd(v.totalVolume24hUsd)}
                </span>
              </div>
              <div className="relative h-4 w-full overflow-hidden rounded bg-black/10">
                <div
                  className="absolute inset-y-0 left-0 bg-[#1B6B4A]"
                  style={{ width: `${Math.min(100, v.liquidSurvivalPct)}%` }}
                />
                {v.graveyardPct > 0 && (
                  <div
                    className="absolute inset-y-0 right-0 bg-[#C4452B]"
                    style={{ width: `${Math.min(Math.max(0, 100 - v.liquidSurvivalPct), v.graveyardPct)}%` }}
                  />
                )}
              </div>
              <div className="flex justify-between font-mono-num text-[11px]">
                <span className="text-[#1B6B4A] font-semibold">
                  {v.liquidSurvivalPct.toFixed(1)}% holding &gt;=$25K LP
                </span>
                <span className="text-[#C4452B]">
                  {v.graveyardPct.toFixed(1)}% graveyard
                </span>
              </div>
            </div>
          ))}
        </div>

        <div className="mt-4 flex items-center justify-between border-t border-current/15 pt-2 font-mono-num text-[10px] opacity-70">
          <span>Data powered by CoinGecko API · {snap.generatedAtUtc.slice(0, 16).replace("T", " ")} UTC</span>
          <a
            href="/"
            target="_blank"
            rel="noreferrer"
            className="underline hover:opacity-100"
          >
            Open Full Observatory →
          </a>
        </div>
      </div>
    </div>
  );
}
