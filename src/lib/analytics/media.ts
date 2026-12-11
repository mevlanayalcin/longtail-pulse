import type { VenueSurvivalMetrics, CohortComparison, NormalizedPool } from "@/lib/analytics/survival";
import type { NarrativeMetric } from "@/lib/analytics/narratives";

export interface EditorialBundle {
  headline: string;
  generatedAtUtc: string;
  xThread: string[];
  markdownBrief: string;
  csvDataset: string;
}

function fmtUsd(n: number): string {
  if (n >= 1e9) return `$${(n / 1e9).toFixed(2)}B`;
  if (n >= 1e6) return `$${(n / 1e6).toFixed(1)}M`;
  if (n >= 1e3) return `$${(n / 1e3).toFixed(1)}K`;
  return `$${n.toFixed(0)}`;
}

function fmtPct(n: number, signed = false): string {
  const sign = signed && n > 0 ? "+" : "";
  return `${sign}${n.toFixed(1)}%`;
}

function escapeXml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function trimTweet(text: string): string {
  if (text.length <= 280) return text;
  return `${text.slice(0, 276).trimEnd()}...`;
}

export function buildEditorialBundle(params: {
  venues: VenueSurvivalMetrics[];
  cohorts: CohortComparison[];
  narratives: NarrativeMetric[];
  pools: NormalizedPool[];
  solPriceUsd: number;
  solChange24hPct: number;
  generatedAtUtc: string;
}): EditorialBundle {
  const { venues, cohorts, narratives, pools, solPriceUsd, solChange24hPct, generatedAtUtc } = params;
  const dateShort = generatedAtUtc.slice(0, 16).replace("T", " ") + " UTC";
  const topVenue = venues[0];
  const highestSurvival = [...venues].sort((a, b) => b.liquidSurvivalPct - a.liquidSurvivalPct)[0];
  const freshCohort = cohorts.find((c) => c.cohortKey === "FRESH_72H");
  const estCohort = cohorts.find((c) => c.cohortKey === "ESTABLISHED_14D_PLUS");
  const leadNarrative = narratives[0];
  const laggardNarrative = narratives[narratives.length - 1];

  const headline = topVenue
    ? leadNarrative
      ? `Solana Liquidity Pulse: ${topVenue.venue} leads sampled 24h DEX flow (${fmtUsd(topVenue.totalVolume24hUsd)}) while ${leadNarrative.name} leads category momentum`
      : `Solana Liquidity Pulse: ${topVenue.venue} leads sampled 24h DEX flow (${fmtUsd(topVenue.totalVolume24hUsd)}) across ${pools.length} pools`
    : "Solana Liquidity & Narrative Pulse";

  const post1 = trimTweet(
    `1/5 Solana On-Chain Research Note (${dateShort})\n\nWe tracked ${pools.length} live Solana DEX pools via CoinGecko Analyst API while SOL trades at $${solPriceUsd.toFixed(2)} (${fmtPct(solChange24hPct, true)} 24h).\n\nHere is where liquidity actually survives vs. decays:`
  );

  const post2 = trimTweet(
    `2/5 Venue Survival Scoreboard:\n` +
      venues
        .slice(0, 4)
        .map(
          (v) =>
            `- ${v.venue}: ${fmtUsd(v.totalVolume24hUsd)} vol | ${fmtPct(v.liquidSurvivalPct)} >=$25K liq | ${fmtPct(v.graveyardPct)} graveyard`
        )
        .join("\n")
  );

  const post3 = trimTweet(
    `3/5 Launch Attrition Cliff (<=72h vs >14d pools):\n` +
      `- Fresh (<=72h, n=${freshCohort?.poolCount ?? 0}): ${fmtUsd(freshCohort?.medianReserveUsd ?? 0)} median LP, ${fmtPct(freshCohort?.graveyardPct ?? 0)} graveyard\n` +
      `- Mature (>14d, n=${estCohort?.poolCount ?? 0}): ${fmtUsd(estCohort?.medianReserveUsd ?? 0)} median LP, ${fmtPct(estCohort?.liquidSurvivalPct ?? 0)} liquid survival`
  );

  const post4 = trimTweet(
    `4/5 Capital Rotation vs SOL (${fmtPct(solChange24hPct, true)}):\n` +
      `- Outperforming: ${leadNarrative?.name ?? "N/A"} (${fmtPct(leadNarrative?.change24hPct ?? 0, true)}, ${fmtPct(leadNarrative?.alphaVsSolPct ?? 0, true)} alpha)\n` +
      `- Lagging: ${laggardNarrative?.name ?? "N/A"} (${fmtPct(laggardNarrative?.change24hPct ?? 0, true)}, ${fmtPct(laggardNarrative?.alphaVsSolPct ?? 0, true)} alpha)`
  );

  const post5 = trimTweet(
    `5/5 Methodology & Embeds:\n` +
      `All figures live from CoinGecko /onchain/pools/megafilter, /new_pools, and /coins/categories.\n` +
      `${highestSurvival ? `Deepest venue survival today: ${highestSurvival.venue} (${fmtPct(highestSurvival.liquidSurvivalPct)}). ` : ""}Interactive charts & iframe embeds live on LongTail Pulse.`
  );

  const markdownBrief = [
    `# ${headline}`,
    `*Snapshot: ${dateShort} · Data powered by CoinGecko Analyst API*`,
    ``,
    `## Key Findings`,
    `- **SOL Benchmark:** $${solPriceUsd.toFixed(2)} (${fmtPct(solChange24hPct, true)} over 24h) across ${pools.length} deduplicated Solana DEX pools.`,
    topVenue
      ? `- **Volume Leader:** **${topVenue.venue}** processed **${fmtUsd(topVenue.totalVolume24hUsd)}** in 24h volume with median pool liquidity of **${fmtUsd(topVenue.medianReserveUsd)}** and **${fmtPct(topVenue.avgBuyPressurePct)}** buy-side order flow.`
      : "",
    freshCohort && estCohort
      ? `- **Fresh vs. Mature Attrition:** Pools under 72h old hold a median of **${fmtUsd(freshCohort.medianReserveUsd)}** with a **${fmtPct(freshCohort.graveyardPct)}** graveyard rate, compared to **${fmtUsd(estCohort.medianReserveUsd)}** median depth and **${fmtPct(estCohort.liquidSurvivalPct)}** liquid survival among >14d pools.`
      : "",
    leadNarrative
      ? `- **Narrative Rotation Leader:** **${leadNarrative.name}** posted **${fmtPct(leadNarrative.change24hPct, true)}** (24h), delivering **${fmtPct(leadNarrative.alphaVsSolPct, true)}** relative alpha against SOL on **${fmtPct(leadNarrative.velocityPct)}** daily volume/mcap turnover.`
      : "",
    ``,
    `## Venue Survival Table`,
    `| Venue | Pools | 24h Volume | Median LP | Liquid Survival (>=$25K) | Graveyard Share | Buy Flow |`,
    `|---|---:|---:|---:|---:|---:|---:|`,
    ...venues.map(
      (v) =>
        `| ${v.venue} | ${v.poolCount} | ${fmtUsd(v.totalVolume24hUsd)} | ${fmtUsd(v.medianReserveUsd)} | ${fmtPct(v.liquidSurvivalPct)} | ${fmtPct(v.graveyardPct)} | ${fmtPct(v.avgBuyPressurePct)} |`
    ),
    ``,
    `## Sector Capital Rotation`,
    `| Narrative | Market Cap | 24h Change | Alpha vs SOL | 24h Velocity | Signal |`,
    `|---|---:|---:|---:|---:|---|`,
    ...narratives.map(
      (n) =>
        `| ${n.name} | ${fmtUsd(n.marketCapUsd)} | ${fmtPct(n.change24hPct, true)} | ${fmtPct(n.alphaVsSolPct, true)} | ${fmtPct(n.velocityPct)} | ${n.signal} |`
    ),
    ``,
    `---`,
    `*Source endpoints: CoinGecko \`/onchain/pools/megafilter\`, \`/onchain/networks/solana/new_pools\`, \`/onchain/networks/solana/pools/{address}/ohlcv/day\`, \`/coins/categories\`, \`/simple/price\`. Generated by LongTail Pulse.*`,
  ]
    .filter(Boolean)
    .join("\n");

  const csvHeader = "pool_address,pair,venue,cohort,status,reserve_usd,volume_24h_usd,turnover_ratio,change_24h_pct,buy_pressure_pct,age_hours";
  const csvRows = pools.map((p) =>
    [
      p.address,
      `"${p.name.replace(/"/g, '""')}"`,
      p.venue,
      p.cohort,
      p.status,
      p.reserveUsd.toFixed(2),
      p.volume24hUsd.toFixed(2),
      p.turnoverRatio.toFixed(2),
      p.priceChange24h.toFixed(2),
      p.buyPressurePct.toFixed(1),
      p.ageHours !== null ? p.ageHours.toFixed(1) : "",
    ].join(",")
  );

  return {
    headline,
    generatedAtUtc,
    xThread: [post1, post2, post3, post4, post5],
    markdownBrief,
    csvDataset: [csvHeader, ...csvRows].join("\n"),
  };
}

export function renderSurvivalCardSvg(params: {
  venues: VenueSurvivalMetrics[];
  cohorts: CohortComparison[];
  solPriceUsd: number;
  solChange24hPct: number;
  poolCount: number;
  generatedAtUtc: string;
}): string {
  const { venues, cohorts, solPriceUsd, solChange24hPct, poolCount, generatedAtUtc } = params;
  const dateStr = generatedAtUtc.slice(0, 16).replace("T", " ") + " UTC";
  const fresh = cohorts.find((c) => c.cohortKey === "FRESH_72H");
  const mature = cohorts.find((c) => c.cohortKey === "ESTABLISHED_14D_PLUS");

  const barRows = venues
    .slice(0, 4)
    .map((v, idx) => {
      const y = 215 + idx * 78;
      const survWidth = Math.max(8, Math.round((v.liquidSurvivalPct / 100) * 520));
      const graveWidth = Math.max(0, Math.min(520 - survWidth, Math.round((v.graveyardPct / 100) * 520)));
      return `
    <text x="56" y="${y}" font-family="Georgia, serif" font-size="22" font-weight="700" fill="#151412">${escapeXml(v.venue)}</text>
    <text x="56" y="${y + 22}" font-family="ui-monospace, monospace" font-size="13" fill="#57534E">${v.poolCount} pools · Med LP ${escapeXml(fmtUsd(v.medianReserveUsd))} · Vol ${escapeXml(fmtUsd(v.totalVolume24hUsd))}</text>
    <rect x="330" y="${y - 20}" width="520" height="24" rx="3" fill="#E8E1D3" />
    <rect x="330" y="${y - 20}" width="${survWidth}" height="24" rx="3" fill="#1B6B4A" />
    ${graveWidth > 0 ? `<rect x="${330 + 520 - graveWidth}" y="${y - 20}" width="${graveWidth}" height="24" rx="3" fill="#C4452B" />` : ""}
    <text x="870" y="${y - 3}" font-family="ui-monospace, monospace" font-size="17" font-weight="700" fill="#1B6B4A">${escapeXml(fmtPct(v.liquidSurvivalPct))} liquid</text>
    <text x="1030" y="${y - 3}" font-family="ui-monospace, monospace" font-size="15" fill="#C4452B">${escapeXml(fmtPct(v.graveyardPct))} dead</text>
    <line x1="56" y1="${y + 40}" x2="1144" y2="${y + 40}" stroke="#DDD6C7" stroke-width="1" />`;
    })
    .join("");

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
  <rect width="1200" height="630" fill="#F7F4EC" />
  <rect x="28" y="24" width="1144" height="582" fill="#FFFDF8" stroke="#D5CCB9" stroke-width="1.5" />
  <rect x="28" y="24" width="1144" height="8" fill="#C4452B" />

  <text x="56" y="72" font-family="ui-monospace, monospace" font-size="13" font-weight="700" letter-spacing="2" fill="#C4452B">LONGTAIL PULSE · SOLANA LAUNCHPAD SURVIVAL OBSERVATORY</text>
  <text x="1144" y="72" text-anchor="end" font-family="ui-monospace, monospace" font-size="13" fill="#57534E">SOL $${solPriceUsd.toFixed(2)} (${escapeXml(fmtPct(solChange24hPct, true))}) · ${poolCount} POOLS</text>

  <text x="56" y="118" font-family="Georgia, serif" font-size="36" font-weight="700" fill="#151412">Where Solana Liquidity Survives vs. Decays</text>
  <text x="56" y="148" font-family="system-ui, sans-serif" font-size="16" fill="#57534E">Share of active pools holding &gt;=$25K liquidity (green) vs. Graveyard status (&lt;$5K LP or &lt;=-50% 24h, vermilion)</text>
  <line x1="56" y1="168" x2="1144" y2="168" stroke="#151412" stroke-width="2" />

  ${barRows}

  <rect x="56" y="516" width="520" height="52" rx="4" fill="#F3EFE5" stroke="#DDD6C7" />
  <text x="74" y="538" font-family="ui-monospace, monospace" font-size="12" fill="#57534E">FRESH LAUNCHES (&lt;=72H, N=${fresh?.poolCount ?? 0})</text>
  <text x="74" y="558" font-family="ui-monospace, monospace" font-size="15" font-weight="700" fill="#151412">Med LP ${escapeXml(fmtUsd(fresh?.medianReserveUsd ?? 0))} · Survival ${escapeXml(fmtPct(fresh?.liquidSurvivalPct ?? 0))} · Graveyard ${escapeXml(fmtPct(fresh?.graveyardPct ?? 0))}</text>

  <rect x="600" y="516" width="544" height="52" rx="4" fill="#F3EFE5" stroke="#DDD6C7" />
  <text x="618" y="538" font-family="ui-monospace, monospace" font-size="12" fill="#57534E">ESTABLISHED POOLS (&gt;14D, N=${mature?.poolCount ?? 0})</text>
  <text x="618" y="558" font-family="ui-monospace, monospace" font-size="15" font-weight="700" fill="#151412">Med LP ${escapeXml(fmtUsd(mature?.medianReserveUsd ?? 0))} · Survival ${escapeXml(fmtPct(mature?.liquidSurvivalPct ?? 0))} · Graveyard ${escapeXml(fmtPct(mature?.graveyardPct ?? 0))}</text>

  <text x="56" y="592" font-family="ui-monospace, monospace" font-size="12" fill="#57534E">Data powered by CoinGecko Analyst API · Snapshot ${escapeXml(dateStr)}</text>
  <text x="1144" y="592" text-anchor="end" font-family="ui-monospace, monospace" font-size="12" font-weight="700" fill="#151412">pulse.94-237-97-125.sslip.io</text>
</svg>`;
}

export function renderNarrativeCardSvg(params: {
  narratives: NarrativeMetric[];
  solPriceUsd: number;
  solChange24hPct: number;
  generatedAtUtc: string;
}): string {
  const { narratives, solPriceUsd, solChange24hPct, generatedAtUtc } = params;
  const dateStr = generatedAtUtc.slice(0, 16).replace("T", " ") + " UTC";
  const maxAbs = Math.max(
    5,
    ...narratives.slice(0, 6).map((n) => Math.abs(n.alphaVsSolPct))
  );

  const rows = narratives
    .slice(0, 6)
    .map((n, idx) => {
      const y = 212 + idx * 58;
      const centerX = 670;
      const barLen = Math.max(6, Math.round((Math.abs(n.alphaVsSolPct) / maxAbs) * 230));
      const isPos = n.alphaVsSolPct >= 0;
      const x = isPos ? centerX : centerX - barLen;
      const color = isPos ? "#1B6B4A" : "#C4452B";

      return `
    <text x="56" y="${y}" font-family="Georgia, serif" font-size="20" font-weight="700" fill="#151412">${escapeXml(n.name.slice(0, 26))}</text>
    <text x="56" y="${y + 18}" font-family="ui-monospace, monospace" font-size="12" fill="#57534E">MCap ${escapeXml(fmtUsd(n.marketCapUsd))} · Vel ${escapeXml(fmtPct(n.velocityPct))} · 24h ${escapeXml(fmtPct(n.change24hPct, true))}</text>
    <rect x="${x}" y="${y - 16}" width="${barLen}" height="20" rx="3" fill="${color}" />
    <text x="${isPos ? x + barLen + 10 : x - 10}" y="${y - 1}" text-anchor="${isPos ? "start" : "end"}" font-family="ui-monospace, monospace" font-size="14" font-weight="700" fill="${color}">${escapeXml(fmtPct(n.alphaVsSolPct, true))} vs SOL</text>
    <text x="1144" y="${y - 1}" text-anchor="end" font-family="ui-monospace, monospace" font-size="12" font-weight="700" fill="#1E4D8C">${escapeXml(n.signal.replace("_", " "))}</text>
    <line x1="56" y1="${y + 28}" x2="1144" y2="${y + 28}" stroke="#E5DFD2" stroke-width="1" />`;
    })
    .join("");

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
  <rect width="1200" height="630" fill="#F7F4EC" />
  <rect x="28" y="24" width="1144" height="582" fill="#FFFDF8" stroke="#D5CCB9" stroke-width="1.5" />
  <rect x="28" y="24" width="1144" height="8" fill="#1E4D8C" />

  <text x="56" y="72" font-family="ui-monospace, monospace" font-size="13" font-weight="700" letter-spacing="2" fill="#1E4D8C">LONGTAIL PULSE · SOLANA NARRATIVE &amp; CAPITAL ROTATION</text>
  <text x="1144" y="72" text-anchor="end" font-family="ui-monospace, monospace" font-size="13" fill="#57534E">BENCHMARK SOL $${solPriceUsd.toFixed(2)} (${escapeXml(fmtPct(solChange24hPct, true))})</text>

  <text x="56" y="118" font-family="Georgia, serif" font-size="36" font-weight="700" fill="#151412">24h Sector Relative Alpha Against SOL</text>
  <text x="56" y="148" font-family="system-ui, sans-serif" font-size="16" fill="#57534E">Diverging bar measures category 24h market-cap delta minus SOL 24h return (CoinGecko /coins/categories)</text>
  <line x1="56" y1="168" x2="1144" y2="168" stroke="#151412" stroke-width="2" />
  <line x1="670" y1="184" x2="670" y2="545" stroke="#151412" stroke-width="1.5" stroke-dasharray="4 4" />

  ${rows}

  <text x="56" y="590" font-family="ui-monospace, monospace" font-size="12" fill="#57534E">Data powered by CoinGecko Analyst API · Snapshot ${escapeXml(dateStr)}</text>
  <text x="1144" y="590" text-anchor="end" font-family="ui-monospace, monospace" font-size="12" font-weight="700" fill="#151412">pulse.94-237-97-125.sslip.io</text>
</svg>`;
}

import type { AgeBucketMetric } from "@/lib/analytics/survival";

export function renderCohortCardSvg(params: {
  buckets: AgeBucketMetric[];
  solPriceUsd: number;
  poolCount: number;
  archiveHours: number;
  generatedAtUtc: string;
}): string {
  const { buckets, solPriceUsd, poolCount, archiveHours, generatedAtUtc } = params;
  const dateStr = generatedAtUtc.slice(0, 16).replace("T", " ") + " UTC";

  const cols = buckets
    .map((b, i) => {
      const cx = 156 + i * 222;
      const survH = Math.max(4, Math.round((b.liquidSurvivalPct / 100) * 230));
      const graveH = Math.max(4, Math.round((b.graveyardPct / 100) * 230));
      const baseLine = 450;
      return `
    <rect x="${cx - 56}" y="${baseLine - survH}" width="48" height="${survH}" rx="3" fill="#1B6B4A" />
    <text x="${cx - 32}" y="${baseLine - survH - 8}" text-anchor="middle" font-family="ui-monospace, monospace" font-size="13" font-weight="700" fill="#1B6B4A">${b.liquidSurvivalPct.toFixed(0)}%</text>
    <rect x="${cx + 8}" y="${baseLine - graveH}" width="48" height="${graveH}" rx="3" fill="#C4452B" />
    <text x="${cx + 32}" y="${baseLine - graveH - 8}" text-anchor="middle" font-family="ui-monospace, monospace" font-size="13" font-weight="700" fill="#C4452B">${b.graveyardPct.toFixed(0)}%</text>
    <text x="${cx}" y="${baseLine + 24}" text-anchor="middle" font-family="Georgia, serif" font-size="20" font-weight="700" fill="#151412">${escapeXml(b.label)}</text>
    <text x="${cx}" y="${baseLine + 46}" text-anchor="middle" font-family="ui-monospace, monospace" font-size="12" fill="#57534E">n=${b.poolCount} · Med ${escapeXml(fmtUsd(b.medianReserveUsd))}</text>`;
    })
    .join("");

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
  <rect width="1200" height="630" fill="#F7F4EC" />
  <rect x="28" y="24" width="1144" height="582" fill="#FFFDF8" stroke="#D5CCB9" stroke-width="1.5" />
  <rect x="28" y="24" width="1144" height="8" fill="#1B6B4A" />

  <text x="56" y="72" font-family="ui-monospace, monospace" font-size="13" font-weight="700" letter-spacing="2" fill="#1B6B4A">LONGTAIL PULSE · SOLANA LAUNCH LIFECYCLE ATTRITION CURVE</text>
  <text x="1144" y="72" text-anchor="end" font-family="ui-monospace, monospace" font-size="13" fill="#57534E">SOL $${solPriceUsd.toFixed(2)} · ${poolCount} POOLS · ${archiveHours} HOURLY ARCHIVES</text>

  <text x="56" y="118" font-family="Georgia, serif" font-size="34" font-weight="700" fill="#151412">Solana Pool Survival From Hour 1 to Day 14+</text>
  <text x="56" y="148" font-family="system-ui, sans-serif" font-size="16" fill="#57534E">Green = Liquid Survival (&gt;=$25K LP) · Vermilion = Graveyard Attrition (&lt;$5K LP or &lt;=-50% 24h)</text>
  <line x1="56" y1="168" x2="1144" y2="168" stroke="#151412" stroke-width="2" />
  <line x1="56" y1="450" x2="1144" y2="450" stroke="#151412" stroke-width="1.5" />

  ${cols}

  <text x="56" y="575" font-family="ui-monospace, monospace" font-size="12" fill="#57534E">Data provided by CoinGecko API · Snapshot ${escapeXml(dateStr)}</text>
  <text x="1144" y="575" text-anchor="end" font-family="ui-monospace, monospace" font-size="12" font-weight="700" fill="#151412">pulse.94-237-97-125.sslip.io</text>
</svg>`;
}
