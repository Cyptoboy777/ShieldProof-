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
