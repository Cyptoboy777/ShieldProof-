import type { T3nClient, TenantClient } from "@terminal3/t3n-sdk";
import { privacyScore, type Counts } from "./shield";
import type { SkillId } from "./skills/types";

export const tail = "spscore";
export const version = "0.1.0";
export const digest =
  "d082c17d85c81dfbc943773d00213ba0b0ff457738c530bfb0414f1e78fe1168";
export const functions = {
  "resume-shield": "resume",
  "contract-guard": "contract",
  "dev-secret-blocker": "secrets",
} as const satisfies Record<SkillId, string>;

export async function runScore(
  conn: {
    client: Pick<T3nClient, "executeAndDecode">;
    tenant: Pick<TenantClient, "canonicalName">;
  },
  skill: SkillId | "validation",
  counts: Counts,
) {
  const result = await conn.client.executeAndDecode<{
    score: number;
    total: number;
  }>({
    contract_id: conn.tenant.canonicalName(tail),
    contract_version: version,
    function_name: skill === "validation" ? "validate" : functions[skill],
    input: { counts },
  });
  if (
    result?.score !== privacyScore(counts) ||
    result?.total !== Object.values(counts).reduce((a, b) => a + b, 0)
  )
    throw Error("Score mismatch");
  return result.score;
}

type Balance = Pick<
  Awaited<ReturnType<T3nClient["getBalance"]>>,
  "available" | "reserved" | "version"
>;
export function difference(before?: Balance, after?: Balance) {
  if (
    !before ||
    !after ||
    [before, after].some((b) =>
      [b.available, b.reserved, b.version].some(
        (n) => !Number.isSafeInteger(n) || n < 0,
      ),
    )
  )
    return { state: "unavailable" } as const;
  if (before.reserved !== after.reserved)
    return { state: "reservation_changed" } as const;
  if (before.available === after.available)
    return { state: "unchanged" } as const;
  if (
    after.available > before.available ||
    after.version !== before.version + 1
  )
    return { state: "ambiguous" } as const;
  return {
    state: "measured",
    amount: before.available - after.available,
    revision: after.version,
  } as const;
}

export async function measureScore(
  conn: Parameters<typeof runScore>[0] & {
    client: Pick<T3nClient, "getUsage">;
  },
  skill: SkillId | "validation",
  counts: Counts,
) {
  const read = async () =>
    conn.client
      .getUsage()
      .then((r) => r.balance)
      .catch(() => undefined);
  const before = await read();
  const score = await runScore(conn, skill, counts);
  const delta = difference(before, await read());
  return { score, delta };
}
