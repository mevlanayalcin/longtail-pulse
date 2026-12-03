import type { RawPoolItem } from "@/lib/coingecko/client";

export type VenueFamily = "PumpSwap" | "Raydium" | "Meteora" | "Orca" | "Launchpad";

export interface NormalizedPool {
  address: string;
  name: string;
  baseSymbol: string;
  quoteSymbol: string;
  baseMint: string;
  dexId: string;
  venue: VenueFamily;
  priceUsd: number;
  reserveUsd: number;
  volume24hUsd: number;
  fdvUsd: number;
  priceChange1h: number;
  priceChange6h: number;
  priceChange24h: number;
  buys24h: number;
  sells24h: number;
  buyPressurePct: number;
  turnoverRatio: number;
  createdAt: string | null;
  ageHours: number | null;
  cohort: "FRESH_72H" | "MID_3_14D" | "ESTABLISHED_14D_PLUS" | "UNKNOWN";
  status: "THRIVING" | "SURVIVING" | "STRESSED" | "GRAVEYARD";
  isTrending: boolean;
}

export interface VenueSurvivalMetrics {
  venue: VenueFamily;
  poolCount: number;
  totalVolume24hUsd: number;
  medianReserveUsd: number;
  medianTurnover: number;
  liquidSurvivalPct: number;
  momentumRetentionPct: number;
  graveyardPct: number;
  avgBuyPressurePct: number;
  medianChange24h: number;
}

export interface CohortComparison {
  label: string;
  cohortKey: "FRESH_72H" | "ESTABLISHED_14D_PLUS";
  poolCount: number;
  medianReserveUsd: number;
  liquidSurvivalPct: number;
  graveyardPct: number;
  medianChange24h: number;
  avgBuyPressurePct: number;
}

export interface OhlcvNormalizedCurve {
  poolAddress: string;
  poolName: string;
  venue: VenueFamily;
  points: Array<{
    timestamp: number;
    dateLabel: string;
    close: number;
    indexed: number;
  }>;
  maxDrawdownPct: number;
  retentionFromPeakPct: number;
  currentIndexed: number;
}

const MAJOR_SYMBOLS = new Set(["SOL", "WSOL", "USDC", "USDT", "JLP", "JITOSOL", "MSOL", "BNSOL", "CBBTC", "WETH", "WBTC", "USD1", "PYUSD", "JUP", "BONK", "TRUMP", "PENGU", "RAY", "ORCA", "MET"]);

export function mapDexToVenue(dexId: string): VenueFamily {
  const id = (dexId || "").toLowerCase();
  if (id.includes("pumpswap") || id.includes("pump-fun") || id.includes("pump")) return "PumpSwap";
  if (id.includes("raydium")) return "Raydium";
  if (id.includes("meteora")) return "Meteora";
  if (id.includes("orca")) return "Orca";
  return "Launchpad";
}

export function median(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
}

export function parseNum(v: string | number | null | undefined): number {
  if (typeof v === "number") return Number.isFinite(v) ? v : 0;
  if (!v) return 0;
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
}

export function normalizePool(
  raw: RawPoolItem,
  options: { nowMs?: number; trendingAddresses?: Set<string> } = {}
): NormalizedPool | null {
  const attrs = raw.attributes;
  if (!attrs?.address) return null;

  const rawName = (attrs.name || "UNKNOWN / SOL").trim();
  const [rawBase, rawQuote] = rawName.split("/").map((s) => s.trim());
  const baseSymbol = (rawBase || "TOKEN").split(/\s+/)[0].slice(0, 18);
  const quoteSymbol = (rawQuote || "SOL").split(/\s+/)[0].slice(0, 12);

  const reserveUsd = parseNum(attrs.reserve_in_usd);
  const volume24hUsd = parseNum(attrs.volume_usd?.h24);
  const priceUsd = parseNum(attrs.base_token_price_usd);
  const fdvUsd = parseNum(attrs.fdv_usd || attrs.market_cap_usd);

  // Guard against spoofed fake-LP tokens claiming >$300M reserve without being a major asset
  const isMajor = MAJOR_SYMBOLS.has(baseSymbol.toUpperCase()) && MAJOR_SYMBOLS.has(quoteSymbol.toUpperCase());
  if (reserveUsd > 300_000_000 && !isMajor) {
    return null;
  }

  const priceChange1h = parseNum(attrs.price_change_percentage?.h1);
  const priceChange6h = parseNum(attrs.price_change_percentage?.h6);
  const priceChange24h = parseNum(attrs.price_change_percentage?.h24);
  const buys24h = attrs.transactions?.h24?.buys ?? 0;
  const sells24h = attrs.transactions?.h24?.sells ?? 0;
  const totalTx = buys24h + sells24h;
  const buyPressurePct = totalTx > 0 ? Number(((buys24h / totalTx) * 100).toFixed(1)) : 50;
  const turnoverRatio = reserveUsd >= 100 ? Number(Math.min(500, volume24hUsd / reserveUsd).toFixed(2)) : 0;

  const nowMs = options.nowMs ?? Date.now();
  const createdAt = attrs.pool_created_at || null;
  let ageHours: number | null = null;
  let cohort: NormalizedPool["cohort"] = "UNKNOWN";

  if (createdAt) {
    const createdMs = Date.parse(createdAt);
    if (Number.isFinite(createdMs)) {
      ageHours = Math.max(0, Number(((nowMs - createdMs) / 3_600_000).toFixed(1)));
      if (ageHours <= 72) cohort = "FRESH_72H";
      else if (ageHours <= 24 * 14) cohort = "MID_3_14D";
      else cohort = "ESTABLISHED_14D_PLUS";
    }
  }

  let status: NormalizedPool["status"] = "SURVIVING";
  if (reserveUsd < 5_000 || priceChange24h <= -50) {
    status = "GRAVEYARD";
  } else if (reserveUsd < 25_000 || priceChange24h <= -20) {
    status = "STRESSED";
  } else if (reserveUsd >= 100_000 && volume24hUsd >= 250_000 && priceChange24h >= -5) {
    status = "THRIVING";
  }

  const dexId = raw.relationships?.dex?.data?.id || "unknown";
  const rawBaseMint = raw.relationships?.base_token?.data?.id || "";
  const baseMint = rawBaseMint.replace(/^solana_/, "");

  return {
    address: attrs.address,
    name: rawName,
    baseSymbol,
    quoteSymbol,
    baseMint,
    dexId,
    venue: mapDexToVenue(dexId),
    priceUsd,
    reserveUsd,
    volume24hUsd,
    fdvUsd,
    priceChange1h,
    priceChange6h,
    priceChange24h,
    buys24h,
    sells24h,
    buyPressurePct,
    turnoverRatio,
    createdAt,
    ageHours,
    cohort,
    status,
    isTrending: options.trendingAddresses?.has(attrs.address) ?? false,
  };
}

export function computeVenueSurvival(pools: NormalizedPool[]): VenueSurvivalMetrics[] {
  const venues: VenueFamily[] = ["PumpSwap", "Raydium", "Meteora", "Orca"];
  const results: VenueSurvivalMetrics[] = [];

  for (const venue of venues) {
    const group = pools.filter((p) => p.venue === venue);
    if (group.length === 0) continue;

    const liquidCount = group.filter((p) => p.reserveUsd >= 25_000 && p.status !== "GRAVEYARD").length;
    const retainedCount = group.filter((p) => p.priceChange24h > -20).length;
    const graveyardCount = group.filter((p) => p.status === "GRAVEYARD").length;

    results.push({
      venue,
      poolCount: group.length,
      totalVolume24hUsd: group.reduce((sum, p) => sum + p.volume24hUsd, 0),
      medianReserveUsd: Number(median(group.map((p) => p.reserveUsd)).toFixed(0)),
      medianTurnover: Number(median(group.map((p) => p.turnoverRatio)).toFixed(2)),
      liquidSurvivalPct: Number(((liquidCount / group.length) * 100).toFixed(1)),
      momentumRetentionPct: Number(((retainedCount / group.length) * 100).toFixed(1)),
      graveyardPct: Number(((graveyardCount / group.length) * 100).toFixed(1)),
      avgBuyPressurePct: Number(
        (group.reduce((sum, p) => sum + p.buyPressurePct, 0) / group.length).toFixed(1)
      ),
      medianChange24h: Number(median(group.map((p) => p.priceChange24h)).toFixed(2)),
    });
  }

  return results.sort((a, b) => b.totalVolume24hUsd - a.totalVolume24hUsd);
}

export function computeCohortComparison(pools: NormalizedPool[]): CohortComparison[] {
  const build = (label: string, cohortKey: "FRESH_72H" | "ESTABLISHED_14D_PLUS"): CohortComparison => {
    const group = pools.filter((p) => p.cohort === cohortKey);
    const n = group.length || 1;
    return {
      label,
      cohortKey,
      poolCount: group.length,
      medianReserveUsd: Number(median(group.map((p) => p.reserveUsd)).toFixed(0)),
      liquidSurvivalPct: group.length
        ? Number(((group.filter((p) => p.reserveUsd >= 25_000 && p.status !== "GRAVEYARD").length / n) * 100).toFixed(1))
        : 0,
      graveyardPct: group.length
        ? Number(((group.filter((p) => p.status === "GRAVEYARD").length / n) * 100).toFixed(1))
        : 0,
      medianChange24h: Number(median(group.map((p) => p.priceChange24h)).toFixed(2)),
      avgBuyPressurePct: group.length
        ? Number((group.reduce((s, p) => s + p.buyPressurePct, 0) / n).toFixed(1))
        : 50,
    };
  };

  return [
    build("Fresh Launches (<=72h)", "FRESH_72H"),
    build("Established Pools (>14d)", "ESTABLISHED_14D_PLUS"),
  ];
}

export function buildNormalizedOhlcvCurve(
  poolAddress: string,
  poolName: string,
  venue: VenueFamily,
  rawCandles: [number, number, number, number, number, number][]
): OhlcvNormalizedCurve {
  const sorted = [...rawCandles].sort((a, b) => a[0] - b[0]);
  if (sorted.length === 0) {
    return {
      poolAddress,
      poolName,
      venue,
      points: [],
      maxDrawdownPct: 0,
      retentionFromPeakPct: 100,
      currentIndexed: 100,
    };
  }

  const baseClose = sorted[0][4] > 0 ? sorted[0][4] : 1;
  let runningPeak = 0;
  let maxDrawdown = 0;
  let overallPeak = 0;

  const points = sorted.map(([ts, , high, low, close]) => {
    const indexed = Number(((close / baseClose) * 100).toFixed(2));
    const peakCandidate = Math.max(high, close);
    if (peakCandidate > runningPeak) runningPeak = peakCandidate;
    if (peakCandidate > overallPeak) overallPeak = peakCandidate;
    const dd = runningPeak > 0 ? ((low - runningPeak) / runningPeak) * 100 : 0;
    if (dd < maxDrawdown) maxDrawdown = dd;

    const d = new Date(ts * 1000);
    const dateLabel = `${d.toLocaleString("en-US", { month: "short", timeZone: "UTC" })} ${d.getUTCDate()}`;
    return { timestamp: ts, dateLabel, close, indexed };
  });

  const latestClose = sorted[sorted.length - 1][4];
  const retentionFromPeakPct =
    overallPeak > 0 ? Number(((latestClose / overallPeak) * 100).toFixed(1)) : 100;

  return {
    poolAddress,
    poolName,
    venue,
    points,
    maxDrawdownPct: Number(maxDrawdown.toFixed(1)),
    retentionFromPeakPct,
    currentIndexed: points[points.length - 1]?.indexed ?? 100,
  };
}

export interface AgeBucketMetric {
  key: "H0_6" | "H6_24" | "D1_3" | "D3_14" | "D14_PLUS";
  label: string;
  poolCount: number;
  medianReserveUsd: number;
  liquidSurvivalPct: number;
  graveyardPct: number;
  medianTurnover: number;
}

export function computeAgeBucketDecay(pools: NormalizedPool[]): AgeBucketMetric[] {
  const defs: Array<{
    key: AgeBucketMetric["key"];
    label: string;
    match: (ageHours: number) => boolean;
  }> = [
    { key: "H0_6", label: "0–6h", match: (h) => h >= 0 && h < 6 },
    { key: "H6_24", label: "6–24h", match: (h) => h >= 6 && h < 24 },
    { key: "D1_3", label: "1–3d", match: (h) => h >= 24 && h < 72 },
    { key: "D3_14", label: "3–14d", match: (h) => h >= 72 && h < 24 * 14 },
    { key: "D14_PLUS", label: "14d+", match: (h) => h >= 24 * 14 },
  ];

  return defs.map((d) => {
    const group = pools.filter((p) => p.ageHours !== null && d.match(p.ageHours));
    const n = group.length;
    return {
      key: d.key,
      label: d.label,
      poolCount: n,
      medianReserveUsd: n > 0 ? Number(median(group.map((p) => p.reserveUsd)).toFixed(0)) : 0,
      liquidSurvivalPct:
        n > 0 ? Number(((group.filter((p) => p.reserveUsd >= 25_000 && p.status !== "GRAVEYARD").length / n) * 100).toFixed(1)) : 0,
      graveyardPct:
        n > 0 ? Number(((group.filter((p) => p.status === "GRAVEYARD").length / n) * 100).toFixed(1)) : 0,
      medianTurnover: n > 0 ? Number(median(group.map((p) => p.turnoverRatio)).toFixed(2)) : 0,
    };
  });
}
