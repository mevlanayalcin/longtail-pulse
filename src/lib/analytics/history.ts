import fs from "fs";
import path from "path";
import type { PulseSnapshot } from "./data-loader";

export interface HistoricalSnapshotRow {
  timestamp: string;
  solPriceUsd: number;
  poolCount: number;
  overallLiquidSurvivalPct: number;
  overallGraveyardPct: number;
  pumpswapGraveyardPct: number;
  freshMedianLpUsd: number;
  matureMedianLpUsd: number;
  topNarrative: string;
  topNarrativeAlphaPct: number;
}

const HISTORY_FILE = path.join(process.cwd(), "data", "pulse-history.jsonl");

function fmtCompactUsd(n: number): string {
  if (n >= 1e9) return `$${(n / 1e9).toFixed(2)}B`;
  if (n >= 1e6) return `$${(n / 1e6).toFixed(2)}M`;
  if (n >= 1e3) return `$${(n / 1e3).toFixed(1)}K`;
  return `$${Math.round(n)}`;
}

export function loadPulseHistory(limit = 168): HistoricalSnapshotRow[] {
  try {
    if (!fs.existsSync(HISTORY_FILE)) return [];
    const lines = fs
      .readFileSync(HISTORY_FILE, "utf8")
      .split("\n")
      .map((l) => l.trim())
      .filter(Boolean);
    const seenMinute = new Set<string>();
    const parsed: HistoricalSnapshotRow[] = [];
    for (const line of lines) {
      try {
        const row = JSON.parse(line) as HistoricalSnapshotRow;
        const minuteKey = (row.timestamp || "").slice(0, 16);
        if (!minuteKey || seenMinute.has(minuteKey)) continue;
        seenMinute.add(minuteKey);
        parsed.push(row);
      } catch {
        // ignore malformed line
      }
    }
    return parsed.slice(-limit);
  } catch {
    return [];
  }
}

export function appendPulseHistory(snap: PulseSnapshot, minGapMinutes = 25): HistoricalSnapshotRow | null {
  try {
    fs.mkdirSync(path.dirname(HISTORY_FILE), { recursive: true });
    const existing = loadPulseHistory(5);
    const last = existing[existing.length - 1];
    const currentMinute = snap.generatedAtUtc.slice(0, 16);
    if (last) {
      if (last.timestamp.slice(0, 16) === currentMinute) {
        return last;
      }
      if (minGapMinutes > 0) {
        const elapsedMs = Date.now() - Date.parse(last.timestamp);
        if (Number.isFinite(elapsedMs) && elapsedMs < minGapMinutes * 60_000) {
          return last;
        }
      }
    }

    const total = Math.max(1, snap.pools.length);
    const liquidOk = snap.pools.filter((p) => p.reserveUsd >= 25_000).length;
    const dead = snap.pools.filter((p) => p.status === "GRAVEYARD").length;
    const pump = snap.venues.find((v) => v.venue === "PumpSwap");
    const fresh = snap.cohorts.find((c) => c.cohortKey === "FRESH_72H");
    const mature = snap.cohorts.find((c) => c.cohortKey === "ESTABLISHED_14D_PLUS");
    const topNarr = snap.narratives[0];

    const row: HistoricalSnapshotRow = {
      timestamp: snap.generatedAtUtc,
      solPriceUsd: snap.solPriceUsd,
      poolCount: snap.poolCount,
      overallLiquidSurvivalPct: Number(((liquidOk / total) * 100).toFixed(1)),
      overallGraveyardPct: Number(((dead / total) * 100).toFixed(1)),
      pumpswapGraveyardPct: pump?.graveyardPct ?? 0,
      freshMedianLpUsd: fresh?.medianReserveUsd ?? 0,
      matureMedianLpUsd: mature?.medianReserveUsd ?? 0,
      topNarrative: topNarr?.name ?? "N/A",
      topNarrativeAlphaPct: topNarr?.alphaVsSolPct ?? 0,
    };

    fs.appendFileSync(HISTORY_FILE, JSON.stringify(row) + "\n", "utf8");
    return row;
  } catch {
    return null;
  }
}

export function renderPulseRssXml(snap: PulseSnapshot, history: HistoricalSnapshotRow[]): string {
  const esc = (s: string) =>
    s
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");

  const baseUrl = "https://pulse.213-182-213-210.sslip.io";
  const nowRfc = new Date(snap.generatedAtUtc).toUTCString();
  const liveMinute = snap.generatedAtUtc.slice(0, 16);
  const venueSummary = snap.venues
    .map(
      (v) =>
        `${v.venue}: ${v.liquidSurvivalPct}% liquid survival, ${v.graveyardPct}% graveyard (${fmtCompactUsd(
          v.totalVolume24hUsd
        )} 24h vol)`
    )
    .join(" | ");

  const seenGuids = new Set<string>([`live-${liveMinute}`]);
  const historyItems = history
    .slice(-12)
    .reverse()
    .filter((h) => {
      const mKey = h.timestamp.slice(0, 16);
      const guid = `pulse-${mKey}`;
      if (mKey === liveMinute || seenGuids.has(guid)) return false;
      seenGuids.add(guid);
      return true;
    })
    .map(
      (h) => `    <item>
      <title>${esc(`Solana Survival Snapshot (${h.timestamp.slice(0, 16).replace("T", " ")} UTC): ${h.overallLiquidSurvivalPct}% Liquid · ${h.topNarrative}`)}</title>
      <link>${baseUrl}/</link>
      <guid isPermaLink="false">pulse-${esc(h.timestamp.slice(0, 16))}</guid>
      <pubDate>${new Date(h.timestamp).toUTCString()}</pubDate>
      <description>${esc(`SOL $${h.solPriceUsd.toFixed(2)} | ${h.poolCount} pools | Overall liquid survival ${h.overallLiquidSurvivalPct}% | PumpSwap graveyard ${h.pumpswapGraveyardPct}% | Fresh <=72h median LP ${fmtCompactUsd(h.freshMedianLpUsd)} vs Mature >14d ${fmtCompactUsd(h.matureMedianLpUsd)} | Narrative leader: ${h.topNarrative} (${h.topNarrativeAlphaPct >= 0 ? "+" : ""}${h.topNarrativeAlphaPct}% vs SOL). Powered by CoinGecko API.`)}</description>
    </item>`
    )
    .join("\n");

  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0">
  <channel>
    <title>LongTail Pulse — Solana Launchpad Survival &amp; Capital Rotation</title>
    <link>${baseUrl}</link>
    <description>Automated live Solana DEX liquidity survival and sector rotation dispatches powered by CoinGecko Analyst API.</description>
    <language>en-us</language>
    <lastBuildDate>${nowRfc}</lastBuildDate>
    <item>
      <title>${esc(snap.editorial.headline)}</title>
      <link>${baseUrl}/</link>
      <guid isPermaLink="false">live-${esc(liveMinute)}</guid>
      <pubDate>${nowRfc}</pubDate>
      <description>${esc(venueSummary)}</description>
    </item>
${historyItems}
  </channel>
</rss>`;
}
