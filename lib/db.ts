import { neon } from "@neondatabase/serverless";
import type { Stats, Summary } from "./protocol";
import { network, type ledger } from "./t3-client";
const db = () => neon(process.env.DATABASE_URL!);
export async function reserve(s: Summary, actor: string) {
  const sql = db();
  const [row] =
    await sql`select sp_reserve(${s.id}::uuid,${actor},${s.skill},${JSON.stringify(s.counts)}::jsonb) as status`;
  return row.status as string;
}
export async function finish(id: string, state: "done" | "unknown") {
  const sql = db();
  await sql`update sp_events set state=${state} where id=${id}::uuid and state='pending'`;
}
export async function saveCharges(rows: Awaited<ReturnType<typeof ledger>>) {
  if (!rows.length) return 0;
  const sql = db();
  const inserted = await sql`insert into sp_ledger(seq,amount,skill)
 select seq,amount,skill from jsonb_to_recordset(${JSON.stringify(rows)}::jsonb) as t(seq bigint,amount bigint,skill text)
 on conflict(seq) do nothing returning seq`;
  return inserted.length;
}
export async function stats(): Promise<Stats> {
  const sql = db();
  const [r] = await sql`select stats from sp_totals`;
  return { ...r.stats, network: network() };
}

export async function meterStatus() {
  if (network() !== "testnet") return "inactive";
  const { digest } = await import("./meter");
  const sql = db();
  const [row] = await sql`select stage from sp_meter where digest=${digest}`;
  return String(row?.stage ?? "inactive");
}

export const createMeasurement = `create table if not exists sp_measurement(
  event text primary key, skill text not null, revision bigint unique,
  amount bigint check(amount>0), state text not null,
  check((state='measured') = (amount is not null and revision is not null))
)`;
type Delta = ReturnType<typeof import("./meter").difference>;
export async function recordMeasurement(
  event: string,
  skill: Summary["skill"] | "validation",
  delta: Delta,
) {
  const sql = db();
  const rows =
    await sql`insert into sp_measurement(event,skill,revision,amount,state)
    values (${event},${skill},${delta.revision ?? null},${delta.amount ?? null},${delta.state})
    on conflict do nothing returning amount`;
  return Boolean(rows[0]?.amount);
}

export function combineCharges(
  base: Stats,
  measured: Partial<Record<Summary["skill"] | "validation", number>>,
) {
  const charges = { ...base.charges };
  let extra = 0;
  for (const key of [
    "resume-shield",
    "contract-guard",
    "dev-secret-blocker",
    "validation",
  ] as const) {
    // A partial backfill must not erase a larger measured total. Use the
    // larger per-category amount, never the sum of overlapping observations.
    const confirmed = Math.round((charges[key] ?? 0) * 1e6);
    const units = measured[key];
    if (units && Number.isSafeInteger(units) && units > 0) {
      if (units > confirmed) {
        charges[key] = units / 1e6;
        extra += units - confirmed;
      }
    }
  }
  return {
    ...base,
    charges,
    credits: (Math.round(base.credits * 1e6) + extra) / 1e6,
    ledgerCredits:
      base.credits ||
      (extra || base.docs || base.ledgerSync?.state === "failed" ? null : 0),
    measuredCredits: extra / 1e6,
  };
}
export async function measuredStats(base: Stats) {
  const sql = db();
  const rows =
    await sql`select skill, sum(amount) as units, max(state) filter(where skill='validation') as validation
   from sp_measurement group by skill`;
  const measured = Object.fromEntries(
    rows.map((r) => [r.skill, Number(r.units)]),
  );
  return {
    ...combineCharges(base, measured),
    validation: rows.find((r) => r.skill === "validation")?.validation,
  };
}
