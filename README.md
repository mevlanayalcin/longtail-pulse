# LongTail Pulse

Live Solana DEX liquidity-threshold observatory, category 24h momentum tracker, and drop-in publishing studio built on the CoinGecko Analyst API.

- **Live App:** https://pulse.94-237-97-125.sslip.io
- **Demo Video (1m 14s HD):** https://www.loom.com/share/e4fd181e3f294e318c026745f7405af0
- **Embeddable Survival Widget:** https://pulse.94-237-97-125.sslip.io/embed/survival
- **Embeddable Narrative Widget:** https://pulse.94-237-97-125.sslip.io/embed/narrative
- **Dynamic 1200×630 Research Cards:** `/api/card/survival.svg` · `/api/card/narrative.svg` · `/api/card/cohort.svg`
- **RSS 2.0 Feed & Time-Series JSON:** `/feed.xml` · `/api/history`
- **Track:** Long Tail: a CoinGecko API Hackathon on Solana — *Analytics, Data & Media*

## What It Measures (Methodology & Scope)

Most Solana dashboards display point-in-time prices without giving analysts reproducible cross-sectional liquidity tables or drop-in publication embeds:

1. **Sampled Liquidity-Threshold Observatory (Desk 01)**
   - Aggregates 100+ deduplicated page-1 Solana DEX pools across PumpSwap, Raydium, Meteora, and Orca via CoinGecko `/onchain/pools/megafilter`, `/onchain/networks/solana/new_pools`, and `/onchain/networks/solana/trending_pools` (filtering spoofed fake-LP outliers).
   - Reports **sampled liquidity-threshold share (`>=$25K` LP)**, **graveyard share (`<$5K` LP or `<=-50%` 24h)**, turnover ratio, buy-side flow, and the **Fresh (`<=72h`) vs. Mature (`>14d`) observed liquidity gap** (preserving empty cohort medians as `null` rather than `$0`). Note: this is a cross-sectional snapshot of discoverable pools, not a full launch census.
   - Renders 4 distinct 14-day normalized venue price curves (`/ohlcv/day`), a **4-Quadrant Liquidity vs. Turnover Bubble Map**, and live candlestick forensics for any clicked pool with a 1-click `/embed/pool/[address]` iframe snippet.

2. **Category 24h Momentum vs. SOL & Wallet Tilt (Desk 02)**
   - Compares 24h market-cap percentage change across tracked CoinGecko categories (including global categories like RWA, Stablecoins, AI Agents, and Solana-specific categories like Solana Memes) against SOL's 24h return (`/coins/categories`, `/coins/markets`, `/simple/price`). This measures relative 24h category momentum rather than net on-chain capital inflows; nested CoinGecko categories can overlap.
   - Connects Phantom/Solflare/Backpack via Solana Wallet Standard or scans any Solana address via `/onchain/wallets/{address}/balances?networks=solana` to view wallet sector tilt.

3. **Media, Embeds, Time-Series Archive & Cited Thread Studio (Desk 03)**
   - Serves live `1200×630` SVG research cards (`/api/card/survival.svg`, `/api/card/narrative.svg`, `/api/card/cohort.svg`) with client-side 2x PNG export and explicit CoinGecko attribution.
   - Provides self-updating `<iframe>` widgets (`/embed/survival`, `/embed/narrative`, `/embed/pool/[address]`) with `Content-Security-Policy: frame-ancestors *` in Editorial Paper and Dark Slate themes.
   - Archives timestamped snapshots to `data/pulse-history.jsonl` (untracked at runtime, updated via an hourly `systemd` timer plus live captures) feeding `/api/history` and a deduplicated RSS 2.0 feed (`/feed.xml`).
   - Generates a deterministic 5-post X research thread (`<=280` chars per post), a Substack/Markdown desk brief with exact CoinGecko endpoint provenance, and a downloadable CSV dataset (never fabricating a fallback winner when category data is unavailable).

## Screenshots

![Launchpad Survival Observatory](docs/screenshots/01-survival-observatory.png)
![14-Day Pool OHLCV Forensics](docs/screenshots/02-pool-forensics.png)
![Narrative Rotation & Wallet Tilt](docs/screenshots/03-narrative-wallet-tilt.png)
![Media, Embeds & Cited Thread Studio](docs/screenshots/04-media-embed-studio.png)
![4-Quadrant Liquidity vs. Turnover Bubble Map](docs/screenshots/05-quadrant-bubble-map.png)

## How CoinGecko API is Used

All API requests run strictly server-side using `COINGECKO_API_KEY` (never exposed to client bundles) with in-memory TTL caching and endpoint provenance shown in Desk 03:
- `/onchain/pools/megafilter`, `/onchain/networks/solana/new_pools`, `/onchain/networks/solana/trending_pools` — Builds the sampled 110+ deduplicated Solana DEX pool table across PumpSwap, Raydium, Meteora, and Orca, the 5-bucket pool-age distribution (`0–6h` to `14d+`), and the 4-quadrant liquidity vs. turnover bubble map.
- `/onchain/networks/solana/pools/{address}/ohlcv/day` — Powers 4 distinct 14-day normalized venue trajectories and interactive candlestick forensics for any clicked pool.
- `/coins/categories`, `/coins/markets?category=solana-ecosystem`, `/simple/price` — Powers 24h category momentum vs. SOL and turnover velocity.
- `/onchain/wallets/{address}/balances?networks=solana` — Maps connected or pasted Solana wallets into sector allocations.

## How Solana is Used

- **Solana Mainnet RPC (`getEpochInfo`, `getRecentPerformanceSamples`):** Streams live slot, epoch progress %, and real-time network TPS in the editorial masthead (`/api/solana/telemetry`) with multi-RPC failover.
- **Solana Wallet Standard (`@solana/wallet-adapter-react`):** Auto-detects Phantom, Solflare, and Backpack for 1-click wallet sector tilt analysis.
- **On-Chain Deep Links:** Every pool and wallet links directly to Solscan and serves live per-pool embeddable widgets (`/embed/pool/[address]`).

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

## Security, Boilerplate Disclosure & Attribution

- `COINGECKO_API_KEY` is read strictly in server-side Next.js Route Handlers and Server Components; zero keys are exposed in client bundles or committed to Git.
- *Shared boilerplate disclosure:* Built as an independent Analytics, Data & Media entry for the Long Tail Hackathon; shares only lightweight Next.js/Tailwind/Wallet-Standard/secret-scan scaffolding with the author's other independent track repos.
- Market, on-chain pool, OHLCV, category, and wallet balance data powered by the [CoinGecko API](https://www.coingecko.com/en/api). Live slot, epoch, and TPS telemetry sourced from Solana Mainnet RPC.

## License

MIT — Built from scratch during Long Tail: a CoinGecko API Hackathon on Solana (Dec 1–15, 2026). Data provided by [CoinGecko API](https://www.coingecko.com/en/api).
