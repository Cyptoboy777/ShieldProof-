import { after } from "next/server";
import { latestSync, refreshLedger } from "@/lib/auto-sync";
import { measuredStats, meterStatus, stats } from "@/lib/db";
import { configured } from "@/lib/t3-client";
import { empty } from "@/lib/protocol";
import { reply } from "@/lib/http";
export const maxDuration = 60;
export const dynamic = "force-dynamic";
export async function GET() {
  if (!configured()) return reply(empty());
  try {
    const data = await stats();
    data.meter = await meterStatus().catch(() => "unavailable");
    if (data.docs > 0 || data.meter === "ready") {
      data.ledgerSync = await latestSync().catch(() => undefined);
      after(() =>
        refreshLedger(data.ledgerSync).catch(() => {
          console.warn("Ledger status unavailable");
        }),
      );
    }
    data.ledgerCredits =
      data.credits ||
      (data.docs || data.ledgerSync?.state === "failed" ? null : 0);
    return reply(
      data.meter === "ready"
        ? await measuredStats(data).catch(() => ({
            ...data,
            measurementUnavailable: true,
          }))
        : data,
    );
  } catch {
    return reply({ error: "Analytics unavailable" }, 503);
  }
}
