import { loadPulseSnapshot } from "@/lib/analytics/data-loader";
import { fetchSolanaTelemetry } from "@/lib/solana/rpc";
import { PulseWorkspace } from "@/components/PulseWorkspace";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const [snapshot, telemetry] = await Promise.all([
    loadPulseSnapshot(),
    fetchSolanaTelemetry().catch(() => null),
  ]);

  return <PulseWorkspace initialSnapshot={snapshot} initialTelemetry={telemetry} />;
}
