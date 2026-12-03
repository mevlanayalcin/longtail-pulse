import {
  cgFetch,
  type ApiReceipt,
  type RawCategoryItem,
  type RawMarketCoin,
  type RawOhlcvResponse,
  type RawPoolItem,
  type RawPoolResponse,
} from "@/lib/coingecko/client";
import {
  buildNormalizedOhlcvCurve,
  computeAgeBucketDecay,
  computeCohortComparison,
  computeVenueSurvival,
  normalizePool,
  type AgeBucketMetric,
  type CohortComparison,
  type NormalizedPool,
  type OhlcvNormalizedCurve,
  type VenueSurvivalMetrics,
} from "@/lib/analytics/survival";
import {
  computeNarrativeRotation,
  normalizeSolanaLeaders,
  type NarrativeMetric,
  type SolanaLeaderCoin,
} from "@/lib/analytics/narratives";
import { buildEditorialBundle, type EditorialBundle } from "@/lib/analytics/media";
import { appendPulseHistory, loadPulseHistory, type HistoricalSnapshotRow } from "@/lib/analytics/history";

export interface PulseSnapshot {
  generatedAtUtc: string;
  solPriceUsd: number;
  solChange24hPct: number;
  poolCount: number;
  venues: VenueSurvivalMetrics[];
  cohorts: CohortComparison[];
  ageBuckets: AgeBucketMetric[];
  curves: OhlcvNormalizedCurve[];
  pools: NormalizedPool[];
  narratives: NarrativeMetric[];
  solanaLeaders: SolanaLeaderCoin[];
  editorial: EditorialBundle;
  receipts: ApiReceipt[];
  history: HistoricalSnapshotRow[];
}

export async function loadPulseSnapshot(): Promise<PulseSnapshot> {
  const receipts: ApiReceipt[] = [];

  const [
    solSimple,
    pumpswapRes,
    raydiumRes,
    meteoraRes,
    orcaRes,
    newPoolsRes,
    trendingRes,
    categoriesRes,
    solanaMarketsRes,
  ] = await Promise.all([
    cgFetch<{ solana?: { usd?: number; usd_24h_change?: number } }>(
      "/simple/price?ids=solana&vs_currencies=usd&include_24hr_change=true",
      { ttlMs: 30_000, receiptId: "sol-benchmark" }
    ),
    cgFetch<RawPoolResponse>(
      "/onchain/pools/megafilter?networks=solana&dexes=pumpswap&sort=h24_volume_usd_desc&page=1",
      { ttlMs: 60_000, receiptId: "megafilter-pumpswap" }
    ),
    cgFetch<RawPoolResponse>(
      "/onchain/pools/megafilter?networks=solana&dexes=raydium,raydium-clmm&sort=h24_volume_usd_desc&page=1",
      { ttlMs: 60_000, receiptId: "megafilter-raydium" }
    ),
    cgFetch<RawPoolResponse>(
      "/onchain/pools/megafilter?networks=solana&dexes=meteora,meteora-damm-v2&sort=h24_volume_usd_desc&page=1",
      { ttlMs: 60_000, receiptId: "megafilter-meteora" }
    ),
    cgFetch<RawPoolResponse>(
      "/onchain/pools/megafilter?networks=solana&dexes=orca&sort=h24_volume_usd_desc&page=1",
      { ttlMs: 60_000, receiptId: "megafilter-orca" }
    ),
    cgFetch<RawPoolResponse>("/onchain/networks/solana/new_pools?page=1", {
      ttlMs: 45_000,
      receiptId: "solana-new-pools",
    }),
    cgFetch<RawPoolResponse>("/onchain/networks/solana/trending_pools?page=1", {
      ttlMs: 45_000,
      receiptId: "solana-trending-pools",
    }),
    cgFetch<RawCategoryItem[]>("/coins/categories?order=market_cap_desc", {
      ttlMs: 90_000,
      receiptId: "coins-categories",
    }),
    cgFetch<RawMarketCoin[]>(
      "/coins/markets?vs_currency=usd&category=solana-ecosystem&order=market_cap_desc&per_page=24&page=1&sparkline=false&price_change_percentage=24h,7d",
      { ttlMs: 90_000, receiptId: "solana-ecosystem-markets" }
    ),
  ]);

  receipts.push(
    solSimple.receipt,
    pumpswapRes.receipt,
    raydiumRes.receipt,
    meteoraRes.receipt,
    orcaRes.receipt,
    newPoolsRes.receipt,
    trendingRes.receipt,
    categoriesRes.receipt,
    solanaMarketsRes.receipt
  );

  const solPriceUsd = solSimple.data.solana?.usd ?? 0;
  const solChange24hPct = Number((solSimple.data.solana?.usd_24h_change ?? 0).toFixed(2));

  const trendingAddresses = new Set<string>(
    (trendingRes.data.data || []).map((p) => p.attributes?.address).filter(Boolean) as string[]
  );

  const dedup = new Map<string, RawPoolItem>();
  for (const list of [
    pumpswapRes.data.data,
    raydiumRes.data.data,
    meteoraRes.data.data,
    orcaRes.data.data,
    newPoolsRes.data.data,
    trendingRes.data.data,
  ]) {
    for (const item of list || []) {
      const addr = item.attributes?.address;
      if (addr && !dedup.has(addr)) dedup.set(addr, item);
    }
  }

  const nowMs = Date.now();
  const pools = Array.from(dedup.values())
    .map((item) => normalizePool(item, { nowMs, trendingAddresses }))
    .filter((p): p is NormalizedPool => p !== null)
    .sort((a, b) => b.volume24hUsd - a.volume24hUsd);

  const venues = computeVenueSurvival(pools);
  const cohorts = computeCohortComparison(pools);
  const ageBuckets = computeAgeBucketDecay(pools);
  const narratives = computeNarrativeRotation(categoriesRes.data || [], solChange24hPct);
  const solanaLeaders = normalizeSolanaLeaders(solanaMarketsRes.data || []);

  // Pick top representative long-tail pool from each of the 4 venues for distinct 14d OHLCV survival curves
  const coreMajors = new Set(["SOL", "WSOL", "USDC", "USDT", "USD1", "PYUSD", "JITOSOL", "MSOL", "BNSOL"]);
  const usedBases = new Set<string>();
  const repPools: NormalizedPool[] = [];
  for (const venueName of ["PumpSwap", "Raydium", "Meteora", "Orca"] as const) {
    const venuePools = pools.filter((p) => p.venue === venueName && p.reserveUsd >= 15_000 && p.volume24hUsd > 5_000);
    const candidate =
      venuePools.find((p) => !coreMajors.has(p.baseSymbol.toUpperCase()) && !usedBases.has(p.baseSymbol.toUpperCase()) && (p.ageHours === null || p.ageHours >= 72)) ||
      venuePools.find((p) => !coreMajors.has(p.baseSymbol.toUpperCase()) && !usedBases.has(p.baseSymbol.toUpperCase())) ||
      venuePools.find((p) => !usedBases.has(p.baseSymbol.toUpperCase())) ||
      venuePools[0];
    if (candidate) {
      usedBases.add(candidate.baseSymbol.toUpperCase());
      repPools.push(candidate);
    }
  }

  const curves = await Promise.all(
    repPools.map(async (pool) => {
      try {
        const res = await cgFetch<RawOhlcvResponse>(
          `/onchain/networks/solana/pools/${pool.address}/ohlcv/day?aggregate=1&limit=14`,
          { ttlMs: 120_000, receiptId: `ohlcv-${pool.venue.toLowerCase()}` }
        );
        receipts.push(res.receipt);
        return buildNormalizedOhlcvCurve(
          pool.address,
          pool.name,
          pool.venue,
          res.data.data?.attributes?.ohlcv_list || []
        );
      } catch {
        return buildNormalizedOhlcvCurve(pool.address, pool.name, pool.venue, []);
      }
    })
  );

  const generatedAtUtc = new Date().toISOString();
  const editorial = buildEditorialBundle({
    venues,
    cohorts,
    narratives,
    pools,
    solPriceUsd,
    solChange24hPct,
    generatedAtUtc,
  });

  const snap: PulseSnapshot = {
    generatedAtUtc,
    solPriceUsd,
    solChange24hPct,
    poolCount: pools.length,
    venues,
    cohorts,
    ageBuckets,
    curves: curves.filter((c) => c.points.length >= 2),
    pools,
    narratives,
    solanaLeaders,
    editorial,
    receipts,
    history: [],
  };
  appendPulseHistory(snap, 25);
  snap.history = loadPulseHistory(168);
  return snap;
}
