import { after } from "next/server";
import { autoSync } from "@/lib/auto-sync";
import { stats } from "@/lib/db";
import { configured } from "@/lib/t3-client";
import { empty } from "@/lib/protocol";
import { reply } from "@/lib/http";
export const maxDuration = 60;
export const dynamic = "force-dynamic";
export async function GET() {
  if (!configured()) return reply(empty());
  try {
    const data = await stats();
    if (data.docs > 0) after(() => autoSync());
    return reply(data);
  } catch {
    return reply({ error: "Analytics unavailable" }, 503);
  }
}
