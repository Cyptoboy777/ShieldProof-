import { test } from "node:test";
import assert from "node:assert/strict";
import { PGlite } from "@electric-sql/pglite";
import { readFile } from "node:fs/promises";
import { autoSync, claimSlot, createSlot } from "../lib/auto-sync";
import { inspectLedger, explainEmpty } from "../lib/t3-client";

test("concurrent polls, delayed storage charges and repeated pages", async () => {
  const db = new PGlite();
  try {
    await db.exec(await readFile("schema.sql", "utf8"));
    await db.exec("drop table sp_sync");
    await db.exec(createSlot);
    const claim = async () => (await db.query(claimSlot)).rows.length === 1;
    let runs = 0;
    const read = async () => {
      runs++;
      const connection = {
        tenant: { canonicalName: (tail: string) => "test." + tail },
        client: {
          async getUsage({ after_seq }: { after_seq?: number }) {
            if (runs === 1) return { entries: [] };
            if (after_seq === undefined)
              return { entries: [], next_cursor: 11 };
            assert.equal(after_seq, 11);
            return {
              entries: [
                {
                  kind: "charge",
                  direction: "out",
                  seq_no: 11,
                  amount: 123,
                  reason: { kind: "kv_bytes", map: "test.spresume" },
                },
              ],
            };
          },
        },
      };
      return inspectLedger(
        connection as unknown as Parameters<typeof inspectLedger>[0],
        5,
      );
    };
    const poll = () =>
      autoSync(claim, read, async (rows) => {
        const r = await db.query(
          "insert into sp_ledger select seq,amount,skill from jsonb_to_recordset($1::jsonb) as t(seq bigint,amount bigint,skill text) on conflict(seq) do nothing returning seq",
          [JSON.stringify(rows)],
        );
        return r.rows.length;
      });
    const first = await Promise.all([poll(), poll(), poll()]);
    assert.deepEqual(
      first.filter(Boolean).map((r) => r?.state),
      ["empty"],
    );
    assert.equal(runs, 1);
    const total = async () =>
      (
        await db.query<{ n: number }>(
          "select (stats->>'credits')::float8 n from sp_totals",
        )
      ).rows[0].n;
    assert.equal(await total(), 0);
    for (let i = 0; i < 2; i++) {
      await db.exec(
        "update sp_sync set next_run = now() - interval '1 second'",
      );
      assert.equal((await poll())?.state, i === 0 ? "updated" : "current");
      assert.equal(await total(), 0.000123);
    }
    assert.equal(runs, 3);
  } finally {
    await db.close();
  }
});

test("a ledger outage does not write charges or reject the background task", async () => {
  let wrote = false;
  const result = await autoSync(
    async () => true,
    async () => {
      throw Error("offline");
    },
    async () => {
      wrote = true;
      return 0;
    },
  );
  assert.equal(result?.state, "failed");
  assert.equal(wrote, false);
});

test("empty results distinguish a mint, a free write, and unrelated fees", () => {
  const entry = {
    seq_no: 1,
    timestamp_ms: 2,
    amount: 1,
    kind: "charge" as const,
    direction: "out" as const,
    reason: { kind: "kv_bytes" as const, map: "own" },
  };
  const names = new Map([["own", "resume-shield" as const]]);
  assert.equal(explainEmpty([], names), "no_activity");
  assert.equal(
    explainEmpty(
      [{ ...entry, kind: "mint", direction: "in", reason: null }],
      names,
    ),
    "no_charges",
  );
  assert.equal(explainEmpty([{ ...entry, amount: 0 }], names), "zero_fee");
  assert.equal(explainEmpty([entry], new Map()), "different_map");
  assert.equal(
    explainEmpty([{ ...entry, amount: -10 }], names),
    "invalid_units",
  );
  assert.equal(
    explainEmpty(
      [
        {
          ...entry,
          reason: {
            kind: "invocation",
            script_name: "sys",
            function: "map-entry-set",
            fuel_consumed: 0,
            fuel_tokens: 1,
            host_call_count: 1,
            host_call_tokens: 0,
          },
        },
      ],
      names,
    ),
    "map_invocation",
  );
});

test("unfiltered fallback recovers only confirmed fees for the exact tenant map", async () => {
  const e = {
    seq_no: 100,
    kind: "charge",
    direction: "out",
    amount: 15,
    reason: { kind: "kv_bytes", map: "tenant.spresume" },
  };
  const conn = {
    tenant: { canonicalName: (tail: string) => "tenant." + tail },
    client: {
      getUsage: async (opts: { kinds?: string[] }) => ({
        entries: opts.kinds
          ? []
          : [
              e,
              {
                ...e,
                seq_no: 101,
                reason: { kind: "kv_bytes", map: "someone.spresume" },
              },
              { ...e, seq_no: 102, kind: "mint" },
              { ...e, seq_no: 103, direction: "in" },
            ],
      }),
    },
  };
  const result = await inspectLedger(
    conn as unknown as Parameters<typeof inspectLedger>[0],
  );
  assert.deepEqual(result.rows, [
    { skill: "resume-shield", seq: 100, amount: 15 },
  ]);
  assert.equal(result.reason, undefined);
});

test("empty default windows recover the settled page and deduplicate charges", async () => {
  const calls: number[] = [];
  const charge = {
    seq_no: 42,
    kind: "charge",
    amount: 220,
    direction: "out",
    reason: { kind: "kv_bytes", map: "tenant.spresume" },
  };
  const result = await inspectLedger(
    {
      tenant: { canonicalName: (t: string) => "tenant." + t },
      client: {
        getUsage: async ({ after_seq }: { after_seq?: number }) => {
          calls.push(after_seq ?? -1);
          return {
            balance: { last_settled_seq_no: 42 },
            entries: after_seq === 42 ? [charge, charge] : [],
            next_cursor: after_seq,
          };
        },
      },
    } as unknown as Parameters<typeof inspectLedger>[0],
    5,
  );
  assert.deepEqual(calls, [-1, -1, 42]);
  assert.deepEqual(result.rows, [
    { seq: 42, skill: "resume-shield", amount: 220 },
  ]);
});
test("a balance without ledger entries is never a confirmed fee", async () => {
  const result = await inspectLedger(
    {
      tenant: { canonicalName: (t: string) => t },
      client: {
        getUsage: async () => ({
          balance: { available: 100, last_settled_seq_no: 123 },
          entries: [],
        }),
      },
    } as unknown as Parameters<typeof inspectLedger>[0],
    5,
  );
  assert.equal(result.reason, "no_activity");
  assert.deepEqual(result.rows, []);
});

test("background sync resumes empty windows across runs without leaking a cursor", async () => {
  const entry = {
    seq_no: 19,
    kind: "charge",
    direction: "out",
    amount: 120,
    reason: { kind: "kv_bytes", map: "tenant.spresume" },
  };
  const conn = {
    tenant: { canonicalName: (t: string) => "tenant." + t },
    client: {
      getUsage: async ({ after_seq }: { after_seq?: number }) =>
        after_seq === 19
          ? { entries: [entry] }
          : { entries: [], next_cursor: after_seq === 33 ? 19 : 33 },
    },
  } as unknown as Parameters<typeof inspectLedger>[0];
  const first = await inspectLedger(conn, 2);
  assert.equal(first.diagnostic.history, "more");
  assert.deepEqual(first.checkpoint, { cursor: 19, filtered: true });
  const publicResult = await autoSync(
    async () => true,
    async () => first,
    async () => 0,
  );
  assert.ok(!JSON.stringify(publicResult).includes("checkpoint"));
  const second = await inspectLedger(conn, 2, first.checkpoint);
  assert.equal(second.diagnostic.history, "returned");
  assert.equal(second.checkpoint, undefined);
  assert.deepEqual(second.rows, [
    { seq: 19, amount: 120, skill: "resume-shield" },
  ]);
});

test("empty history with matching balance is not an itemized charge", async () => {
  const balance = {
    available: 999999999,
    reserved: 0,
    version: 45678,
    last_settled_seq_no: 89,
  };
  const result = await inspectLedger(
    {
      tenant: { canonicalName: (t: string) => t },
      client: {
        getUsage: async () => ({ entries: [], balance }),
        getBalance: async () => balance,
      },
    } as unknown as Parameters<typeof inspectLedger>[0],
    5,
  );
  assert.deepEqual(result.diagnostic, {
    history: "exhausted",
    settlement: "present",
    balanceCheck: "matched",
  });
  assert.equal(result.rows.length, 0);
  assert.doesNotMatch(JSON.stringify(result), /999999999|45678/);
});

test("unfiltered SDK defaults can recover a charge missing from an explicit window", async () => {
  const result = await inspectLedger(
    {
      tenant: { canonicalName: (t: string) => t },
      client: {
        getUsage: async (opts: object) => ({
          entries: Object.keys(opts).length
            ? []
            : [
                {
                  seq_no: 1,
                  kind: "charge",
                  direction: "out",
                  amount: 123,
                  reason: {
                    kind: "invocation",
                    script_name: "spscore",
                    function: "secrets",
                  },
                },
              ],
        }),
      },
    } as unknown as Parameters<typeof inspectLedger>[0],
    5,
  );
  assert.deepEqual(result.rows, [
    { skill: "dev-secret-blocker", amount: 123, seq: 1 },
  ]);
});
