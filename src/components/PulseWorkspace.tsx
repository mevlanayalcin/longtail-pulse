"use client";

import React, { useEffect, useMemo, useState } from "react";
import { useWallet } from "@solana/wallet-adapter-react";
import { WalletMultiButton } from "@solana/wallet-adapter-react-ui";
import {
  Activity,
  ArrowUpRight,
  Check,
  Code2,
  Copy,
  Download,
  FileSpreadsheet,
  Layers,
  Newspaper,
  RefreshCw,
  Search,
  Sparkles,
  TrendingDown,
  TrendingUp,
  Wallet,
  X,
} from "lucide-react";
import type { PulseSnapshot } from "@/lib/analytics/data-loader";
import type { NormalizedPool, VenueFamily } from "@/lib/analytics/survival";
import type { WalletTiltReport } from "@/lib/analytics/narratives";
import type { SolanaTelemetry } from "@/lib/solana/rpc";
import { CandleChart, type CandlePoint } from "@/components/CandleChart";

type DeskTab = "survival" | "narratives" | "studio";

interface PoolDeepDive {
  pool: NormalizedPool;
  candles: CandlePoint[];
  curve: {
    maxDrawdownPct: number;
    retentionFromPeakPct: number;
    currentIndexed: number;
  };
}

const PRESET_WALLETS = [
  {
    label: "Institutional Whale (cbBTC / SOL / USDC)",
    address: "2AQdpHJ2JpcEgPiATUXjQxA8QmafFegfQwSLWSprPicm",
  },
  {
    label: "Large Solana Reserve (SOL / BNSOL / RENDER)",
    address: "9WzDXwBbmkg8ZTbNMqUxvQRAyrZzDsGYdLVL9zYtAWWM",
  },
];

const CURVE_COLORS: Record<string, string> = {
  PumpSwap: "#C4452B",
  Raydium: "#1E4D8C",
  Meteora: "#1B6B4A",
  Orca: "#B45309",
};

function fmtUsd(n: number): string {
  if (n >= 1e9) return `$${(n / 1e9).toFixed(2)}B`;
  if (n >= 1e6) return `$${(n / 1e6).toFixed(2)}M`;
  if (n >= 1e3) return `$${(n / 1e3).toFixed(1)}K`;
  if (n >= 1) return `$${n.toFixed(2)}`;
  if (n > 0) return `$${n.toPrecision(3)}`;
  return "$0";
}

function fmtPct(n: number, signed = false): string {
  const s = signed && n > 0 ? "+" : "";
  return `${s}${n.toFixed(1)}%`;
}

function statusPillClass(status: NormalizedPool["status"]): string {
  switch (status) {
    case "THRIVING":
      return "bg-[#E6F4EC] text-[#145338] border-[#B7DFC8]";
    case "SURVIVING":
      return "bg-[#EBF2FA] text-[#1E4D8C] border-[#C5D8EE]";
    case "STRESSED":
      return "bg-[#FEF3E2] text-[#9A4A07] border-[#F3D19E]";
    case "GRAVEYARD":
      return "bg-[#FCEAE6] text-[#A1301B] border-[#F2BEB3]";
  }
}

export function PulseWorkspace({
  initialSnapshot,
  initialTelemetry,
}: {
  initialSnapshot: PulseSnapshot;
  initialTelemetry: SolanaTelemetry | null;
}) {
  const { publicKey } = useWallet();
  const [snap, setSnap] = useState<PulseSnapshot>(initialSnapshot);
  const [telemetry, setTelemetry] = useState<SolanaTelemetry | null>(initialTelemetry);
  const [activeDesk, setActiveDesk] = useState<DeskTab>("survival");
  const [refreshing, setRefreshing] = useState(false);

  // Survival filters & pool drawer
  const [venueFilter, setVenueFilter] = useState<VenueFamily | "ALL">("ALL");
  const [statusFilter, setStatusFilter] = useState<NormalizedPool["status"] | "ALL">("ALL");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedPool, setSelectedPool] = useState<PoolDeepDive | null>(null);
  const [loadingPool, setLoadingPool] = useState(false);

  // Wallet Tilt scanner
  const [walletInput, setWalletInput] = useState(PRESET_WALLETS[0].address);
  const [walletReport, setWalletReport] = useState<WalletTiltReport | null>(null);
  const [loadingWallet, setLoadingWallet] = useState(false);
  const [walletError, setWalletError] = useState<string | null>(null);

  // Media & Embed Studio
  const [embedKind, setEmbedKind] = useState<"survival" | "narrative">("survival");
  const [embedTheme, setEmbedTheme] = useState<"editorial" | "dark">("editorial");
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [originUrl, setOriginUrl] = useState("https://pulse.94-237-97-125.sslip.io");

  useEffect(() => {
    if (typeof window !== "undefined") {
      setOriginUrl(window.location.origin);
    }
  }, []);

  useEffect(() => {
    if (publicKey) {
      const addr = publicKey.toBase58();
      setWalletInput(addr);
      void analyzeWallet(addr);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [publicKey]);

  const overallLiquidSurvival = useMemo(() => {
    if (snap.pools.length === 0) return 0;
    const ok = snap.pools.filter((p) => p.reserveUsd >= 25_000).length;
    return Number(((ok / snap.pools.length) * 100).toFixed(1));
  }, [snap.pools]);

  const overallGraveyard = useMemo(() => {
    if (snap.pools.length === 0) return 0;
    const dead = snap.pools.filter((p) => p.status === "GRAVEYARD").length;
    return Number(((dead / snap.pools.length) * 100).toFixed(1));
  }, [snap.pools]);

  const filteredPools = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return snap.pools.filter((p) => {
      if (venueFilter !== "ALL" && p.venue !== venueFilter) return false;
      if (statusFilter !== "ALL" && p.status !== statusFilter) return false;
      if (q && !p.name.toLowerCase().includes(q) && !p.address.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [snap.pools, venueFilter, statusFilter, searchQuery]);

  async function refreshAll() {
    setRefreshing(true);
    try {
      const [pulseRes, telRes] = await Promise.all([
        fetch("/api/pulse", { cache: "no-store" }),
        fetch("/api/solana/telemetry", { cache: "no-store" }),
      ]);
      if (pulseRes.ok) {
        setSnap((await pulseRes.json()) as PulseSnapshot);
      }
      if (telRes.ok) {
        setTelemetry((await telRes.json()) as SolanaTelemetry);
      }
    } finally {
      setRefreshing(false);
    }
  }

  async function inspectPool(address: string) {
    setLoadingPool(true);
    try {
      const res = await fetch(`/api/pool/${address}`, { cache: "no-store" });
      if (res.ok) {
        const payload = (await res.json()) as PoolDeepDive;
        setSelectedPool(payload);
      }
    } finally {
      setLoadingPool(false);
    }
  }

  async function analyzeWallet(addrOverride?: string) {
    const target = (addrOverride ?? walletInput).trim();
    if (!target) return;
    setLoadingWallet(true);
    setWalletError(null);
    try {
      const res = await fetch(`/api/wallet-tilt?address=${encodeURIComponent(target)}`, {
        cache: "no-store",
      });
      const json = (await res.json()) as { report?: WalletTiltReport; error?: string };
      if (!res.ok || !json.report) {
        setWalletError(json.error || "Failed to load wallet breakdown");
      } else {
        setWalletReport(json.report);
      }
    } catch {
      setWalletError("Network error querying CoinGecko wallet balances.");
    } finally {
      setLoadingWallet(false);
    }
  }

  function copyText(key: string, text: string) {
    if (typeof navigator !== "undefined" && navigator.clipboard) {
      void navigator.clipboard.writeText(text);
    }
    setCopiedKey(key);
    setTimeout(() => setCopiedKey((cur) => (cur === key ? null : cur)), 2000);
  }

  function downloadCsv() {
    const blob = new Blob([snap.editorial.csvDataset], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `longtail-pulse-solana-${snap.generatedAtUtc.slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  async function downloadPngFromSvg(cardPath: string, filename: string) {
    const res = await fetch(cardPath, { cache: "no-store" });
    const svgText = await res.text();
    const img = new Image();
    const svgBlob = new Blob([svgText], { type: "image/svg+xml;charset=utf-8" });
    const url = URL.createObjectURL(svgBlob);
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error("SVG render failed"));
      img.src = url;
    });
    const canvas = document.createElement("canvas");
    canvas.width = 2400;
    canvas.height = 1260;
    const ctx = canvas.getContext("2d");
    if (ctx) {
      ctx.drawImage(img, 0, 0, 2400, 1260);
      const pngUrl = canvas.toDataURL("image/png");
      const a = document.createElement("a");
      a.href = pngUrl;
      a.download = filename;
      a.click();
    }
    URL.revokeObjectURL(url);
  }

  // Build SVG polyline geometry for normalized 14d curves
  const curveChart = useMemo(() => {
    const allIndexed = snap.curves.flatMap((c) => c.points.map((p) => p.indexed));
    const minVal = Math.max(0, Math.min(80, ...allIndexed));
    const maxVal = Math.max(120, ...allIndexed);
    const span = Math.max(20, maxVal - minVal);
    const W = 560;
    const H = 220;
    const padL = 44;
    const padR = 16;
    const padT = 16;
    const padB = 28;
    const innerW = W - padL - padR;
    const innerH = H - padT - padB;

    const toY = (v: number) => padT + innerH - ((v - minVal) / span) * innerH;
    const series = snap.curves.map((curve) => {
      const n = Math.max(1, curve.points.length - 1);
      const pts = curve.points
        .map((pt, i) => {
          const x = padL + (i / n) * innerW;
          const y = toY(pt.indexed);
          return `${x.toFixed(1)},${y.toFixed(1)}`;
        })
        .join(" ");
      return {
        ...curve,
        polyline: pts,
        color: CURVE_COLORS[curve.venue] || "#151412",
      };
    });

    return { W, H, padL, padR, padT, padB, minVal, maxVal, toY, series };
  }, [snap.curves]);

  const embedPath = `/embed/${embedKind}?theme=${embedTheme}`;
  const embedHtml = `<iframe src="${originUrl}${embedPath}" width="100%" height="410" style="border:1px solid #DCD4C6;border-radius:6px;" loading="lazy" title="LongTail Pulse Live Solana Widget"></iframe>`;

  const freshCohort = snap.cohorts.find((c) => c.cohortKey === "FRESH_72H");
  const matureCohort = snap.cohorts.find((c) => c.cohortKey === "ESTABLISHED_14D_PLUS");

  return (
    <div className="min-h-screen bg-[#F7F4EC] text-[#151412]">
      {/* Top Broadcast Ticker Strip */}
      <div className="border-b border-[#DCD4C6] bg-[#151412] text-[#F7F4EC]">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-2 font-mono-num text-[11px]">
          <div className="flex flex-wrap items-center gap-4">
            <span className="flex items-center gap-1.5 font-semibold text-[#F6C4A8]">
              <span className="inline-block h-2 w-2 rounded-full bg-[#38C172]" />
              SOLANA MAINNET LIVE
            </span>
            <span>
              SOL <strong className="text-white">${snap.solPriceUsd.toFixed(2)}</strong>{" "}
              <span className={snap.solChange24hPct >= 0 ? "text-[#6EE7B7]" : "text-[#FCA5A5]"}>
                ({fmtPct(snap.solChange24hPct, true)})
              </span>
            </span>
            {telemetry && (
              <>
                <span className="hidden sm:inline text-[#D6D0C4]">
                  SLOT <strong>{telemetry.slot.toLocaleString()}</strong>
                </span>
                <span className="hidden md:inline text-[#D6D0C4]">
                  EPOCH <strong>{telemetry.epoch}</strong> ({telemetry.epochProgressPct}%)
                </span>
                <span className="text-[#D6D0C4]">
                  THROUGHPUT <strong className="text-white">{telemetry.tps.toLocaleString()} TPS</strong>
                </span>
              </>
            )}
          </div>
          <div className="flex items-center gap-3 text-[#C8C0B2]">
            <span>{snap.receipts.length} LIVE COINGECKO QUERIES</span>
            <span className="hidden sm:inline">
              UPDATED {snap.generatedAtUtc.slice(11, 16)} UTC
            </span>
          </div>
        </div>
      </div>

      {/* Editorial Broadsheet Masthead */}
      <header className="border-b-2 border-[#151412] bg-[#FFFDF8]">
        <div className="mx-auto max-w-7xl px-4 py-5">
          <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
            <div>
              <p className="font-mono-num text-[11px] font-semibold uppercase tracking-[0.2em] text-[#C4452B]">
                Solana On-Chain Research &amp; Media Desk · Powered by CoinGecko Analyst API
              </p>
              <h1 className="font-editorial mt-1 text-4xl font-bold tracking-tight text-[#151412] sm:text-5xl">
                LongTail Pulse
              </h1>
              <p className="mt-1 max-w-2xl text-sm text-[#57534E]">
                Live launchpad survival rates, sector capital rotation against SOL, and drop-in
                publication graphics &amp; iframe embeds for researchers and newsletter desks.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                onClick={refreshAll}
                disabled={refreshing}
                className="inline-flex h-9 items-center gap-1.5 rounded border border-[#151412] bg-[#FFFDF8] px-3 font-mono-num text-xs font-medium text-[#151412] transition hover:bg-[#EFEAE0] disabled:opacity-60"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`} />
                {refreshing ? "Refreshing…" : "Refresh Live"}
              </button>
              <button
                onClick={downloadCsv}
                className="inline-flex h-9 items-center gap-1.5 rounded border border-[#DCD4C6] bg-[#F7F4EC] px-3 font-mono-num text-xs font-medium text-[#151412] transition hover:bg-[#ECE6DA]"
              >
                <FileSpreadsheet className="h-3.5 w-3.5 text-[#1B6B4A]" />
                Export CSV ({snap.poolCount})
              </button>
              <WalletMultiButton />
            </div>
          </div>

          {/* Desk Tabs */}
          <nav className="mt-5 flex flex-wrap gap-1 border-t border-[#DCD4C6] pt-3">
            {(
              [
                {
                  id: "survival",
                  label: "01 · Launchpad Survival Observatory",
                  icon: Activity,
                },
                {
                  id: "narratives",
                  label: "02 · Narrative Rotation & Wallet Tilt",
                  icon: Layers,
                },
                {
                  id: "studio",
                  label: "03 · Media, Embeds & Cited Thread Studio",
                  icon: Newspaper,
                },
              ] as const
            ).map((tab) => {
              const Icon = tab.icon;
              const active = activeDesk === tab.id;
              return (
                <button
                  key={tab.id}
                  onClick={() => setActiveDesk(tab.id)}
                  className={`inline-flex items-center gap-2 rounded px-4 py-2 font-mono-num text-xs font-semibold transition ${
                    active
                      ? "bg-[#151412] text-[#FFFDF8]"
                      : "text-[#57534E] hover:bg-[#EFEAE0] hover:text-[#151412]"
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {tab.label}
                </button>
              );
            })}
          </nav>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-6">
        {/* Lead Headline Banner */}
        <section className="mb-6 border-l-4 border-[#C4452B] bg-[#FFFDF8] p-4 shadow-xs border-y border-r border-[#DCD4C6]">
          <div className="flex flex-col justify-between gap-3 lg:flex-row lg:items-center">
            <div>
              <span className="font-mono-num text-[10px] font-bold uppercase tracking-widest text-[#C4452B]">
                Live Desk Dispatch
              </span>
              <h2 className="font-editorial mt-0.5 text-xl font-bold text-[#151412] sm:text-2xl">
                {snap.editorial.headline}
              </h2>
            </div>
            <button
              onClick={() => setActiveDesk("studio")}
              className="inline-flex shrink-0 items-center gap-1.5 rounded bg-[#C4452B] px-3.5 py-2 font-mono-num text-xs font-semibold text-white transition hover:bg-[#A63822]"
            >
              <Sparkles className="h-3.5 w-3.5" />
              Embed or Share Research Card
            </button>
          </div>
        </section>

        {/* DESK 1: LAUNCHPAD SURVIVAL OBSERVATORY */}
        {activeDesk === "survival" && (
          <div className="space-y-6">
            {/* 4 Key Research Metrics */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div className="border border-[#DCD4C6] bg-[#FFFDF8] p-4">
                <p className="font-mono-num text-[11px] uppercase tracking-wider text-[#57534E]">
                  Deduplicated Solana Pools
                </p>
                <p className="font-mono-num mt-1 text-3xl font-bold text-[#151412]">
                  {snap.poolCount}
                </p>
                <p className="mt-1 text-xs text-[#57534E]">
                  Across PumpSwap, Raydium, Meteora &amp; Orca (spoofed LP filtered)
                </p>
              </div>
              <div className="border border-[#DCD4C6] bg-[#FFFDF8] p-4">
                <p className="font-mono-num text-[11px] uppercase tracking-wider text-[#1B6B4A]">
                  Liquid Survival (&gt;=$25K LP)
                </p>
                <p className="font-mono-num mt-1 text-3xl font-bold text-[#1B6B4A]">
                  {overallLiquidSurvival.toFixed(1)}%
                </p>
                <p className="mt-1 text-xs text-[#57534E]">
                  Pools maintaining institutional exit depth today
                </p>
              </div>
              <div className="border border-[#DCD4C6] bg-[#FFFDF8] p-4">
                <p className="font-mono-num text-[11px] uppercase tracking-wider text-[#C4452B]">
                  Graveyard Attrition Share
                </p>
                <p className="font-mono-num mt-1 text-3xl font-bold text-[#C4452B]">
                  {overallGraveyard.toFixed(1)}%
                </p>
                <p className="mt-1 text-xs text-[#57534E]">
                  Pools under $5K LP or suffering &lt;=-50% 24h drawdown
                </p>
              </div>
              <div className="border border-[#DCD4C6] bg-[#FFFDF8] p-4">
                <p className="font-mono-num text-[11px] uppercase tracking-wider text-[#1E4D8C]">
                  Fresh (&lt;=72h) vs Mature (&gt;14d) LP
                </p>
                <p className="font-mono-num mt-1 text-2xl font-bold text-[#151412]">
                  {fmtUsd(freshCohort?.medianReserveUsd ?? 0)}{" "}
                  <span className="text-sm font-normal text-[#57534E]">vs</span>{" "}
                  {fmtUsd(matureCohort?.medianReserveUsd ?? 0)}
                </p>
                <p className="mt-1 text-xs text-[#57534E]">
                  Fresh graveyard {fmtPct(freshCohort?.graveyardPct ?? 0)} vs mature{" "}
                  {fmtPct(matureCohort?.graveyardPct ?? 0)}
                </p>
              </div>
            </div>

            {/* v3: Live Multi-Hour Time-Series Archive & 5-Bucket Lifecycle Attrition Curve */}
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
              {/* Left: Continuous Multi-Hour Archive Chart */}
              <div className="border border-[#DCD4C6] bg-[#FFFDF8] p-5 lg:col-span-6">
                <div className="flex items-baseline justify-between border-b border-[#151412] pb-2">
                  <div>
                    <h3 className="font-editorial text-xl font-bold">
                      Multi-Hour Live Survival Telemetry ({snap.history?.length ?? 0} Archived Runs)
                    </h3>
                    <p className="text-xs text-[#57534E]">
                      Continuous 24/7 hourly snapshots: Overall Liquid Survival % (green) vs. PumpSwap Graveyard % (vermilion)
                    </p>
                  </div>
                  <span className="font-mono-num text-[11px] font-semibold text-[#1B6B4A]">24/7 DAEMON</span>
                </div>

                {snap.history && snap.history.length >= 2 ? (
                  <div className="mt-4">
                    <svg viewBox="0 0 560 205" className="h-auto w-full border border-[#ECE6DA] bg-[#FCF9F2]">
                      {(() => {
                        const rows = snap.history.slice(-48);
                        const n = Math.max(1, rows.length - 1);
                        const padL = 38, padR = 14, padT = 16, padB = 26;
                        const innerW = 560 - padL - padR;
                        const innerH = 205 - padT - padB;
                        const toX = (i: number) => padL + (i / n) * innerW;
                        const toY = (pct: number) => padT + innerH - (Math.min(100, Math.max(0, pct)) / 100) * innerH;
                        const survPts = rows
                          .map((r, i) =>
                            r.overallLiquidSurvivalPct !== null
                              ? `${toX(i).toFixed(1)},${toY(r.overallLiquidSurvivalPct).toFixed(1)}`
                              : null
                          )
                          .filter((pt): pt is string => pt !== null)
                          .join(" ");
                        const gravePts = rows
                          .map((r, i) =>
                            r.pumpswapGraveyardPct !== null
                              ? `${toX(i).toFixed(1)},${toY(r.pumpswapGraveyardPct).toFixed(1)}`
                              : null
                          )
                          .filter((pt): pt is string => pt !== null)
                          .join(" ");
                        const firstLbl = rows[0].timestamp.slice(5, 16).replace("T", " ");
                        const lastLbl = rows[rows.length - 1].timestamp.slice(5, 16).replace("T", " ");
                        return (
                          <>
                            {[25, 50, 75].map((tick) => (
                              <g key={tick}>
                                <line x1={padL} y1={toY(tick)} x2={560 - padR} y2={toY(tick)} stroke="#E5DEC9" strokeDasharray="3 3" />
                                <text x={padL - 5} y={toY(tick) + 3} textAnchor="end" fontSize="9" fontFamily="monospace" fill="#57534E">{tick}%</text>
                              </g>
                            ))}
                            <polyline fill="none" stroke="#1B6B4A" strokeWidth="2.4" strokeLinejoin="round" points={survPts} />
                            <polyline fill="none" stroke="#C4452B" strokeWidth="2.4" strokeLinejoin="round" points={gravePts} />
                            <text x={padL} y="196" fontSize="9" fontFamily="monospace" fill="#57534E">{firstLbl} UTC</text>
                            <text x={560 - padR} y="196" textAnchor="end" fontSize="9" fontFamily="monospace" fill="#57534E">{lastLbl} UTC</text>
                          </>
                        );
                      })()}
                    </svg>
                    <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 font-mono-num text-[11px]">
                      <span className="text-[#1B6B4A] font-semibold">
                        ● Liquid Survival Latest: {snap.history[snap.history.length - 1].overallLiquidSurvivalPct}%
                      </span>
                      <span className="text-[#C4452B] font-semibold">
                        ● PumpSwap Graveyard Latest: {snap.history[snap.history.length - 1].pumpswapGraveyardPct}%
                      </span>
                      <span className="text-[#57534E]">
                        SOL ${snap.history.slice(-48)[0].solPriceUsd.toFixed(2)} → ${snap.history[snap.history.length - 1].solPriceUsd.toFixed(2)}
                      </span>
                    </div>
                  </div>
                ) : (
                  <p className="mt-4 text-xs text-[#57534E]">Accumulating hourly snapshots via systemd timer…</p>
                )}
              </div>

              {/* Right: 5-Bucket Lifecycle Attrition Curve */}
              <div className="border border-[#DCD4C6] bg-[#FFFDF8] p-5 lg:col-span-6">
                <div className="flex items-baseline justify-between border-b border-[#151412] pb-2">
                  <div>
                    <h3 className="font-editorial text-xl font-bold">
                      Solana Launch Lifecycle Attrition (0–6h to 14d+)
                    </h3>
                    <p className="text-xs text-[#57534E]">
                      Exact pool survival % (green) vs. graveyard % (vermilion) and median LP across 5 pool age buckets
                    </p>
                  </div>
                  <span className="font-mono-num text-[11px] text-[#57534E]">COHORT DECAY</span>
                </div>

                <div className="mt-4 grid grid-cols-5 gap-2">
                  {(snap.ageBuckets || []).map((b) => (
                    <div key={b.key} className="flex flex-col justify-end rounded border border-[#ECE6DA] bg-[#FCF9F2] p-2.5 text-center">
                      <div className="mx-auto flex h-32 items-end gap-1.5">
                        <div className="flex flex-col items-center">
                          <span className="font-mono-num text-[9px] font-bold text-[#1B6B4A]">{b.liquidSurvivalPct.toFixed(0)}%</span>
                          <div className="w-4 rounded-t bg-[#1B6B4A]" style={{ height: `${Math.max(4, Math.round(b.liquidSurvivalPct * 1.05))}px` }} />
                        </div>
                        <div className="flex flex-col items-center">
                          <span className="font-mono-num text-[9px] font-bold text-[#C4452B]">{b.graveyardPct.toFixed(0)}%</span>
                          <div className="w-4 rounded-t bg-[#C4452B]" style={{ height: `${Math.max(4, Math.round(b.graveyardPct * 1.05))}px` }} />
                        </div>
                      </div>
                      <div className="mt-2 border-t border-[#DCD4C6] pt-1.5">
                        <div className="font-editorial text-sm font-bold">{b.label}</div>
                        <div className="font-mono-num text-[10px] text-[#57534E]">n={b.poolCount}</div>
                        <div className="font-mono-num text-[10px] font-semibold text-[#151412]">{fmtUsd(b.medianReserveUsd)}</div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* 2-Column Editorial Visuals */}
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
              {/* Venue Survival Matrix */}
              <div className="border border-[#DCD4C6] bg-[#FFFDF8] p-5 lg:col-span-6">
                <div className="flex items-baseline justify-between border-b border-[#151412] pb-2">
                  <div>
                    <h3 className="font-editorial text-xl font-bold">
                      Venue Survival Scoreboard
                    </h3>
                    <p className="text-xs text-[#57534E]">
                      Green = holding &gt;=$25K liquidity · Vermilion = graveyard attrition
                    </p>
                  </div>
                  <span className="font-mono-num text-[11px] text-[#57534E]">LIVE 24H</span>
                </div>

                <div className="mt-4 space-y-4">
                  {snap.venues.map((v) => (
                    <div key={v.venue} className="border-b border-[#ECE6DA] pb-3.5 last:border-b-0">
                      <div className="flex flex-wrap items-baseline justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span
                            className="inline-block h-2.5 w-2.5 rounded-full"
                            style={{ backgroundColor: CURVE_COLORS[v.venue] || "#151412" }}
                          />
                          <span className="font-editorial text-lg font-bold">{v.venue}</span>
                          <span className="font-mono-num text-xs text-[#57534E]">
                            ({v.poolCount} pools)
                          </span>
                        </div>
                        <div className="font-mono-num text-xs font-semibold text-[#151412]">
                          Vol {fmtUsd(v.totalVolume24hUsd)} · Med LP {fmtUsd(v.medianReserveUsd)}
                        </div>
                      </div>

                      <div className="mt-2 relative h-3.5 w-full overflow-hidden rounded bg-[#EAE3D5]">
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

                      <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 font-mono-num text-[11px]">
                        <span className="font-semibold text-[#1B6B4A]">
                          {v.liquidSurvivalPct.toFixed(1)}% Liquid Survival
                        </span>
                        <span className="text-[#57534E]">
                          Turnover {v.medianTurnover}x · Buy Flow {v.avgBuyPressurePct}%
                        </span>
                        <span className="font-semibold text-[#C4452B]">
                          {v.graveyardPct.toFixed(1)}% Graveyard
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* 14-Day Normalized Survival Curves */}
              <div className="border border-[#DCD4C6] bg-[#FFFDF8] p-5 lg:col-span-6">
                <div className="flex items-baseline justify-between border-b border-[#151412] pb-2">
                  <div>
                    <h3 className="font-editorial text-xl font-bold">
                      14-Day Venue Representative Retention (Day 0 = 100)
                    </h3>
                    <p className="text-xs text-[#57534E]">
                      Normalized daily OHLCV trajectories from top active Solana pools per venue
                    </p>
                  </div>
                  <span className="font-mono-num text-[11px] text-[#57534E]">/ohlcv/day</span>
                </div>

                <div className="mt-4">
                  <svg
                    viewBox={`0 0 ${curveChart.W} ${curveChart.H}`}
                    className="h-auto w-full border border-[#ECE6DA] bg-[#FCF9F2]"
                  >
                    {/* 100 baseline */}
                    <line
                      x1={curveChart.padL}
                      y1={curveChart.toY(100)}
                      x2={curveChart.W - curveChart.padR}
                      y2={curveChart.toY(100)}
                      stroke="#9B9284"
                      strokeDasharray="4 4"
                      strokeWidth="1"
                    />
                    <text
                      x={curveChart.padL - 6}
                      y={curveChart.toY(100) + 4}
                      textAnchor="end"
                      fontSize="10"
                      fontFamily="monospace"
                      fill="#57534E"
                    >
                      100
                    </text>
                    <text
                      x={curveChart.padL - 6}
                      y={curveChart.padT + 8}
                      textAnchor="end"
                      fontSize="10"
                      fontFamily="monospace"
                      fill="#57534E"
                    >
                      {Math.round(curveChart.maxVal)}
                    </text>
                    <text
                      x={curveChart.padL - 6}
                      y={curveChart.H - curveChart.padB}
                      textAnchor="end"
                      fontSize="10"
                      fontFamily="monospace"
                      fill="#57534E"
                    >
                      {Math.round(curveChart.minVal)}
                    </text>

                    {curveChart.series.map((s) => (
                      <polyline
                        key={s.poolAddress}
                        fill="none"
                        stroke={s.color}
                        strokeWidth="2.4"
                        strokeLinejoin="round"
                        points={s.polyline}
                      />
                    ))}
                  </svg>

                  {/* Curve Legend with Drawdown & Retention */}
                  <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {curveChart.series.map((s) => (
                      <button
                        key={s.poolAddress}
                        onClick={() => inspectPool(s.poolAddress)}
                        className="flex items-center justify-between rounded border border-[#E5DEC9] bg-[#F7F4EC] px-2.5 py-2 text-left transition hover:border-[#151412]"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span
                              className="inline-block h-2.5 w-2.5 shrink-0 rounded-full"
                              style={{ backgroundColor: s.color }}
                            />
                            <span className="truncate font-mono-num text-xs font-bold">
                              {s.venue} · {s.poolName.split("/")[0].trim()}
                            </span>
                          </div>
                          <div className="font-mono-num text-[10px] text-[#57534E]">
                            Peak retention {s.retentionFromPeakPct}% · Max DD {s.maxDrawdownPct}%
                          </div>
                        </div>
                        <span className="ml-2 font-mono-num text-xs font-bold text-[#151412]">
                          {s.currentIndexed.toFixed(0)}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            {/* 4-Quadrant Liquidity Depth vs. 24h Turnover Interactive Bubble Map */}
            <div className="border border-[#DCD4C6] bg-[#FFFDF8] p-5">
              <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-[#151412] pb-2">
                <div>
                  <h3 className="font-editorial text-xl font-bold">
                    4-Quadrant Liquidity vs. Turnover Map ({snap.pools.length} Live Pools)
                  </h3>
                  <p className="text-xs text-[#57534E]">
                    Log₁₀ Liquidity Depth (X) vs. Log₁₀ 24h Volume/LP Turnover (Y) · Click any dot to open 14d OHLCV forensics
                  </p>
                </div>
                <span className="font-mono-num text-[11px] text-[#57534E]">
                  {snap.history?.length ?? 1} HOURLY ARCHIVE SNAPSHOTS · <a href="/feed.xml" target="_blank" rel="noreferrer" className="underline text-[#C4452B]">RSS /feed.xml</a>
                </span>
              </div>

              <div className="mt-4">
                <svg viewBox="0 0 960 270" className="w-full h-auto border border-[#ECE6DA] bg-[#FCF9F2]">
                  {(() => {
                    const toX = (lp: number) => 60 + Math.min(1, Math.max(0, (Math.log10(Math.max(500, lp)) - 2.7) / 5.3)) * 872;
                    const toY = (turn: number) => 224 - Math.min(1, Math.max(0, (Math.log10(Math.max(0.05, turn)) + 1.3) / 3.5)) * 196;
                    const x25k = Number(toX(25_000).toFixed(1));
                    const y1x = Number(toY(1.0).toFixed(1));
                    return (
                      <>
                        <line x1={x25k} y1="18" x2={x25k} y2="238" stroke="#C9BFA9" strokeDasharray="4 4" strokeWidth="1.2" />
                        <line x1="54" y1={y1x} x2="940" y2={y1x} stroke="#C9BFA9" strokeDasharray="4 4" strokeWidth="1.2" />

                        <text x="64" y="34" fontSize="10" fontFamily="monospace" fontWeight="700" fill="#B45309">THIN HYPE / CHURN (&lt;$25K · &gt;1x)</text>
                        <text x="928" y="34" textAnchor="end" fontSize="10" fontFamily="monospace" fontWeight="700" fill="#1B6B4A">INSTITUTIONAL VELOCITY CORE (&gt;=$25K LP · &gt;1x)</text>
                        <text x="64" y="228" fontSize="10" fontFamily="monospace" fontWeight="700" fill="#C4452B">GRAVEYARD ZONE (&lt;$25K · &lt;1x)</text>
                        <text x="928" y="228" textAnchor="end" fontSize="10" fontFamily="monospace" fontWeight="700" fill="#1E4D8C">DEEP PASSIVE POOLS (&gt;=$25K LP · &lt;1x)</text>

                        <text x="54" y="258" fontSize="10" fontFamily="monospace" fill="#57534E">$500 LP</text>
                        <text x={x25k} y="258" textAnchor="middle" fontSize="10" fontFamily="monospace" fontWeight="700" fill="#151412">$25K LP (Survival Line)</text>
                        <text x="940" y="258" textAnchor="end" fontSize="10" fontFamily="monospace" fill="#57534E">$100M+ LP</text>
                        <text x="48" y={y1x + 3} textAnchor="end" fontSize="9" fontFamily="monospace" fill="#57534E">1x</text>

                        {snap.pools.map((pool) => {
                          const x = toX(pool.reserveUsd);
                          const y = toY(pool.turnoverRatio);
                    const r = Math.min(11, Math.max(4, Math.log10(Math.max(1000, pool.volume24hUsd)) * 1.15));
                    const fill =
                      pool.status === "THRIVING"
                        ? "#1B6B4A"
                        : pool.status === "SURVIVING"
                          ? "#1E4D8C"
                          : pool.status === "STRESSED"
                            ? "#D97706"
                            : "#C4452B";
                    return (
                      <circle
                        key={pool.address}
                        cx={x.toFixed(1)}
                        cy={y.toFixed(1)}
                        r={r.toFixed(1)}
                        fill={fill}
                        fillOpacity="0.72"
                        stroke="#FFFDF8"
                        strokeWidth="1"
                        className="cursor-pointer transition-opacity hover:opacity-100"
                        onClick={() => inspectPool(pool.address)}
                      >
                        <title>{`${pool.name} (${pool.venue}) · LP ${fmtUsd(pool.reserveUsd)} · Vol ${fmtUsd(pool.volume24hUsd)} · ${pool.turnoverRatio}x · ${pool.status}`}</title>
                            </circle>
                          );
                        })}
                      </>
                    );
                  })()}
                </svg>
              </div>
            </div>

            {/* Selected Pool Deep-Dive Panel */}
            {(loadingPool || selectedPool) && (
              <div className="border-2 border-[#151412] bg-[#FFFDF8] p-5">
                {loadingPool ? (
                  <p className="font-mono-num text-xs text-[#57534E]">
                    Fetching live 14-day OHLCV candles from CoinGecko Analyst API…
                  </p>
                ) : (
                  selectedPool && (
                    <div>
                      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#DCD4C6] pb-3">
                        <div>
                          <div className="flex items-center gap-2">
                            <span
                              className={`rounded border px-2 py-0.5 font-mono-num text-[10px] font-bold ${statusPillClass(
                                selectedPool.pool.status
                              )}`}
                            >
                              {selectedPool.pool.status}
                            </span>
                            <span className="font-mono-num text-xs text-[#57534E]">
                              {selectedPool.pool.venue} · {selectedPool.pool.address}
                            </span>
                          </div>
                          <h3 className="font-editorial mt-1 text-2xl font-bold">
                            {selectedPool.pool.name} — 14-Day Pool Forensics
                          </h3>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            onClick={() =>
                              copyText(
                                "pool-embed",
                                `<iframe src="${originUrl}/embed/pool/${selectedPool.pool.address}" width="100%" height="360" style="border:1px solid #DCD4C6;border-radius:6px;" loading="lazy"></iframe>`
                              )
                            }
                            className="inline-flex items-center gap-1.5 rounded border border-[#151412] px-3 py-1.5 font-mono-num text-xs font-semibold hover:bg-[#EFEAE0]"
                          >
                            {copiedKey === "pool-embed" ? (
                              <Check className="h-3.5 w-3.5 text-[#1B6B4A]" />
                            ) : (
                              <Code2 className="h-3.5 w-3.5" />
                            )}
                            {copiedKey === "pool-embed" ? "Copied Pool Iframe" : "Copy Pool Iframe"}
                          </button>
                          <a
                            href={`https://solscan.io/account/${selectedPool.pool.address}`}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 rounded border border-[#DCD4C6] px-3 py-1.5 font-mono-num text-xs hover:bg-[#EFEAE0]"
                          >
                            Solscan <ArrowUpRight className="h-3.5 w-3.5" />
                          </a>
                          <button
                            onClick={() => setSelectedPool(null)}
                            className="rounded p-1.5 text-[#57534E] hover:bg-[#EFEAE0]"
                            aria-label="Close pool inspector"
                          >
                            <X className="h-4 w-4" />
                          </button>
                        </div>
                      </div>

                      <div className="mt-4 grid grid-cols-1 gap-5 lg:grid-cols-12">
                        <div className="lg:col-span-8">
                          <CandleChart candles={selectedPool.candles} height={240} />
                        </div>
                        <div className="space-y-3 lg:col-span-4 font-mono-num text-xs">
                          <div className="rounded border border-[#DCD4C6] bg-[#F7F4EC] p-3">
                            <div className="text-[10px] uppercase text-[#57534E]">Liquidity Depth</div>
                            <div className="mt-0.5 text-lg font-bold">
                              {fmtUsd(selectedPool.pool.reserveUsd)}
                            </div>
                          </div>
                          <div className="rounded border border-[#DCD4C6] bg-[#F7F4EC] p-3">
                            <div className="text-[10px] uppercase text-[#57534E]">
                              24h Volume / Turnover
                            </div>
                            <div className="mt-0.5 text-lg font-bold">
                              {fmtUsd(selectedPool.pool.volume24hUsd)} ({selectedPool.pool.turnoverRatio}x)
                            </div>
                          </div>
                          <div className="rounded border border-[#DCD4C6] bg-[#F7F4EC] p-3">
                            <div className="text-[10px] uppercase text-[#57534E]">
                              14d Max Drawdown / Peak Retention
                            </div>
                            <div className="mt-0.5 text-lg font-bold text-[#C4452B]">
                              {selectedPool.curve.maxDrawdownPct}%{" "}
                              <span className="text-xs font-normal text-[#57534E]">
                                · holds {selectedPool.curve.retentionFromPeakPct}% of high
                              </span>
                            </div>
                          </div>
                          <div className="rounded border border-[#DCD4C6] bg-[#F7F4EC] p-3">
                            <div className="text-[10px] uppercase text-[#57534E]">
                              24h Order Flow ({selectedPool.pool.buys24h}B / {selectedPool.pool.sells24h}S)
                            </div>
                            <div className="mt-1.5 h-2.5 w-full overflow-hidden rounded bg-[#FCEAE6]">
                              <div
                                className="h-full bg-[#1B6B4A]"
                                style={{ width: `${selectedPool.pool.buyPressurePct}%` }}
                              />
                            </div>
                            <div className="mt-1 text-[11px] font-semibold">
                              {selectedPool.pool.buyPressurePct}% Buy-Side Flow
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>
                  )
                )}
              </div>
            )}

            {/* Filterable Live Solana Pool Ledger */}
            <div className="border border-[#DCD4C6] bg-[#FFFDF8] p-5">
              <div className="flex flex-col justify-between gap-3 border-b border-[#151412] pb-3 md:flex-row md:items-center">
                <div>
                  <h3 className="font-editorial text-xl font-bold">
                    Live Solana Pool Survival Ledger
                  </h3>
                  <p className="text-xs text-[#57534E]">
                    Click any row to inspect 14-day OHLCV candles and grab a live pool embed snippet
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <div className="relative">
                    <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-[#57534E]" />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Filter symbol or pool…"
                      className="h-8 rounded border border-[#DCD4C6] bg-[#F7F4EC] pl-8 pr-3 font-mono-num text-xs focus:border-[#151412] focus:outline-none"
                    />
                  </div>
                  <select
                    value={venueFilter}
                    onChange={(e) => setVenueFilter(e.target.value as VenueFamily | "ALL")}
                    className="h-8 rounded border border-[#DCD4C6] bg-[#F7F4EC] px-2 font-mono-num text-xs"
                  >
                    <option value="ALL">All Venues</option>
                    <option value="PumpSwap">PumpSwap</option>
                    <option value="Raydium">Raydium</option>
                    <option value="Meteora">Meteora</option>
                    <option value="Orca">Orca</option>
                  </select>
                  <select
                    value={statusFilter}
                    onChange={(e) =>
                      setStatusFilter(e.target.value as NormalizedPool["status"] | "ALL")
                    }
                    className="h-8 rounded border border-[#DCD4C6] bg-[#F7F4EC] px-2 font-mono-num text-xs"
                  >
                    <option value="ALL">All Statuses</option>
                    <option value="THRIVING">Thriving</option>
                    <option value="SURVIVING">Surviving</option>
                    <option value="STRESSED">Stressed</option>
                    <option value="GRAVEYARD">Graveyard</option>
                  </select>
                </div>
              </div>

              <div className="mt-3 overflow-x-auto">
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-[#DCD4C6] font-mono-num text-[10px] uppercase tracking-wider text-[#57534E]">
                      <th className="py-2 pr-3">Pool Pair</th>
                      <th className="py-2 px-2">Venue</th>
                      <th className="py-2 px-2">Status</th>
                      <th className="py-2 px-2 text-right">Liquidity</th>
                      <th className="py-2 px-2 text-right">24h Vol</th>
                      <th className="py-2 px-2 text-right">Turnover</th>
                      <th className="py-2 px-2 text-right">24h Delta</th>
                      <th className="py-2 pl-2 text-right">Buy Flow</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EFEAE0]">
                    {filteredPools.slice(0, 28).map((pool) => (
                      <tr
                        key={pool.address}
                        onClick={() => inspectPool(pool.address)}
                        className="cursor-pointer transition hover:bg-[#F5F0E4]"
                      >
                        <td className="py-2.5 pr-3">
                          <div className="font-semibold text-[#151412]">{pool.name}</div>
                          <div className="font-mono-num text-[10px] text-[#57534E]">
                            {pool.address.slice(0, 6)}…{pool.address.slice(-4)}
                            {pool.ageHours !== null && (
                              <span>
                                {" "}
                                ·{" "}
                                {pool.ageHours < 48
                                  ? `${pool.ageHours.toFixed(0)}h old`
                                  : `${Math.round(pool.ageHours / 24)}d old`}
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="py-2.5 px-2 font-mono-num text-[11px]">{pool.venue}</td>
                        <td className="py-2.5 px-2">
                          <span
                            className={`inline-block rounded border px-1.5 py-0.5 font-mono-num text-[10px] font-bold ${statusPillClass(
                              pool.status
                            )}`}
                          >
                            {pool.status}
                          </span>
                        </td>
                        <td className="py-2.5 px-2 text-right font-mono-num font-medium">
                          {fmtUsd(pool.reserveUsd)}
                        </td>
                        <td className="py-2.5 px-2 text-right font-mono-num font-semibold">
                          {fmtUsd(pool.volume24hUsd)}
                        </td>
                        <td className="py-2.5 px-2 text-right font-mono-num text-[#57534E]">
                          {pool.turnoverRatio}x
                        </td>
                        <td
                          className={`py-2.5 px-2 text-right font-mono-num font-semibold ${
                            pool.priceChange24h >= 0 ? "text-[#1B6B4A]" : "text-[#C4452B]"
                          }`}
                        >
                          {fmtPct(pool.priceChange24h, true)}
                        </td>
                        <td className="py-2.5 pl-2 text-right font-mono-num">
                          {pool.buyPressurePct}%
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* DESK 2: NARRATIVE ROTATION & WALLET TILT */}
        {activeDesk === "narratives" && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
              {/* Diverging Alpha vs SOL Chart */}
              <div className="border border-[#DCD4C6] bg-[#FFFDF8] p-5 lg:col-span-7">
                <div className="flex items-baseline justify-between border-b border-[#151412] pb-2">
                  <div>
                    <h3 className="font-editorial text-xl font-bold">
                      Sector Relative Strength vs. SOL (24h Alpha)
                    </h3>
                    <p className="text-xs text-[#57534E]">
                      Category 24h market-cap move minus SOL benchmark ({fmtPct(snap.solChange24hPct, true)})
                    </p>
                  </div>
                  <span className="font-mono-num text-[11px] text-[#1E4D8C]">/coins/categories</span>
                </div>

                <div className="mt-4 space-y-3.5">
                  {(() => {
                    const maxAbs = Math.max(
                      5,
                      ...snap.narratives.map((n) => Math.abs(n.alphaVsSolPct))
                    );
                    return snap.narratives.map((n) => {
                      const pos = n.alphaVsSolPct >= 0;
                      const widthPct = Math.max(
                        4,
                        Math.min(100, (Math.abs(n.alphaVsSolPct) / maxAbs) * 100)
                      );
                      return (
                        <div key={n.id} className="border-b border-[#EFEAE0] pb-3 last:border-b-0">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div>
                              <span className="font-editorial text-base font-bold">{n.name}</span>
                              <span className="ml-2 font-mono-num text-[11px] text-[#57534E]">
                                MCap {fmtUsd(n.marketCapUsd)} · Vel {n.velocityPct}%
                              </span>
                            </div>
                            <div className="flex items-center gap-2 font-mono-num text-xs">
                              <span className="rounded border border-[#DCD4C6] bg-[#F7F4EC] px-1.5 py-0.5 text-[10px] font-bold text-[#1E4D8C]">
                                {n.signal.replace("_", " ")}
                              </span>
                              <span
                                className={`font-bold ${
                                  pos ? "text-[#1B6B4A]" : "text-[#C4452B]"
                                }`}
                              >
                                {fmtPct(n.alphaVsSolPct, true)} vs SOL
                              </span>
                            </div>
                          </div>
                          <div className="mt-2 flex items-center gap-3">
                            <div className="h-3 flex-1 overflow-hidden rounded bg-[#ECE6DA]">
                              <div
                                className={`h-full ${pos ? "bg-[#1B6B4A]" : "bg-[#C4452B]"}`}
                                style={{ width: `${widthPct}%` }}
                              />
                            </div>
                            <span className="w-20 text-right font-mono-num text-[11px] text-[#57534E]">
                              24h {fmtPct(n.change24hPct, true)}
                            </span>
                          </div>
                        </div>
                      );
                    });
                  })()}
                </div>
              </div>

              {/* Interactive Wallet Narrative Exposure Scanner */}
              <div className="border border-[#DCD4C6] bg-[#FFFDF8] p-5 lg:col-span-5">
                <div className="flex items-baseline justify-between border-b border-[#151412] pb-2">
                  <div>
                    <h3 className="font-editorial text-xl font-bold">
                      Solana Wallet Narrative Tilt
                    </h3>
                    <p className="text-xs text-[#57534E]">
                      Compare any Solana wallet&apos;s live sector exposure against current capital inflows
                    </p>
                  </div>
                  <Wallet className="h-4 w-4 text-[#1E4D8C]" />
                </div>

                <div className="mt-3 space-y-2.5">
                  <div className="flex flex-wrap gap-1.5">
                    {PRESET_WALLETS.map((preset) => (
                      <button
                        key={preset.address}
                        onClick={() => {
                          setWalletInput(preset.address);
                          void analyzeWallet(preset.address);
                        }}
                        className="rounded border border-[#DCD4C6] bg-[#F7F4EC] px-2.5 py-1 font-mono-num text-[10px] font-medium hover:border-[#151412]"
                      >
                        {preset.label}
                      </button>
                    ))}
                  </div>

                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={walletInput}
                      onChange={(e) => setWalletInput(e.target.value)}
                      placeholder="Paste Solana address or connect wallet…"
                      className="h-9 flex-1 rounded border border-[#DCD4C6] bg-[#F7F4EC] px-3 font-mono-num text-xs focus:border-[#151412] focus:outline-none"
                    />
                    <button
                      onClick={() => analyzeWallet()}
                      disabled={loadingWallet}
                      className="h-9 rounded bg-[#151412] px-3.5 font-mono-num text-xs font-semibold text-white hover:bg-[#2C2A26] disabled:opacity-60"
                    >
                      {loadingWallet ? "Scanning…" : "Scan Tilt"}
                    </button>
                  </div>

                  {walletError && (
                    <p className="rounded border border-[#F2BEB3] bg-[#FCEAE6] px-3 py-2 font-mono-num text-xs text-[#A1301B]">
                      {walletError}
                    </p>
                  )}

                  {walletReport ? (
                    <div className="mt-3 space-y-3 border-t border-[#DCD4C6] pt-3">
                      <div className="grid grid-cols-2 gap-2 font-mono-num text-xs">
                        <div className="rounded border border-[#E5DEC9] bg-[#F7F4EC] p-2.5">
                          <div className="text-[10px] uppercase text-[#57534E]">Tracked Value</div>
                          <div className="text-base font-bold">
                            {fmtUsd(walletReport.totalValueUsd)}
                          </div>
                        </div>
                        <div className="rounded border border-[#E5DEC9] bg-[#F7F4EC] p-2.5">
                          <div className="text-[10px] uppercase text-[#57534E]">Top-3 Concentration</div>
                          <div className="text-base font-bold">
                            {walletReport.concentrationTop3Pct}%
                          </div>
                        </div>
                      </div>

                      <div className="space-y-2">
                        {walletReport.slices.map((s) => (
                          <div key={s.sector} className="space-y-1">
                            <div className="flex justify-between font-mono-num text-[11px]">
                              <span className="font-semibold">
                                {s.sector}{" "}
                                <span className="font-normal text-[#57534E]">
                                  ({s.topAssets.join(", ")})
                                </span>
                              </span>
                              <span className="font-bold">{s.weightPct}%</span>
                            </div>
                            <div className="h-2.5 w-full overflow-hidden rounded bg-[#ECE6DA]">
                              <div
                                className="h-full bg-[#1E4D8C]"
                                style={{ width: `${Math.min(100, s.weightPct)}%` }}
                              />
                            </div>
                          </div>
                        ))}
                      </div>

                      <p className="rounded border-l-3 border-[#1E4D8C] bg-[#F7F4EC] p-2.5 text-xs text-[#3F3C38]">
                        {walletReport.alignmentSummary}
                      </p>
                    </div>
                  ) : (
                    <p className="pt-2 text-xs text-[#57534E]">
                      Select a live institutional Solana wallet preset above or connect your own
                      Solana wallet to compare portfolio sector weights against 24h market inflows.
                    </p>
                  )}
                </div>
              </div>
            </div>

            {/* Solana Ecosystem Leaders Table */}
            <div className="border border-[#DCD4C6] bg-[#FFFDF8] p-5">
              <div className="flex items-baseline justify-between border-b border-[#151412] pb-2">
                <h3 className="font-editorial text-xl font-bold">
                  Solana Ecosystem Capitalization Leaders
                </h3>
                <span className="font-mono-num text-[11px] text-[#57534E]">
                  /coins/markets?category=solana-ecosystem
                </span>
              </div>
              <div className="mt-3 overflow-x-auto">
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-[#DCD4C6] font-mono-num text-[10px] uppercase text-[#57534E]">
                      <th className="py-2 pr-3">Asset</th>
                      <th className="py-2 px-2">Sector</th>
                      <th className="py-2 px-2 text-right">Price</th>
                      <th className="py-2 px-2 text-right">Market Cap</th>
                      <th className="py-2 px-2 text-right">24h Vol</th>
                      <th className="py-2 px-2 text-right">24h</th>
                      <th className="py-2 pl-2 text-right">7d</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EFEAE0]">
                    {snap.solanaLeaders.slice(0, 18).map((c) => (
                      <tr key={c.id} className="hover:bg-[#F5F0E4]">
                        <td className="py-2 pr-3 font-semibold">
                          {c.name}{" "}
                          <span className="font-mono-num text-[11px] font-normal text-[#57534E]">
                            {c.symbol}
                          </span>
                        </td>
                        <td className="py-2 px-2 font-mono-num text-[11px] text-[#57534E]">
                          {c.sector}
                        </td>
                        <td className="py-2 px-2 text-right font-mono-num">
                          {fmtUsd(c.priceUsd)}
                        </td>
                        <td className="py-2 px-2 text-right font-mono-num font-semibold">
                          {fmtUsd(c.marketCapUsd)}
                        </td>
                        <td className="py-2 px-2 text-right font-mono-num text-[#57534E]">
                          {fmtUsd(c.volume24hUsd)}
                        </td>
                        <td
                          className={`py-2 px-2 text-right font-mono-num font-semibold ${
                            c.change24hPct >= 0 ? "text-[#1B6B4A]" : "text-[#C4452B]"
                          }`}
                        >
                          <span className="inline-flex items-center gap-0.5">
                            {c.change24hPct >= 0 ? (
                              <TrendingUp className="h-3 w-3" />
                            ) : (
                              <TrendingDown className="h-3 w-3" />
                            )}
                            {fmtPct(c.change24hPct, true)}
                          </span>
                        </td>
                        <td
                          className={`py-2 pl-2 text-right font-mono-num font-semibold ${
                            c.change7dPct >= 0 ? "text-[#1B6B4A]" : "text-[#C4452B]"
                          }`}
                        >
                          {fmtPct(c.change7dPct, true)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* DESK 3: MEDIA, EMBEDS & CITED THREAD STUDIO */}
        {activeDesk === "studio" && (
          <div className="space-y-6">
            {/* Shareable Publication Cards (Live SVG + HD PNG Download) */}
            <div className="border border-[#DCD4C6] bg-[#FFFDF8] p-5">
              <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-[#151412] pb-2">
                <div>
                  <h3 className="font-editorial text-xl font-bold">
                    Publication-Ready Data Graphics (1200×630 Live SVG &amp; 2x PNG)
                  </h3>
                  <p className="text-xs text-[#57534E]">
                    Rendered dynamically from live CoinGecko Analyst data — ready for X posts,
                    Substack issues, and research reports
                  </p>
                </div>
                <span className="font-mono-num text-[11px] text-[#C4452B]">DYNAMIC SVG API</span>
              </div>

              <div className="mt-4 grid grid-cols-1 gap-5 lg:grid-cols-2">
                {[
                  {
                    id: "survival-card",
                    title: "Solana Venue Survival Card",
                    src: "/api/card/survival.svg",
                    pngName: "longtail-pulse-survival-card.png",
                  },
                  {
                    id: "narrative-card",
                    title: "Sector Alpha vs. SOL Card",
                    src: "/api/card/narrative.svg",
                    pngName: "longtail-pulse-narrative-card.png",
                  },
                  {
                    id: "cohort-card",
                    title: "Launch Lifecycle Attrition Card (0–6h to 14d+)",
                    src: "/api/card/cohort.svg",
                    pngName: "longtail-pulse-cohort-attrition.png",
                  },
                ].map((card) => (
                  <div key={card.id} className="space-y-2.5">
                    <div className="overflow-hidden rounded border border-[#DCD4C6] bg-[#F7F4EC]">
                      <img
                        src={card.src}
                        alt={card.title}
                        className="h-auto w-full object-contain"
                      />
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-editorial text-sm font-bold">{card.title}</span>
                      <div className="flex flex-wrap gap-2">
                        <a
                          href={card.src}
                          download={`${card.id}.svg`}
                          className="inline-flex items-center gap-1 rounded border border-[#DCD4C6] bg-[#F7F4EC] px-2.5 py-1.5 font-mono-num text-[11px] font-semibold hover:border-[#151412]"
                        >
                          <Download className="h-3 w-3" /> SVG
                        </a>
                        <button
                          onClick={() => downloadPngFromSvg(card.src, card.pngName)}
                          className="inline-flex items-center gap-1 rounded bg-[#151412] px-2.5 py-1.5 font-mono-num text-[11px] font-semibold text-white hover:bg-[#2C2A26]"
                        >
                          <Download className="h-3 w-3" /> 2x PNG
                        </button>
                        <button
                          onClick={() => copyText(card.id, `${originUrl}${card.src}`)}
                          className="inline-flex items-center gap-1 rounded border border-[#DCD4C6] px-2.5 py-1.5 font-mono-num text-[11px] hover:border-[#151412]"
                        >
                          {copiedKey === card.id ? (
                            <Check className="h-3 w-3 text-[#1B6B4A]" />
                          ) : (
                            <Copy className="h-3 w-3" />
                          )}
                          {copiedKey === card.id ? "Copied URL" : "Copy URL"}
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Live Drop-In Iframe Widget Builder */}
            <div className="border border-[#DCD4C6] bg-[#FFFDF8] p-5">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#151412] pb-3">
                <div>
                  <h3 className="font-editorial text-xl font-bold">
                    Drop-In Embeddable Iframe Widget (Substack / Ghost / Mirror)
                  </h3>
                  <p className="text-xs text-[#57534E]">
                    Self-updating live iframe served with permissive <code>frame-ancestors *</code>{" "}
                    headers
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2 font-mono-num text-xs">
                  <button
                    onClick={() => setEmbedKind("survival")}
                    className={`rounded px-3 py-1.5 font-semibold ${
                      embedKind === "survival"
                        ? "bg-[#151412] text-white"
                        : "border border-[#DCD4C6] bg-[#F7F4EC]"
                    }`}
                  >
                    Survival Widget
                  </button>
                  <button
                    onClick={() => setEmbedKind("narrative")}
                    className={`rounded px-3 py-1.5 font-semibold ${
                      embedKind === "narrative"
                        ? "bg-[#151412] text-white"
                        : "border border-[#DCD4C6] bg-[#F7F4EC]"
                    }`}
                  >
                    Narrative Widget
                  </button>
                  <button
                    onClick={() =>
                      setEmbedTheme((t) => (t === "editorial" ? "dark" : "editorial"))
                    }
                    className="rounded border border-[#DCD4C6] bg-[#F7F4EC] px-3 py-1.5 font-semibold"
                  >
                    Theme: {embedTheme === "editorial" ? "Editorial Paper" : "Dark Slate"}
                  </button>
                </div>
              </div>

              <div className="mt-4 grid grid-cols-1 gap-5 lg:grid-cols-12">
                <div className="lg:col-span-7">
                  <iframe
                    src={embedPath}
                    title="LongTail Pulse Live Embed Preview"
                    className="h-[380px] w-full rounded border border-[#DCD4C6] bg-white"
                  />
                </div>
                <div className="flex flex-col justify-between gap-3 lg:col-span-5">
                  <div>
                    <p className="font-mono-num text-[11px] font-bold uppercase text-[#57534E]">
                      Embed HTML Snippet
                    </p>
                    <pre className="mt-2 overflow-x-auto rounded border border-[#DCD4C6] bg-[#F7F4EC] p-3 font-mono-num text-[11px] leading-relaxed text-[#151412]">
                      {embedHtml}
                    </pre>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      onClick={() => copyText("iframe-html", embedHtml)}
                      className="inline-flex items-center gap-1.5 rounded bg-[#151412] px-4 py-2 font-mono-num text-xs font-semibold text-white hover:bg-[#2C2A26]"
                    >
                      {copiedKey === "iframe-html" ? (
                        <Check className="h-3.5 w-3.5 text-[#6EE7B7]" />
                      ) : (
                        <Code2 className="h-3.5 w-3.5" />
                      )}
                      {copiedKey === "iframe-html" ? "Copied Iframe HTML" : "Copy Iframe HTML"}
                    </button>
                    <a
                      href={embedPath}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 rounded border border-[#DCD4C6] px-3 py-2 font-mono-num text-xs font-semibold hover:bg-[#EFEAE0]"
                    >
                      Open Standalone <ArrowUpRight className="h-3.5 w-3.5" />
                    </a>
                  </div>
                </div>
              </div>
            </div>

            {/* Sourced X Thread + Substack Markdown Brief */}
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
              <div className="border border-[#DCD4C6] bg-[#FFFDF8] p-5">
                <div className="flex items-center justify-between border-b border-[#151412] pb-2">
                  <h3 className="font-editorial text-xl font-bold">
                    Cited 5-Post X Research Thread
                  </h3>
                  <button
                    onClick={() =>
                      copyText("x-thread", snap.editorial.xThread.join("\n\n---\n\n"))
                    }
                    className="inline-flex items-center gap-1.5 rounded bg-[#151412] px-3 py-1.5 font-mono-num text-xs font-semibold text-white"
                  >
                    {copiedKey === "x-thread" ? (
                      <Check className="h-3.5 w-3.5 text-[#6EE7B7]" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" />
                    )}
                    {copiedKey === "x-thread" ? "Copied Thread" : "Copy All 5 Posts"}
                  </button>
                </div>

                <div className="mt-3 space-y-3">
                  {snap.editorial.xThread.map((post, idx) => (
                    <div
                      key={idx}
                      className="rounded border border-[#DCD4C6] bg-[#F7F4EC] p-3"
                    >
                      <div className="mb-1 flex items-center justify-between font-mono-num text-[10px] text-[#57534E]">
                        <span>POST {idx + 1} / 5</span>
                        <span>{post.length} / 280 CHARS</span>
                      </div>
                      <pre className="whitespace-pre-wrap font-sans text-xs leading-relaxed text-[#151412]">
                        {post}
                      </pre>
                    </div>
                  ))}
                </div>
              </div>

              <div className="border border-[#DCD4C6] bg-[#FFFDF8] p-5">
                <div className="flex items-center justify-between border-b border-[#151412] pb-2">
                  <h3 className="font-editorial text-xl font-bold">
                    Substack / Markdown Desk Brief
                  </h3>
                  <button
                    onClick={() => copyText("md-brief", snap.editorial.markdownBrief)}
                    className="inline-flex items-center gap-1.5 rounded bg-[#1E4D8C] px-3 py-1.5 font-mono-num text-xs font-semibold text-white"
                  >
                    {copiedKey === "md-brief" ? (
                      <Check className="h-3.5 w-3.5 text-[#6EE7B7]" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" />
                    )}
                    {copiedKey === "md-brief" ? "Copied Markdown" : "Copy Markdown"}
                  </button>
                </div>

                <pre className="mt-3 max-h-[470px] overflow-auto rounded border border-[#DCD4C6] bg-[#F7F4EC] p-3 font-mono-num text-[11px] leading-relaxed text-[#151412]">
                  {snap.editorial.markdownBrief}
                </pre>
              </div>
            </div>

            {/* Live Publication RSS 2.0 Feed & Time-Series Archive */}
            <div className="border border-[#DCD4C6] bg-[#FFFDF8] p-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="font-mono-num text-[11px] font-bold uppercase tracking-wider text-[#C4452B]">
                  Automated Syndication Feed &amp; Time-Series Archive ({snap.history?.length ?? 1} Snapshots)
                </p>
                <p className="text-xs text-[#57534E]">
                  Subscribe in Feedly, Substack, Slack, or Discord to receive automated Solana survival &amp; category momentum dispatches.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  onClick={() => copyText("rss-url", `${originUrl}/feed.xml`)}
                  className="inline-flex items-center gap-1.5 rounded bg-[#C4452B] px-3 py-1.5 font-mono-num text-xs font-semibold text-white hover:bg-[#A63822]"
                >
                  {copiedKey === "rss-url" ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  {copiedKey === "rss-url" ? "Copied RSS URL" : "Copy /feed.xml RSS URL"}
                </button>
                <a
                  href="/feed.xml"
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 rounded border border-[#DCD4C6] bg-[#F7F4EC] px-3 py-1.5 font-mono-num text-xs font-semibold hover:border-[#151412]"
                >
                  Open Live RSS <ArrowUpRight className="h-3.5 w-3.5" />
                </a>
              </div>
            </div>

            {/* Live CoinGecko Endpoint Provenance Drawer */}
            <div className="border border-[#DCD4C6] bg-[#FFFDF8] p-4">
              <p className="font-mono-num text-[11px] font-bold uppercase tracking-wider text-[#57534E]">
                Verified CoinGecko Analyst API Provenance ({snap.receipts.length} calls)
              </p>
              <div className="mt-2 flex flex-wrap gap-2">
                {snap.receipts.map((r, i) => (
                  <span
                    key={`${r.id}-${i}`}
                    className="rounded border border-[#DCD4C6] bg-[#F7F4EC] px-2 py-1 font-mono-num text-[10px] text-[#3F3C38]"
                  >
                    {r.endpoint} ({r.cached ? "cached" : `${r.latencyMs}ms`})
                  </span>
                ))}
              </div>
            </div>
          </div>
        )}
      </main>

      {/* Editorial Footer with Required CoinGecko Attribution */}
      <footer className="mt-10 border-t-2 border-[#151412] bg-[#FFFDF8] py-5">
        <div className="mx-auto flex max-w-7xl flex-col justify-between gap-2 px-4 font-mono-num text-xs text-[#57534E] sm:flex-row sm:items-center">
          <div>
            <strong className="text-[#151412]">LongTail Pulse</strong> · Built for Long Tail: a
            CoinGecko API Hackathon on Solana (Analytics, Data &amp; Media Track).
          </div>
          <div>
            Data powered by{" "}
            <a
              href="https://www.coingecko.com/en/api"
              target="_blank"
              rel="noreferrer"
              className="font-semibold text-[#151412] underline"
            >
              CoinGecko API
            </a>{" "}
            · Solana Mainnet RPC · Zero client-side API keys.
          </div>
        </div>
      </footer>
    </div>
  );
}
