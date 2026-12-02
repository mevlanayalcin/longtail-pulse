"use client";

import React, { useEffect, useRef } from "react";
import { createChart, ColorType, type UTCTimestamp } from "lightweight-charts";

export interface CandlePoint {
  time: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

export function CandleChart({
  candles,
  height = 240,
  theme = "editorial",
}: {
  candles: CandlePoint[];
  height?: number;
  theme?: "editorial" | "dark";
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || candles.length === 0) return;

    const isDark = theme === "dark";
    const chart = createChart(el, {
      width: el.clientWidth || 540,
      height,
      layout: {
        background: { type: ColorType.Solid, color: isDark ? "#11161d" : "#FFFDF8" },
        textColor: isDark ? "#cbd5e1" : "#57534E",
        fontFamily: "var(--font-jetbrains), monospace",
        fontSize: 11,
      },
      grid: {
        vertLines: { color: isDark ? "#1f2937" : "#ECE6DA" },
        horzLines: { color: isDark ? "#1f2937" : "#ECE6DA" },
      },
      rightPriceScale: {
        borderColor: isDark ? "#334155" : "#D8D1C4",
      },
      timeScale: {
        borderColor: isDark ? "#334155" : "#D8D1C4",
        timeVisible: false,
      },
    });

    const series = chart.addCandlestickSeries({
      upColor: "#1B6B4A",
      downColor: "#C4452B",
      borderUpColor: "#1B6B4A",
      borderDownColor: "#C4452B",
      wickUpColor: "#1B6B4A",
      wickDownColor: "#C4452B",
    });

    const dedup = new Map<number, CandlePoint>();
    for (const c of candles) dedup.set(c.time, c);
    const ordered = Array.from(dedup.values()).sort((a, b) => a.time - b.time);

    series.setData(
      ordered.map((c) => ({
        time: c.time as UTCTimestamp,
        open: c.open,
        high: c.high,
        low: c.low,
        close: c.close,
      }))
    );

    chart.timeScale().fitContent();

    const ro = new ResizeObserver(() => {
      if (containerRef.current) {
        chart.applyOptions({ width: containerRef.current.clientWidth });
      }
    });
    ro.observe(el);

    return () => {
      ro.disconnect();
      chart.remove();
    };
  }, [candles, height, theme]);

  if (candles.length === 0) {
    return (
      <div className="flex h-[200px] items-center justify-center border border-[#DCD4C6] bg-[#F7F4EC] text-xs font-mono-num text-[#57534E]">
        No daily OHLCV candles returned for this pool yet.
      </div>
    );
  }

  return <div ref={containerRef} className="w-full overflow-hidden rounded border border-[#DCD4C6]" />;
}
