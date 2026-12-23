import {
  readiness,
  sessionsEnabled,
  configured,
  verifyCaller,
  network,
} from "@/lib/t3-client";
import { reply } from "@/lib/http";
export const runtime = "nodejs";
export function GET() {
  return reply({
    mode: readiness(),
    enabled: sessionsEnabled(),
    receipts: configured(),
    network: network(),
  });
}
export async function POST(req: Request) {
  if (!sessionsEnabled())
    return reply({ error: "Terminal 3 is not configured." }, 503);
  const actor = await verifyCaller(req.headers.get("authorization")).catch(
    () => null,
  );
  if (!actor) return reply({ error: "T3 could not verify the session." }, 401);
  return reply({ verified: true, network: network() });
}
