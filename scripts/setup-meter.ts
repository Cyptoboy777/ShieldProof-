// Operator-only, one-time testnet provisioning. Never run from a public route.
import { neon } from "@neondatabase/serverless";
import { readFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { configured, connectTenant, ledger, network } from "../lib/t3-client";
import { saveCharges } from "../lib/db";
import { digest, runScore, tail, version } from "../lib/meter";

function category(error: unknown) {
  const msg = String(error);
  if (
    /insufficient|not enough|exhausted|out of (token|credit)|low balance/i.test(
      msg,
    )
  )
    return "insufficient_credits";
  if (/not found|not registered/i.test(msg)) return "not_found";
  if (/invalid wasm|component|wasm|import|wit interface/i.test(msg))
    return "component";
  if (/access.denied|unauthori|forbidden|not allowed|permission/i.test(msg))
    return "permission";
  if (/timeout|fetch failed/i.test(msg)) return "network";
  if (/Score mismatch/.test(msg)) return "score_mismatch";
  return "unconfirmed";
}

async function setup() {
  if (!configured() || network() !== "testnet") throw Error("Testnet required");
  const wasm = await readFile("contract/score.wasm");
  if (createHash("sha256").update(wasm).digest("hex") !== digest)
    throw Error("Artifact mismatch");
  const sql = neon(process.env.DATABASE_URL!);
  await sql`create table if not exists sp_meter (digest text primary key, stage text not null, contract_id bigint, updated timestamptz not null default now())`;
  const lease =
    await sql`insert into sp_meter (digest,stage) values (${digest},'connecting') on conflict do nothing returning digest`;
  if (!lease.length) return;
  const mark = async (stage: string) => {
    await sql`update sp_meter set stage=${stage}, updated=now() where digest=${digest}`;
  };
  let stage = "connecting";
  try {
    const conn = await connectTenant();
    stage = "inventory";
    const name = conn.tenant.canonicalName(tail);
    const existing = await conn.tenant.contracts.list();
    if (existing.includes(name)) {
      const [current] = await conn.tenant.contracts.versions(tail);
      if (
        !current ||
        current.version !== version ||
        current.status !== "active" ||
        current.wasm_sha256.toLowerCase().replace(/^0x/, "") !== digest
      ) {
        await mark("version_conflict");
        return;
      }
    } else {
      stage = "register";
      await mark(stage);
      const result = await conn.tenant.contracts.register({
        tail,
        version,
        wasm,
      });
      if (result.name !== name) throw Error("Registration name mismatch");
      await sql`update sp_meter set contract_id=${result.contract_id} where digest=${digest}`;
    }
    stage = "validation";
    await mark(stage);
    await runScore(conn, "validation", {
      NAME: 1,
      EMAIL: 1,
      PHONE: 1,
      SALARY: 1,
    });
    await mark("ready");
    console.info(
      "Testnet contract returned the expected score 75 for four masked items.",
    );
    await ledger(conn, 5)
      .then(saveCharges)
      .catch(() => console.warn("Reconciliation pending"));
  } catch (error) {
    const status = stage + "_" + category(error);
    await mark(status);
    console.warn("Testnet setup stopped", status);
  }
}
if (
  process.argv.includes("--testnet") ||
  (process.env.VERCEL_ENV === "production" &&
    process.env.T3_NETWORK === "testnet" &&
    process.env.VERCEL_GIT_REPO_SLUG?.toLowerCase() === "shieldproof-")
) {
  await setup().catch(() => console.warn("Testnet setup unavailable"));
}
