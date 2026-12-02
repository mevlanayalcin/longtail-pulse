import type { RawCategoryItem, RawMarketCoin } from "@/lib/coingecko/client";

export interface NarrativeMetric {
  id: string;
  name: string;
  marketCapUsd: number;
  volume24hUsd: number;
  change24hPct: number;
  alphaVsSolPct: number;
  sharePct: number;
  velocityPct: number;
  signal: "INFLOW_LEADER" | "HIGH_VELOCITY" | "STEADY" | "ROTATING_OUT";
  topCoins: string[];
}

export interface SolanaLeaderCoin {
  id: string;
  symbol: string;
  name: string;
  priceUsd: number;
  marketCapUsd: number;
  volume24hUsd: number;
  change24hPct: number;
  change7dPct: number;
  sector: WalletSector;
}

export type WalletSector =
  | "Core SOL & LST"
  | "Stablecoins"
  | "DeFi & Infra"
  | "Solana Memes"
  | "RWA & Wrapped"
  | "Long-Tail";

export interface WalletSectorSlice {
  sector: WalletSector;
  valueUsd: number;
  weightPct: number;
  assetCount: number;
  topAssets: string[];
}

export interface WalletTiltReport {
  walletAddress: string;
  totalValueUsd: number;
  totalHoldings: number;
  slices: WalletSectorSlice[];
  dominantSector: WalletSector;
  alignmentSummary: string;
  concentrationTop3Pct: number;
}

export const TRACKED_CATEGORY_IDS = [
  "real-world-assets-rwa",
  "decentralized-exchange",
  "meme-token",
  "solana-meme-coins",
  "depin",
  "ai-agents",
  "artificial-intelligence",
  "stablecoins",
];

export function computeNarrativeRotation(
  rawCategories: RawCategoryItem[],
  solChange24hPct: number
): NarrativeMetric[] {
  const matched = TRACKED_CATEGORY_IDS.map((id) =>
    rawCategories.find((c) => c.id === id)
  ).filter((c): c is RawCategoryItem => Boolean(c && (c.market_cap ?? 0) > 0));

  const totalMcap = matched.reduce((acc, c) => acc + (c.market_cap ?? 0), 0) || 1;

  return matched
    .map((c) => {
      const marketCapUsd = c.market_cap ?? 0;
      const volume24hUsd = c.volume_24h ?? 0;
      const change24hPct = Number((c.market_cap_change_24h ?? 0).toFixed(2));
      const alphaVsSolPct = Number((change24hPct - solChange24hPct).toFixed(2));
      const sharePct = Number(((marketCapUsd / totalMcap) * 100).toFixed(2));
      const velocityPct =
        marketCapUsd > 0 ? Number(((volume24hUsd / marketCapUsd) * 100).toFixed(2)) : 0;

      let signal: NarrativeMetric["signal"] = "STEADY";
      if (alphaVsSolPct >= 2.0 && change24hPct > 0) {
        signal = "INFLOW_LEADER";
      } else if (velocityPct >= 8.0) {
        signal = "HIGH_VELOCITY";
      } else if (alphaVsSolPct <= -2.0 && change24hPct < 0) {
        signal = "ROTATING_OUT";
      }

      return {
        id: c.id,
        name: c.name,
        marketCapUsd,
        volume24hUsd,
        change24hPct,
        alphaVsSolPct,
        sharePct,
        velocityPct,
        signal,
        topCoins: (c.top_3_coins_id || []).slice(0, 3),
      };
    })
    .sort((a, b) => b.alphaVsSolPct - a.alphaVsSolPct);
}

const CORE_SOL_SYMBOLS = new Set(["SOL", "WSOL", "JITOSOL", "MSOL", "BNSOL", "JUPSOL", "INF", "DSOL", "HSOL", "STSOL"]);
const STABLE_SYMBOLS = new Set(["USDC", "USDT", "USD1", "PYUSD", "USDS", "DAI", "EURC", "FDUSD", "USDE", "CASH"]);
const DEFI_INFRA_SYMBOLS = new Set(["JUP", "RAY", "ORCA", "JTO", "PYTH", "DRIFT", "KMNO", "MET", "RENDER", "HNT", "IO", "NOS", "MOBILE", "W", "TNSR", "MPLX", "JLP", "LINK", "GRASS"]);
const MEME_SYMBOLS = new Set(["BONK", "WIF", "$WIF", "TRUMP", "PENGU", "POPCAT", "FARTCOIN", "PUMP", "PNUT", "MOODENG", "GOAT", "MEW", "BOME", "JELLYJELLY", "SPX", "MELANIA", "AI16Z", "ACT", "GIGA"]);
const RWA_WRAPPED_SYMBOLS = new Set(["CBBTC", "WBTC", "ETH", "WETH", "TBTC", "ZBTC", "ONDO", "PAXG", "XAUT", "TSLAX", "NVDAX", "AAPLX", "SPYX", "QQQX", "MSTRX", "COINX", "AMZNX", "METAX"]);

export function classifySolanaSymbol(symbol: string | null | undefined, name?: string | null): WalletSector {
  const sym = (symbol || "").toUpperCase().replace(/^\$/, "").trim();
  const nm = (name || "").toLowerCase();
  if (CORE_SOL_SYMBOLS.has(sym)) return "Core SOL & LST";
  if (STABLE_SYMBOLS.has(sym) || nm.includes("usd coin") || nm.includes("tether")) return "Stablecoins";
  if (RWA_WRAPPED_SYMBOLS.has(sym) || nm.includes("xstock") || nm.includes("wrapped bitcoin")) return "RWA & Wrapped";
  if (DEFI_INFRA_SYMBOLS.has(sym)) return "DeFi & Infra";
  if (MEME_SYMBOLS.has(sym) || nm.includes("dogwifhat") || nm.includes("bonk") || nm.includes("pepe") || nm.includes("cat")) return "Solana Memes";
  return "Long-Tail";
}

export function normalizeSolanaLeaders(coins: RawMarketCoin[]): SolanaLeaderCoin[] {
  return coins
    .filter((c) => (c.market_cap ?? 0) > 0)
    .map((c) => ({
      id: c.id,
      symbol: (c.symbol || "").toUpperCase(),
      name: c.name,
      priceUsd: c.current_price ?? 0,
      marketCapUsd: c.market_cap ?? 0,
      volume24hUsd: c.total_volume ?? 0,
      change24hPct: Number((c.price_change_percentage_24h ?? 0).toFixed(2)),
      change7dPct: Number((c.price_change_percentage_7d_in_currency ?? 0).toFixed(2)),
      sector: classifySolanaSymbol(c.symbol, c.name),
    }));
}

export function computeWalletTilt(
  walletAddress: string,
  totalValueUsd: number,
  totalHoldings: number,
  balances: Array<{ symbol?: string | null; name?: string | null; value_usd?: string | null }>,
  narratives: NarrativeMetric[]
): WalletTiltReport {
  const sectorMap = new Map<WalletSector, { valueUsd: number; count: number; assets: Array<{ sym: string; val: number }> }>();
  const allSectors: WalletSector[] = [
    "Core SOL & LST",
    "Stablecoins",
    "DeFi & Infra",
    "Solana Memes",
    "RWA & Wrapped",
    "Long-Tail",
  ];
  for (const s of allSectors) sectorMap.set(s, { valueUsd: 0, count: 0, assets: [] });

  const positiveValues: number[] = [];
  let sumParsed = 0;

  for (const b of balances) {
    const val = Number(b.value_usd || 0);
    if (!Number.isFinite(val) || val <= 0.01) continue;
    positiveValues.push(val);
    sumParsed += val;
    const sector = classifySolanaSymbol(b.symbol, b.name);
    const bucket = sectorMap.get(sector)!;
    bucket.valueUsd += val;
    bucket.count += 1;
    bucket.assets.push({ sym: (b.symbol || "TOKEN").slice(0, 14), val });
  }

  const denom = Math.max(totalValueUsd, sumParsed, 1);
  const slices: WalletSectorSlice[] = allSectors
    .map((sector) => {
      const bucket = sectorMap.get(sector)!;
      const topAssets = bucket.assets
        .sort((a, b) => b.val - a.val)
        .slice(0, 3)
        .map((a) => a.sym);
      return {
        sector,
        valueUsd: Number(bucket.valueUsd.toFixed(2)),
        weightPct: Number(((bucket.valueUsd / denom) * 100).toFixed(1)),
        assetCount: bucket.count,
        topAssets,
      };
    })
    .filter((s) => s.valueUsd > 0)
    .sort((a, b) => b.valueUsd - a.valueUsd);

  positiveValues.sort((a, b) => b - a);
  const top3Sum = positiveValues.slice(0, 3).reduce((acc, v) => acc + v, 0);
  const concentrationTop3Pct = Number(((top3Sum / denom) * 100).toFixed(1));
  const dominantSector: WalletSector = slices[0]?.sector ?? "Core SOL & LST";

  const topNarrative = narratives[0];
  let alignmentSummary = `Dominant allocation sits in ${dominantSector} (${slices[0]?.weightPct ?? 0}% of tracked value).`;
  if (topNarrative) {
    alignmentSummary += ` Current 24h market inflow leader is ${topNarrative.name} (${topNarrative.change24hPct >= 0 ? "+" : ""}${topNarrative.change24hPct}% vs SOL ${topNarrative.alphaVsSolPct >= 0 ? "+" : ""}${topNarrative.alphaVsSolPct}% alpha).`;
  }

  return {
    walletAddress,
    totalValueUsd: Number(Math.max(totalValueUsd, sumParsed).toFixed(2)),
    totalHoldings,
    slices,
    dominantSector,
    alignmentSummary,
    concentrationTop3Pct,
  };
}
