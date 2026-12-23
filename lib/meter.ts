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
