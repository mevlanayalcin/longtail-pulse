# LongTail Pulse

Live Solana launchpad survival observatory, sector capital rotation tracker, and drop-in publishing studio built on the CoinGecko Analyst API.

- **Live App:** https://pulse.213-182-213-210.sslip.io
- **Demo Video (1m 14s HD):** https://www.loom.com/share/e4fd181e3f294e318c026745f7405af0
- **Embeddable Survival Widget:** https://pulse.213-182-213-210.sslip.io/embed/survival
- **Embeddable Narrative Widget:** https://pulse.213-182-213-210.sslip.io/embed/narrative
- **Dynamic 1200×630 Research Cards:** `/api/card/survival.svg` · `/api/card/narrative.svg` · `/api/card/cohort.svg`
- **Track:** Long Tail: a CoinGecko API Hackathon on Solana — *Analytics, Data & Media*

## What It Measures

Most Solana dashboards display point-in-time prices without answering the questions analysts and editors actually publish about: where fresh launches survive versus decay, which sectors are rotating ahead of SOL, and how to embed live data in articles without stale screenshots.

1. **Launchpad Survival Observatory (Desk 01)**
   - Aggregates 100+ deduplicated Solana DEX pools across PumpSwap, Raydium, Meteora, and Orca via CoinGecko `/onchain/pools/megafilter`, `/onchain/networks/solana/new_pools`, and `/onchain/networks/solana/trending_pools` (filtering out spoofed fake-LP outliers).
   - Computes per-venue **Liquid Survival (`>=$25K` LP)**, **Graveyard Attrition (`<$5K` LP or `<=-50%` 24h)**, turnover ratio, buy-side flow, and the **Fresh (`<=72h`) vs. Mature (`>14d`) liquidity cliff**.
   - Renders 4 distinct 14-day normalized venue retention curves (`/ohlcv/day`) and opens live candlestick forensics for any clicked pool with a 1-click `/embed/pool/[address]` iframe snippet.

2. **Narrative Rotation & Wallet Tilt (Desk 02)**
   - Calculates 24h relative alpha against SOL (`sector 24h delta - SOL 24h return`) and daily volume/market-cap velocity across RWA, Stablecoins, DEX, Solana Memes, DePIN, and AI Agents (`/coins/categories`, `/coins/markets`, `/simple/price`).
   - Connects Phantom/Solflare/Backpack via Solana Wallet Standard or scans any Solana address via `/onchain/wallets/{address}/balances?networks=solana` to measure sector concentration against live capital inflows.

3. **Media, Embeds & Cited Thread Studio (Desk 03)**
   - Serves live `1200×630` publication-ready SVG cards (`/api/card/survival.svg`, `/api/card/narrative.svg`) with client-side 2x PNG export.
   - Provides self-updating `<iframe>` widgets (`/embed/survival`, `/embed/narrative`, `/embed/pool/[address]`) with `Content-Security-Policy: frame-ancestors *` in Editorial Paper and Dark Slate themes.
   - Generates a deterministic 5-post X research thread (`<=280` chars per post), a Substack/Markdown desk brief with exact CoinGecko endpoint provenance, and a downloadable CSV dataset.

## Screenshots

![Launchpad Survival Observatory](docs/screenshots/01-survival-observatory.png)
![14-Day Pool OHLCV Forensics](docs/screenshots/02-pool-forensics.png)
![Narrative Rotation & Wallet Tilt](docs/screenshots/03-narrative-wallet-tilt.png)
![Media, Embeds & Cited Thread Studio](docs/screenshots/04-media-embed-studio.png)

## Local Setup

```bash
cp .env.example .env.local
# Add your server-side COINGECKO_API_KEY in .env.local
pnpm install
pnpm verify:secrets
pnpm typecheck
pnpm test
pnpm dev
```

## Security & Attribution

- `COINGECKO_API_KEY` is read strictly in server-side Next.js Route Handlers and Server Components; zero keys are exposed in client bundles or committed to Git.
- Market, on-chain pool, OHLCV, category, and wallet balance data powered by the [CoinGecko API](https://www.coingecko.com/en/api). Live slot, epoch, and TPS telemetry sourced from Solana Mainnet RPC.

## License

MIT

## 4-Quadrant Liquidity Map, Hourly Time-Series Archive & RSS Feed (v2 Upgrade)

- **4-Quadrant Liquidity vs. Turnover Bubble Map:** Plots all live deduplicated Solana DEX pools on log-scaled Liquidity Depth (`$25K` survival line) vs. 24h Volume/LP Turnover (`1x` velocity line); clicking any bubble opens live 14-day OHLCV candlestick forensics.
- **24/7 Hourly Time-Series Archiver & Live RSS 2.0 Syndication (`/feed.xml`, `/api/history`):** Runs on an hourly `systemd` timer accumulating timestamped Solana survival snapshots and exposing a deduplicated RSS 2.0 XML feed for newsletters and bots.
- **9/9 Vitest unit tests** passing (`0` secrets, `0` E2E errors).

![4-Quadrant Liquidity vs. Turnover Bubble Map](docs/screenshots/05-quadrant-bubble-map.png)

## How CoinGecko API is Used

All API requests run strictly server-side using `COINGECKO_API_KEY` (never exposed to client bundles) with in-memory TTL caching and endpoint provenance receipts shown in Desk 03:
- `/onchain/pools/megafilter`, `/onchain/networks/solana/new_pools`, `/onchain/networks/solana/trending_pools` — Aggregates 110+ deduplicated Solana DEX pools across PumpSwap, Raydium, Meteora, and Orca to compute venue survival, graveyard share, the 5-bucket launch lifecycle attrition curve (`0–6h` to `14d+`), and the 4-quadrant liquidity vs. turnover bubble map.
- `/onchain/networks/solana/pools/{address}/ohlcv/day` — Powers 4 distinct 14-day normalized venue trajectories and interactive candlestick forensics for any clicked pool.
- `/coins/categories`, `/coins/markets?category=solana-ecosystem`, `/simple/price` — Computes 24h sector relative alpha against SOL and turnover velocity across RWA, Stablecoins, DEX, Solana Memes, DePIN, and AI Agents.
- `/onchain/wallets/{address}/balances?networks=solana` — Maps connected or pasted Solana wallets into sector allocations against live market inflows.
- **24/7 Hourly Archive & Media Outputs:** A `systemd` timer archives live snapshots every hour (`/api/history`), feeding the Multi-Hour Live Survival Telemetry chart, three dynamic `1200×630` SVG/PNG cards (`/api/card/survival.svg`, `/api/card/narrative.svg`, `/api/card/cohort.svg`), live `<iframe>` widgets (`/embed/*`), and a deduplicated RSS 2.0 feed (`/feed.xml`).

## How Solana is Used

- **Solana Mainnet RPC (`getEpochInfo`, `getRecentPerformanceSamples`):** Streams live slot, epoch progress %, and real-time network TPS in the editorial masthead (`/api/solana/telemetry`).
- **Solana Wallet Standard (`@solana/wallet-adapter-react`):** Auto-detects Phantom, Solflare, and Backpack for 1-click wallet narrative tilt analysis without legacy USB adapter bloat.
- **On-Chain Deep Links:** Every pool and wallet links directly to Solscan and serves live per-pool embeddable widgets (`/embed/pool/[address]`).

*Built from scratch during Long Tail: a CoinGecko API Hackathon on Solana (Dec 1–15, 2026). Data provided by [CoinGecko API](https://www.coingecko.com/en/api).*
