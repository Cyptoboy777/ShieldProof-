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
