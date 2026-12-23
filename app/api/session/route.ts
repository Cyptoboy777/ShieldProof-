import { configured, verifyCaller, network } from "@/lib/t3-client";
import { reply } from "@/lib/http";
export const runtime = "nodejs";
export function GET() {
  return reply({ enabled: configured(), network: network() });
}
export async function POST(req: Request) {
  if (!configured())
    return reply({ error: "Terminal 3 is not configured." }, 503);
  const actor = await verifyCaller(req.headers.get("authorization")).catch(
    () => null,
  );
  if (!actor)
    return reply({ error: "T3 could not verify the OAuth bearer." }, 401);
  return reply({ verified: true, network: network() });
}
