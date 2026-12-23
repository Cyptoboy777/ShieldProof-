// One bounded testnet diagnostic, separate from customer receipts.
import { neon } from "@neondatabase/serverless";
import { connectTenant, configured, network, ledger } from "../lib/t3-client";
import { measureScore } from "../lib/meter";
import { meterStatus, createMeasurement, saveCharges } from "../lib/db";
async function check() {
  if (
    !configured() ||
    network() !== "testnet" ||
    (await meterStatus()) !== "ready"
  )
    return;
  const sql = neon(process.env.DATABASE_URL!);
  await sql.query(createMeasurement, []);
  const [lease] =
    await sql`insert into sp_measurement(event,skill,state) values ('score-v1-check','validation','started') on conflict do nothing returning event`;
  if (!lease) return;
  try {
    const conn = await connectTenant();
    const { delta } = await measureScore(conn, "validation", {
      SECRET: 2,
      CARD: 1,
    });
    await sql`update sp_measurement set state=${delta.state},revision=${delta.revision ?? null},amount=${delta.amount ?? null} where event='score-v1-check'`;
    await ledger(conn, 5)
      .then(saveCharges)
      .catch(() => console.warn("Ledger check pending"));
  } catch {
    await sql`update sp_measurement set state='unconfirmed' where event='score-v1-check' and state='started'`;
  }
}
if (
  process.argv.includes("--testnet") ||
  (process.env.VERCEL_ENV === "production" &&
    process.env.VERCEL_GIT_REPO_SLUG?.toLowerCase() === "shieldproof-")
)
  await check().catch(() => console.warn("Measurement unavailable"));
