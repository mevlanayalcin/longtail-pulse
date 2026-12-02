import { loadPulseSnapshot } from "@/lib/analytics/data-loader";

export const dynamic = "force-dynamic";

function fmtUsd(n: number) {
  if (n >= 1e9) return `$${(n / 1e9).toFixed(1)}B`;
  if (n >= 1e6) return `$${(n / 1e6).toFixed(0)}M`;
  return `$${n.toFixed(0)}`;
}

export default async function EmbedNarrativePage({
  searchParams,
}: {
  searchParams: Promise<{ theme?: string }>;
}) {
  const { theme } = await searchParams;
  const dark = theme === "dark";
  const snap = await loadPulseSnapshot();
  const maxAbs = Math.max(5, ...snap.narratives.map((n) => Math.abs(n.alphaVsSolPct)));

  return (
    <div
      className={`min-h-screen p-4 ${
        dark ? "bg-[#0f141b] text-[#f3f4f6]" : "bg-[#FFFDF8] text-[#151412]"
      }`}
    >
      <div
        className={`mx-auto max-w-3xl border-t-4 p-4 ${
          dark
            ? "border-[#4b83c9] bg-[#161d26] border border-[#273242]"
            : "border-[#1E4D8C] bg-[#FFFDF8] border border-[#DCD4C6]"
        }`}
      >
        <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-current/15 pb-2">
          <div>
            <p className="font-mono-num text-[10px] font-semibold uppercase tracking-widest text-[#1E4D8C]">
              LongTail Pulse · Live Embed
            </p>
            <h1 className="font-editorial text-xl font-bold">
              24h Sector Capital Rotation vs. SOL
            </h1>
          </div>
          <span className="font-mono-num text-xs opacity-75">
            SOL {snap.solChange24hPct >= 0 ? "+" : ""}
            {snap.solChange24hPct}% (24h)
          </span>
        </div>

        <div className="mt-3 space-y-2.5">
          {snap.narratives.slice(0, 6).map((n) => {
            const pct = Math.min(100, Math.round((Math.abs(n.alphaVsSolPct) / maxAbs) * 100));
            const pos = n.alphaVsSolPct >= 0;
            return (
              <div key={n.id} className="grid grid-cols-12 items-center gap-2 text-xs">
                <div className="col-span-4 truncate">
                  <span className="font-semibold">{n.name}</span>
                  <span className="ml-1.5 font-mono-num text-[10px] opacity-65">
                    {fmtUsd(n.marketCapUsd)}
                  </span>
                </div>
                <div className="col-span-5 flex items-center gap-2">
                  <div className="h-3 flex-1 overflow-hidden rounded bg-black/10">
                    <div
                      className={`h-full ${pos ? "bg-[#1B6B4A]" : "bg-[#C4452B]"}`}
                      style={{ width: `${Math.max(4, pct)}%` }}
                    />
                  </div>
                </div>
                <div
                  className={`col-span-3 text-right font-mono-num font-semibold ${
                    pos ? "text-[#1B6B4A]" : "text-[#C4452B]"
                  }`}
                >
                  {pos ? "+" : ""}
                  {n.alphaVsSolPct.toFixed(1)}% vs SOL
                </div>
              </div>
            );
          })}
        </div>

        <div className="mt-4 flex items-center justify-between border-t border-current/15 pt-2 font-mono-num text-[10px] opacity-70">
          <span>Data powered by CoinGecko API · {snap.generatedAtUtc.slice(0, 16).replace("T", " ")} UTC</span>
          <a href="/" target="_blank" rel="noreferrer" className="underline">
            Open Full Observatory →
          </a>
        </div>
      </div>
    </div>
  );
}
