const DEFAULT_BASE = "https://pro-api.coingecko.com/api/v3";

export interface ApiReceipt {
  id: string;
  endpoint: string;
  fetchedAt: string;
  latencyMs: number;
  cached: boolean;
}

interface CacheEntry<T> {
  expiresAt: number;
  data: T;
  fetchedAt: string;
}

const memoryCache = new Map<string, CacheEntry<unknown>>();

export function getCoinGeckoConfig() {
  const apiKey = process.env.COINGECKO_API_KEY?.trim();
  const baseUrl = (process.env.COINGECKO_API_BASE?.trim() || DEFAULT_BASE).replace(/\/$/, "");
  if (!apiKey) {
    throw new Error("Missing server-side COINGECKO_API_KEY environment variable.");
  }
  return { apiKey, baseUrl };
}

export async function cgFetch<T>(
  path: string,
  options: { ttlMs?: number; receiptId?: string } = {}
): Promise<{ data: T; receipt: ApiReceipt }> {
  const ttlMs = options.ttlMs ?? 45_000;
  const normalizedPath = path.startsWith("/") ? path : `/${path}`;
  const now = Date.now();
  const hit = memoryCache.get(normalizedPath);

  if (hit && hit.expiresAt > now) {
    return {
      data: hit.data as T,
      receipt: {
        id: options.receiptId ?? normalizedPath,
        endpoint: normalizedPath.split("?")[0],
        fetchedAt: hit.fetchedAt,
        latencyMs: 0,
        cached: true,
      },
    };
  }

  const { apiKey, baseUrl } = getCoinGeckoConfig();
  const started = Date.now();
  const res = await fetch(`${baseUrl}${normalizedPath}`, {
    headers: {
      "x-cg-pro-api-key": apiKey,
      accept: "application/json",
    },
    cache: "no-store",
    signal: AbortSignal.timeout(15_000),
  });

  if (!res.ok) {
    const bodyText = await res.text().catch(() => "");
    throw new Error(`CoinGecko API ${res.status} on ${normalizedPath.split("?")[0]}: ${bodyText.slice(0, 160)}`);
  }

  const data = (await res.json()) as T;
  const fetchedAt = new Date().toISOString();
  const latencyMs = Date.now() - started;

  memoryCache.set(normalizedPath, {
    expiresAt: now + ttlMs,
    data,
    fetchedAt,
  });

  // Cap cache size to avoid unbounded memory growth
  if (memoryCache.size > 300) {
    const firstKey = memoryCache.keys().next().value;
    if (firstKey) memoryCache.delete(firstKey);
  }

  return {
    data,
    receipt: {
      id: options.receiptId ?? normalizedPath,
      endpoint: normalizedPath.split("?")[0],
      fetchedAt,
      latencyMs,
      cached: false,
    },
  };
}

export interface RawPoolItem {
  id: string;
  type: string;
  attributes: {
    name?: string;
    address: string;
    base_token_price_usd?: string | null;
    quote_token_price_usd?: string | null;
    pool_created_at?: string | null;
    fdv_usd?: string | null;
    market_cap_usd?: string | null;
    reserve_in_usd?: string | null;
    price_change_percentage?: {
      m5?: string | null;
      h1?: string | null;
      h6?: string | null;
      h24?: string | null;
    };
    transactions?: {
      m5?: { buys: number; sells: number; buyers?: number; sellers?: number };
      h1?: { buys: number; sells: number; buyers?: number; sellers?: number };
      h6?: { buys: number; sells: number; buyers?: number; sellers?: number };
      h24?: { buys: number; sells: number; buyers?: number; sellers?: number };
    };
    volume_usd?: {
      m5?: string | null;
      h1?: string | null;
      h6?: string | null;
      h24?: string | null;
    };
  };
  relationships?: {
    base_token?: { data?: { id?: string } };
    quote_token?: { data?: { id?: string } };
    dex?: { data?: { id?: string } };
  };
}

export interface RawPoolResponse {
  data: RawPoolItem[];
}

export interface RawOhlcvResponse {
  data: {
    id: string;
    attributes: {
      ohlcv_list: [number, number, number, number, number, number][];
    };
  };
}

export interface RawCategoryItem {
  id: string;
  name: string;
  market_cap: number | null;
  market_cap_change_24h: number | null;
  content?: string | null;
  top_3_coins_id?: string[];
  top_3_coins?: string[];
  volume_24h: number | null;
  updated_at?: string | null;
}

export interface RawMarketCoin {
  id: string;
  symbol: string;
  name: string;
  image: string;
  current_price: number | null;
  market_cap: number | null;
  market_cap_rank: number | null;
  total_volume: number | null;
  price_change_percentage_24h: number | null;
  price_change_percentage_7d_in_currency?: number | null;
}

export interface RawWalletBalanceResponse {
  data: {
    id: string;
    attributes: {
      wallet_address: string;
      total_value_usd: string;
      total_holdings: number;
      balances: Array<{
        network?: string;
        token_address?: string;
        name?: string | null;
        symbol?: string | null;
        amount?: string | null;
        price_usd?: string | null;
        value_usd?: string | null;
        price_change_24h?: string | null;
      }>;
    };
  };
}
