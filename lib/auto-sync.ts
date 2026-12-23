import { neon } from "@neondatabase/serverless";
import { connectTenant, ledger } from "./t3-client";
import { saveCharges } from "./db";

// One shared slot per isolated deployment. Claim before contacting T3 so
// concurrent public dashboard polls cannot each start a tenant handshake.
export const createSlot = `create table if not exists sp_sync (
  singleton boolean primary key check (singleton),
  next_run timestamptz not null
)`;
export const claimSlot = `insert into sp_sync as s (singleton, next_run)
  values (true, now() + interval '5 minutes')
  on conflict (singleton) do update set next_run = excluded.next_run
  where s.next_run <= now() returning singleton`;

async function claim() {
  const sql = neon(process.env.DATABASE_URL!);
  try {
    return (await sql.query(claimSlot, [])).length > 0;
  } catch (error) {
    // Upgrade existing deployments on first use only.
    if ((error as { code?: string })?.code !== "42P01") throw error;
    await sql.query(createSlot, []);
    return (await sql.query(claimSlot, [])).length > 0;
  }
}

export async function autoSync(
  acquire = claim,
  read = async () => ledger(await connectTenant(), 5),
  save = saveCharges,
) {
  let stage = "claim";
  try {
    if (!(await acquire())) return;
    stage = "read";
    const rows = await read();
    stage = "save";
    const inserted = await save(rows);
    console.info("T3 ledger sync", { matched: rows.length, inserted });
  } catch {
    // Never log tenant data, connection strings or SDK errors.
    console.warn("T3 ledger sync failed", { stage });
  }
}
