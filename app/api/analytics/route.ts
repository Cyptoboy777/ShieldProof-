import { stats } from "@/lib/db";
import { configured } from "@/lib/t3-client";
import { empty } from "@/lib/protocol";
import { reply } from "@/lib/http";
export const dynamic = "force-dynamic";
export async function GET() {
  if (!configured()) return reply(empty());
  try {
    return reply(await stats());
  } catch {
    return reply({ error: "Analytics unavailable" }, 503);
  }
}
