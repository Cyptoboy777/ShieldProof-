import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { digest, runScore, version } from "../lib/meter";
import { matchCharges } from "../lib/t3-client";
import type { UsageEntry } from "@terminal3/t3n-sdk";

test("release artifact matches the pinned component", async () => {
  const wasm = await readFile("contract/score.wasm");
  assert.equal(createHash("sha256").update(wasm).digest("hex"), digest);
});
test("pinned scoring sends counts only and rejects mismatches", async () => {
  const counts = { EMAIL: 1, PHONE: 1, SALARY: 1, NAME: 1 };
  let score = 75;
  const conn = {
    tenant: { canonicalName: (s: string) => "tenant." + s },
    client: {
      async executeAndDecode<T>(p: unknown) {
        assert.deepEqual(p, {
          contract_id: "tenant.spscore",
          contract_version: version,
          function_name: "resume",
          input: { counts },
        });
        return { score, total: 4 } as T;
      },
    },
  };
  assert.equal(await runScore(conn, "resume-shield", counts), 75);
  score = 80;
  await assert.rejects(runScore(conn, "resume-shield", counts), /mismatch/);
});
test("metering separates setup and validation, rejects unrelated or invalid entries", () => {
  const name = "z:example:spscore";
  const reason = {
    kind: "invocation" as const,
    script_name: name,
    function: "resume",
    fuel_consumed: 1,
    fuel_tokens: 1,
    host_call_count: 0,
    host_call_tokens: 0,
  };
  const row: UsageEntry = {
    kind: "charge",
    direction: "out",
    timestamp_ms: 123,
    seq_no: 1,
    amount: 9,
    reason,
  };
  const rows: UsageEntry[] = [
    row,
    ...["contract", "secrets", "validate", "unknown"].map((fn, i) => ({
      ...row,
      seq_no: 2 + i,
      reason: { ...reason, function: fn },
    })),
    {
      ...row,
      seq_no: 6,
      reason: { kind: "contract_register", script_name: name, version },
    },
    { ...row, reason: { ...reason, script_name: "z:other:spscore" } },
    { ...row, amount: 0 },
    { ...row, amount: 1.5 },
    { ...row, direction: "in" },
    { ...row, kind: "mint" },
  ];
  assert.deepEqual(
    matchCharges(rows, new Map(), name).map((x) => x.skill),
    [
      "resume-shield",
      "contract-guard",
      "dev-secret-blocker",
      "validation",
      "registration",
    ],
  );
});

import { difference } from "../lib/meter";
import { combineCharges, createMeasurement } from "../lib/db";
import { empty } from "../lib/protocol";
import { PGlite } from "@electric-sql/pglite";

test("strict balance measurement rejects ambiguous or reserved changes", () => {
  const start = { available: 100, reserved: 0, version: 2 };
  const end = { available: 90, reserved: 0, version: 3 };
  assert.deepEqual(difference(start, end), {
    state: "measured",
    amount: 10,
    revision: 3,
  });
  for (const b of [
    undefined,
    start,
    { ...end, version: 4 },
    { ...end, available: 101 },
    { ...end, reserved: 1 },
    { ...end, available: 1.1 },
  ])
    assert.notEqual(difference(start, b).state, "measured");
});
test("itemized amounts replace balance changes in the same category", () => {
  const base = empty("testnet");
  base.charges = { registration: 1, "resume-shield": 0.05 };
  base.credits = 1.05;
  const merged = combineCharges(base, {
    validation: 7,
    "resume-shield": 50000,
  });
  assert.equal(merged.credits, 1.050007);
  assert.equal(merged.measuredCredits, 0.000007);
  assert.equal(merged.charges["resume-shield"], 0.05);
});
test("concurrent observations cannot count one revision twice", async () => {
  const db = new PGlite();
  try {
    await db.exec(createMeasurement);
    await db.exec(
      "insert into sp_measurement values ('one','validation',1,20,'measured'),('two','resume-shield',1,20,'measured') on conflict do nothing",
    );
    assert.equal(
      (
        await db.query<{ n: number }>(
          "select count(*)::int as n from sp_measurement",
        )
      ).rows[0].n,
      1,
    );
  } finally {
    await db.close();
  }
});

test("missing, partial and complete ledger backfills never inflate or erase measured credits", () => {
  const measured = {
    "resume-shield": 45381,
    "contract-guard": 32160,
    "dev-secret-blocker": 33737,
    validation: 10587,
  };
  const base = { ...empty("testnet"), docs: 12 };
  const unconfirmed = combineCharges(base, measured);
  assert.equal(unconfirmed.ledgerCredits, null);
  assert.equal(unconfirmed.credits, 0.121865);
  const partial = combineCharges(
    { ...base, credits: 0.01, charges: { "resume-shield": 0.01 } },
    measured,
  );
  assert.equal(partial.ledgerCredits, 0.01);
  assert.equal(partial.measuredCredits, 0.111865);
  assert.equal(partial.credits, 0.121865);
  const full = combineCharges(
    { ...base, charges: unconfirmed.charges, credits: unconfirmed.credits },
    measured,
  );
  assert.equal(full.measuredCredits, 0);
  assert.equal(full.ledgerCredits, 0.121865);
  assert.equal(full.credits, 0.121865);
});
