import { PublicKey } from "@solana/web3.js";

export interface SolanaTelemetry {
  slot: number;
  epoch: number;
  epochProgressPct: number;
  tps: number;
  rpcEndpoint: string;
  fetchedAt: string;
}

let cachedTelemetry: { expiresAt: number; data: SolanaTelemetry } | null = null;

export function isValidSolanaAddress(address: string): boolean {
  try {
    new PublicKey(address.trim());
    return address.trim().length >= 32 && address.trim().length <= 44;
  } catch {
    return false;
  }
}

const FALLBACK_RPCS = [
  "https://solana-rpc.publicnode.com",
  "https://api.mainnet-beta.solana.com",
];

function getRpcPool(): string[] {
  const custom = process.env.SOLANA_RPC_URL?.trim();
  return Array.from(
    new Set([custom && custom !== "https://api.mainnet-beta.solana.com" ? custom : null, ...FALLBACK_RPCS].filter((x): x is string => Boolean(x)))
  );
}

async function rpcCall<T>(method: string, params: unknown[]): Promise<{ result: T; rpcUrl: string }> {
  let lastErr: unknown = null;
  for (const rpcUrl of getRpcPool()) {
    try {
      const res = await fetch(rpcUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
        cache: "no-store",
        signal: AbortSignal.timeout(5_000),
      });
      if (!res.ok) throw new Error(`Solana RPC HTTP ${res.status}`);
      const payload = (await res.json()) as { result?: T; error?: { message?: string } };
      if (payload.error || payload.result === undefined) {
        throw new Error(payload.error?.message || "Solana RPC error");
      }
      return { result: payload.result, rpcUrl };
    } catch (err) {
      lastErr = err;
    }
  }
  throw lastErr instanceof Error ? lastErr : new Error("All Solana RPC endpoints failed");
}

export async function fetchSolanaTelemetry(): Promise<SolanaTelemetry> {
  const now = Date.now();
  if (cachedTelemetry && cachedTelemetry.expiresAt > now) {
    return cachedTelemetry.data;
  }

  const [epochRes, perfRes] = await Promise.all([
    rpcCall<{
      absoluteSlot: number;
      epoch: number;
      slotIndex: number;
      slotsInEpoch: number;
    }>("getEpochInfo", [{ commitment: "confirmed" }]),
    rpcCall<
      Array<{
        numTransactions: number;
        numNonVoteTransactions?: number;
        samplePeriodSecs: number;
      }>
    >("getRecentPerformanceSamples", [4]),
  ]);
  const epochInfo = epochRes.result;
  const perfSamples = perfRes.result;
  const rpcUrl = epochRes.rpcUrl;

  const validSamples = perfSamples.filter((s) => s.samplePeriodSecs > 0);
  const avgTps =
    validSamples.length > 0
      ? Math.round(
          validSamples.reduce((acc, s) => acc + s.numTransactions / s.samplePeriodSecs, 0) /
            validSamples.length
        )
      : 0;

  const epochProgressPct =
    epochInfo.slotsInEpoch > 0
      ? Number(((epochInfo.slotIndex / epochInfo.slotsInEpoch) * 100).toFixed(2))
      : 0;

  const data: SolanaTelemetry = {
    slot: epochInfo.absoluteSlot,
    epoch: epochInfo.epoch,
    epochProgressPct,
    tps: avgTps,
    rpcEndpoint: new URL(rpcUrl).hostname,
    fetchedAt: new Date().toISOString(),
  };

  cachedTelemetry = { expiresAt: now + 20_000, data };
  return data;
}
