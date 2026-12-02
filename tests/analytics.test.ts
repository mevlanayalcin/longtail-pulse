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
