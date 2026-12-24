import { neon } from "@neondatabase/serverless";
import { connectTenant, inspectLedger, mapTail } from "./t3-client";
import { ids } from "./skills/types";
import type { Stats } from "./protocol";
import { saveCharges } from "./db";

// One shared slot per isolated deployment. Claim before contacting T3 so
// concurrent public dashboard polls cannot each start a tenant handshake.
export const createSlot = `create table if not exists sp_sync (
  singleton boolean primary key check (singleton),
  next_run timestamptz not null,
  result jsonb
)`;
export const claimSlot = `insert into sp_sync as s (singleton, next_run)
  values (true, now() + interval '5 minutes')
  on conflict (singleton) do update set next_run = excluded.next_run
  where s.next_run <= now()
  returning singleton`;

async function claim() {
  const sql = neon(process.env.DATABASE_URL!);
  try {
    return (await sql.query(claimSlot, [])).length > 0;
  } catch (error) {
    // Upgrade existing deployments on first use only.
    const code = (error as { code?: string })?.code;
    if (code === "42P01") await sql.query(createSlot, []);
    else if (code === "42703") {
      await sql`alter table sp_sync add column if not exists result jsonb`;
    } else throw error;
    return (await sql.query(claimSlot, [])).length > 0;
  }
}

type Result = NonNullable<Stats["ledgerSync"]>;
export async function latestSync(): Promise<Result | undefined> {
  const sql = neon(process.env.DATABASE_URL!);
  const [row] =
    await sql`select result - 'checkpoint' as result from sp_sync where singleton`;
  return row?.result ?? undefined;
}

// Check one existing receipt when the usage feed is completely empty.
// Cache the result until another receipt arrives. No new map writes.
async function checkReceipt(
  conn: Awaited<ReturnType<typeof connectTenant>>,
  previous?: Result,
): Promise<NonNullable<Result["receiptCheck"]>> {
  const sql = neon(process.env.DATABASE_URL!);
  const [row] =
    await sql`select id, skill, created from sp_events where state='done' order by created desc limit 1`;
  if (!row || !ids.includes(row.skill)) return "unavailable";
  if (
    previous?.diagnostic &&
    previous.receiptCheck &&
    previous.receiptCheck !== "unavailable" &&
    Date.parse(previous.at) >= new Date(row.created).getTime()
  )
    return previous.receiptCheck;
  const raw = await conn.tenant.maps.entryGet(mapTail(row.skill), row.id);
  if (raw === null) return "missing";
  const record = JSON.parse(raw);
  return record?.v === 1 && record?.skill === row.skill
    ? "verified"
    : "unavailable";
}

export async function refreshLedger(previous?: Result) {
  let check: Result["receiptCheck"];
  let checkpoint: import("./t3-client").Checkpoint | undefined;
  const sql = neon(process.env.DATABASE_URL!);
  let next: typeof checkpoint;
  const result = await autoSync(claim, async () => {
    const [last] =
      await sql`select result->'checkpoint' as bookmark from sp_sync where singleton`;
    checkpoint = last?.bookmark ?? undefined;
    const conn = await connectTenant();
    const feed = await inspectLedger(conn, 5, checkpoint);
    next = feed.checkpoint;
    if (feed.reason === "no_activity") {
      check = await checkReceipt(conn, previous).catch(
        () => "unavailable" as const,
      );
    }
    return feed;
  });
  if (result && check) result.receiptCheck = check;
  if (!result) return;
  if (result.state !== "failed") checkpoint = next;
  await sql`update sp_sync set result = ${JSON.stringify({ ...result, checkpoint })}::jsonb where singleton`;
}

export async function autoSync(
  acquire = claim,
  read = async () => inspectLedger(await connectTenant(), 5),
  save = saveCharges,
): Promise<Result | undefined> {
  let stage = "claim";
  try {
    if (!(await acquire())) return;
    stage = "read";
    const { rows, reason, diagnostic } = await read();
    stage = "save";
    const inserted = await save(rows);
    console.info("T3 ledger sync", { matched: rows.length, inserted });
    return {
      at: new Date().toISOString(),
      reason,
      diagnostic,
      state: inserted ? "updated" : rows.length ? "current" : "empty",
    };
  } catch {
    // Never log tenant data, connection strings or SDK errors.
    console.warn("T3 ledger sync failed", { stage });
    if (stage !== "claim")
      return { at: new Date().toISOString(), state: "failed" };
  }
}
