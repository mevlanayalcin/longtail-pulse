import { describe, expect, it } from "vitest";
import {
  buildNormalizedOhlcvCurve,
  computeCohortComparison,
  computeVenueSurvival,
  normalizePool,
} from "../src/lib/analytics/survival";
import {
  classifySolanaSymbol,
  computeNarrativeRotation,
  computeWalletTilt,
} from "../src/lib/analytics/narratives";
import {
  buildEditorialBundle,
  renderNarrativeCardSvg,
  renderSurvivalCardSvg,
} from "../src/lib/analytics/media";
import type { RawPoolItem } from "../src/lib/coingecko/client";

function makeRawPool(overrides: Partial<RawPoolItem["attributes"]> & { dexId?: string; address: string }): RawPoolItem {
  return {
    id: `solana_${overrides.address}`,
    type: "pool",
    attributes: {
      address: overrides.address,
      name: overrides.name ?? "BONK / SOL",
      base_token_price_usd: overrides.base_token_price_usd ?? "0.00002",
      reserve_in_usd: overrides.reserve_in_usd ?? "150000",
      volume_usd: overrides.volume_usd ?? { h24: "420000" },
      price_change_percentage: overrides.price_change_percentage ?? { h1: "1.2", h6: "3.4", h24: "8.5" },
      transactions: overrides.transactions ?? { h24: { buys: 620, sells: 380 } },
      pool_created_at: overrides.pool_created_at ?? "2026-10-01T00:00:00Z",
    },
    relationships: {
      dex: { data: { id: overrides.dexId ?? "pumpswap" } },
      base_token: { data: { id: "solana_DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263" } },
    },
  };
}

describe("LongTail Pulse quantitative analytics", () => {
  it("strips spoofed >$300M fake-LP tokens while retaining legitimate pools", () => {
    const spoof = makeRawPool({
      address: "SpoofPool111",
      name: "FAKECOIN / SOL",
      reserve_in_usd: "950000000",
    });
    const legit = makeRawPool({
      address: "LegitPool111",
      name: "SOL / USDC",
      reserve_in_usd: "450000000",
    });
    expect(normalizePool(spoof)).toBeNull();
    expect(normalizePool(legit)).not.toBeNull();
  });

  it("computes venue survival, graveyard share, and fresh vs established attrition", () => {
    const nowMs = Date.parse("2026-12-02T12:00:00Z");
    const pools = [
      normalizePool(makeRawPool({ address: "A", dexId: "pumpswap", reserve_in_usd: "2200", price_change_percentage: { h24: "-68" }, pool_created_at: "2026-12-02T00:00:00Z" }), { nowMs })!,
      normalizePool(makeRawPool({ address: "B", dexId: "pumpswap", reserve_in_usd: "80000", price_change_percentage: { h24: "12" }, pool_created_at: "2026-12-01T12:00:00Z" }), { nowMs })!,
      normalizePool(makeRawPool({ address: "C", dexId: "raydium-clmm", reserve_in_usd: "540000", price_change_percentage: { h24: "4" }, pool_created_at: "2026-09-01T00:00:00Z" }), { nowMs })!,
    ];

    const venues = computeVenueSurvival(pools);
    const pump = venues.find((v) => v.venue === "PumpSwap")!;
    const ray = venues.find((v) => v.venue === "Raydium")!;
    expect(pump.liquidSurvivalPct).toBe(50);
    expect(pump.graveyardPct).toBe(50);
    expect(ray.liquidSurvivalPct).toBe(100);
    expect(ray.graveyardPct).toBe(0);

    const cohorts = computeCohortComparison(pools);
    expect(cohorts[0].poolCount).toBe(2);
    expect(cohorts[0].graveyardPct).toBe(50);
    expect(cohorts[1].poolCount).toBe(1);
    expect(cohorts[1].liquidSurvivalPct).toBe(100);
  });

  it("computes normalized 14d OHLCV drawdown and retention from peak", () => {
    const curve = buildNormalizedOhlcvCurve("PoolX", "TOKEN / SOL", "PumpSwap", [
      [1764000000, 1.0, 1.0, 0.9, 1.0, 1000],
      [1764086400, 1.0, 2.0, 1.0, 1.8, 2000],
      [1764172800, 1.8, 1.8, 1.0, 1.2, 1500],
    ]);
    expect(curve.points).toHaveLength(3);
    expect(curve.points[0].indexed).toBe(100);
    expect(curve.maxDrawdownPct).toBe(-50);
    expect(curve.retentionFromPeakPct).toBe(60);
  });

  it("computes narrative alpha vs SOL and wallet sector tilt", () => {
    const narratives = computeNarrativeRotation(
      [
        { id: "real-world-assets-rwa", name: "RWA", market_cap: 70e9, volume_24h: 3.5e9, market_cap_change_24h: 8.0, top_3_coins_id: ["ondo"] },
        { id: "solana-meme-coins", name: "Solana Meme", market_cap: 2e9, volume_24h: 0.4e9, market_cap_change_24h: -5.0, top_3_coins_id: ["bonk"] },
      ],
      -1.0
    );
    expect(narratives[0].id).toBe("real-world-assets-rwa");
    expect(narratives[0].alphaVsSolPct).toBe(9.0);
    expect(narratives[0].signal).toBe("INFLOW_LEADER");
    expect(narratives[1].signal).toBe("HIGH_VELOCITY");

    expect(classifySolanaSymbol("JitoSOL")).toBe("Core SOL & LST");
    expect(classifySolanaSymbol("USDC")).toBe("Stablecoins");
    expect(classifySolanaSymbol("TSLAx", "Tesla xStock")).toBe("RWA & Wrapped");

    const tilt = computeWalletTilt(
      "2AQdpHJ2JpcEgPiATUXjQxA8QmafFegfQwSLWSprPicm",
      1000,
      3,
      [
        { symbol: "SOL", value_usd: "600" },
        { symbol: "USDC", value_usd: "300" },
        { symbol: "BONK", value_usd: "100" },
      ],
      narratives
    );
    expect(tilt.dominantSector).toBe("Core SOL & LST");
    expect(tilt.concentrationTop3Pct).toBe(100);
  });

  it("enforces <=280-char X thread posts and produces valid SVG publication cards", () => {
    const nowMs = Date.parse("2026-12-02T12:00:00Z");
    const pools = [
      normalizePool(makeRawPool({ address: "P1", dexId: "pumpswap" }), { nowMs })!,
      normalizePool(makeRawPool({ address: "P2", dexId: "raydium" }), { nowMs })!,
    ];
    const venues = computeVenueSurvival(pools);
    const cohorts = computeCohortComparison(pools);
    const narratives = computeNarrativeRotation(
      [{ id: "real-world-assets-rwa", name: "Real World Assets (RWA)", market_cap: 70e9, volume_24h: 2e9, market_cap_change_24h: 4.5, top_3_coins_id: [] }],
      1.0
    );

    const bundle = buildEditorialBundle({
      venues,
      cohorts,
      narratives,
      pools,
      solPriceUsd: 142.5,
      solChange24hPct: 1.0,
      generatedAtUtc: "2026-12-02T12:00:00Z",
    });

    expect(bundle.xThread).toHaveLength(5);
    for (const post of bundle.xThread) {
      expect(post.length).toBeLessThanOrEqual(280);
    }
    expect(bundle.markdownBrief).toContain("CoinGecko Analyst API");
    expect(bundle.csvDataset.split("\n")).toHaveLength(3);

    const survSvg = renderSurvivalCardSvg({
      venues,
      cohorts,
      solPriceUsd: 142.5,
      solChange24hPct: 1.0,
      poolCount: 2,
      generatedAtUtc: "2026-12-02T12:00:00Z",
    });
    expect(survSvg).toContain("<svg");
    expect(survSvg).toContain("</svg>");

    const narrSvg = renderNarrativeCardSvg({
      narratives,
      solPriceUsd: 142.5,
      solChange24hPct: 1.0,
      generatedAtUtc: "2026-12-02T12:00:00Z",
    });
    expect(narrSvg).toContain("<svg");
    expect(narrSvg).toContain("Real World Assets");
  });
});

import { buildHistoryRow, renderPulseRssXml } from "../src/lib/analytics/history";

describe("LongTail Pulse RSS 2.0 syndication feed", () => {
  it("renders valid RSS 2.0 XML containing live headline and CoinGecko attribution", () => {
    const xml = renderPulseRssXml(
      {
        generatedAtUtc: "2026-12-02T12:00:00Z",
        solPriceUsd: 72.5,
        solChange24hPct: -1.5,
        poolCount: 100,
        venues: [
          {
            venue: "PumpSwap",
            poolCount: 40,
            totalVolume24hUsd: 250_000_000,
            medianReserveUsd: 5_000,
            medianTurnover: 4.2,
            liquidSurvivalPct: 30,
            momentumRetentionPct: 45,
            graveyardPct: 70,
            avgBuyPressurePct: 52,
            medianChange24h: -25,
          },
        ],
        cohorts: [],
        ageBuckets: [],
        curves: [],
        pools: [],
        narratives: [],
        solanaLeaders: [],
        editorial: {
          headline: "Solana Liquidity Pulse: PumpSwap leads 24h DEX flow",
          generatedAtUtc: "2026-12-02T12:00:00Z",
          xThread: [],
          markdownBrief: "",
          csvDataset: "",
        },
        receipts: [],
        history: [],
      },
      []
    );
    expect(xml).toContain("<rss version=\"2.0\">");
    expect(xml).toContain("CoinGecko Analyst API");
    expect(xml).toContain("PumpSwap leads 24h DEX flow");
  });
});

describe("RSS GUID uniqueness & formatting", () => {
  it("never emits duplicate <guid> items even when history contains matching timestamps", () => {
    const snap = {
      generatedAtUtc: "2026-12-02T12:46:29.328Z",
      solPriceUsd: 72.3,
      solChange24hPct: -1.2,
      poolCount: 112,
      venues: [],
      cohorts: [],
      ageBuckets: [],
      curves: [],
      pools: [],
      narratives: [],
      solanaLeaders: [],
      editorial: { headline: "Test Headline", generatedAtUtc: "2026-12-02T12:46:29.328Z", xThread: [], markdownBrief: "", csvDataset: "" },
      receipts: [],
      history: [],
    };
    const dupHistory = [
      { timestamp: "2026-12-02T12:46:29.328Z", solPriceUsd: 72.3, poolCount: 112, overallLiquidSurvivalPct: 63, overallGraveyardPct: 33, pumpswapGraveyardPct: 72, freshMedianLpUsd: 2388, matureMedianLpUsd: 1288993, topNarrative: "RWA", topNarrativeAlphaPct: 5 },
      { timestamp: "2026-12-02T11:46:00.000Z", solPriceUsd: 72.1, poolCount: 110, overallLiquidSurvivalPct: 64, overallGraveyardPct: 32, pumpswapGraveyardPct: 70, freshMedianLpUsd: 2500, matureMedianLpUsd: 1300000, topNarrative: "RWA", topNarrativeAlphaPct: 4 },
      { timestamp: "2026-12-02T11:46:45.000Z", solPriceUsd: 72.1, poolCount: 110, overallLiquidSurvivalPct: 64, overallGraveyardPct: 32, pumpswapGraveyardPct: 70, freshMedianLpUsd: 2500, matureMedianLpUsd: 1300000, topNarrative: "RWA", topNarrativeAlphaPct: 4 },
    ];
    const xml = renderPulseRssXml(snap, dupHistory);
    const guids = Array.from(xml.matchAll(/<guid[^>]*>([^<]+)<\/guid>/g)).map((m) => m[1]);
    expect(guids.length).toBe(new Set(guids).size);
    expect(xml).toContain("$2.5K");
    expect(xml).toContain("$1.30M");
  });
});

import { computeAgeBucketDecay } from "../src/lib/analytics/survival";
import { renderCohortCardSvg } from "../src/lib/analytics/media";

describe("5-Bucket Solana Lifecycle Attrition & Cohort Card", () => {
  it("buckets pools from 0-6h to 14d+ and renders valid 1200x630 cohort SVG", () => {
    const nowMs = Date.parse("2026-12-03T18:00:00Z");
    const pools = [
      normalizePool(makeRawPool({ address: "H1", dexId: "pumpswap", reserve_in_usd: "1500", price_change_percentage: { h24: "-65" }, pool_created_at: "2026-12-03T15:00:00Z" }), { nowMs })!,
      normalizePool(makeRawPool({ address: "D20", dexId: "raydium", reserve_in_usd: "900000", price_change_percentage: { h24: "4" }, pool_created_at: "2026-10-01T00:00:00Z" }), { nowMs })!,
    ];
    const buckets = computeAgeBucketDecay(pools);
    expect(buckets).toHaveLength(5);
    expect(buckets[0].key).toBe("H0_6");
    expect(buckets[0].graveyardPct).toBe(100);
    expect(buckets[4].key).toBe("D14_PLUS");
    expect(buckets[4].liquidSurvivalPct).toBe(100);

    const svg = renderCohortCardSvg({
      buckets,
      solPriceUsd: 68.0,
      poolCount: 2,
      archiveHours: 34,
      generatedAtUtc: "2026-12-03T18:00:00Z",
    });
    expect(svg).toContain("<svg");
    expect(svg).toContain("34 HOURLY ARCHIVES");
    expect(svg).toContain("Data provided by CoinGecko API");
  });
});

describe("Mutually exclusive survival and dust turnover guard", () => {
  it("never double-counts a >=$25K crashed GRAVEYARD pool as liquid survival and zeroes turnover on <$100 dust LP", () => {
    const nowMs = Date.parse("2026-12-03T18:00:00Z");
    const crashedBigLp = normalizePool(
      makeRawPool({
        address: "CrashBig1",
        dexId: "pumpswap",
        reserve_in_usd: "60000",
        price_change_percentage: { h24: "-70" },
        pool_created_at: "2026-12-02T12:00:00Z",
      }),
      { nowMs }
    )!;
    const dustPool = normalizePool(
      makeRawPool({
        address: "Dust1",
        dexId: "pumpswap",
        reserve_in_usd: "0.00001",
        volume_usd: { h24: "80000" },
        price_change_percentage: { h24: "-90" },
        pool_created_at: "2026-12-03T10:00:00Z",
      }),
      { nowMs }
    )!;
    expect(dustPool.turnoverRatio).toBe(0);
    const buckets = computeAgeBucketDecay([crashedBigLp, dustPool]);
    for (const b of buckets) {
      expect(b.liquidSurvivalPct + b.graveyardPct).toBeLessThanOrEqual(100);
    }
  });

  it("preserves missing cohort & narrative observations as null (never 0) in history and RSS", () => {
    const emptySnap = {
      generatedAtUtc: "2026-12-11T17:00:00.000Z",
      solPriceUsd: 57.0,
      solChange24hPct: -2.0,
      poolCount: 0,
      venues: [],
      cohorts: [],
      ageBuckets: [],
      curves: [],
      pools: [],
      narratives: [],
      solanaLeaders: [],
      editorial: { headline: "Snapshot", generatedAtUtc: "2026-12-11T17:00:00.000Z", xThread: [], markdownBrief: "", csvDataset: "" },
      receipts: [],
      history: [],
    };
    const row = buildHistoryRow(emptySnap);
    expect(row.overallLiquidSurvivalPct).toBeNull();
    expect(row.overallGraveyardPct).toBeNull();
    expect(row.pumpswapGraveyardPct).toBeNull();
    expect(row.freshMedianLpUsd).toBeNull();
    expect(row.matureMedianLpUsd).toBeNull();
    expect(row.topNarrative).toBeNull();
    expect(row.topNarrativeAlphaPct).toBeNull();

    const xml = renderPulseRssXml({ ...emptySnap, generatedAtUtc: "2026-12-11T18:00:00.000Z" }, [row]);
    expect(xml).toContain("unavailable Liquid");
    expect(xml).toContain("Overall liquid survival unavailable");
    expect(xml).toContain("PumpSwap graveyard unavailable");
    expect(xml).toContain("Fresh &lt;=72h median LP unavailable");
    expect(xml).toContain("Narrative leader: unavailable (unavailable vs SOL)");
  });
});
