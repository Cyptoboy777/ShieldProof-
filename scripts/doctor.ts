import { neon } from "@neondatabase/serverless";
import {
  connectTenant,
  configured,
  mapTail,
  ledger,
  network,
} from "../lib/t3-client";
import { ids } from "../lib/skills/types";
import { stats } from "../lib/db";
let step = "server environment";
try {
  if (!configured()) throw Error();
  step = "Neon schema";
  const sql = neon(process.env.DATABASE_URL!);
  await sql`select 1 from sp_login,sp_sessions,sp_ledger,sp_events limit 0`;
  const totals = await stats();
  console.log(
    "Neon schema OK. Recorded audits",
    totals.docs,
    "unique DIDs",
    totals.unique,
    "map credits",
    totals.credits,
  );
  step = "T3 trust anchor, handshake and tenant key";
  const conn = await connectTenant();
  console.log("Authenticated tenant on", network());
  step = "ledger read";
  const entries = await ledger(conn);
  console.log("Recognized storage charges in recent history", entries.length);
  for (const skill of ids) {
    step = "map " + mapTail(skill);
    if ((await conn.tenant.maps.getStatus(mapTail(skill))) !== "active")
      throw Error();
    console.log(skill, "map active");
  }
  console.log(
    "Read checks complete. Verify billing separately after an authorized audit.",
  );
} catch {
  console.error(
    "Check failed at",
    step,
    "— review local settings. No secret values printed.",
  );
  process.exitCode = 1;
}
