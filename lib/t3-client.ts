// Server and operator scripts only. The client UI imports the protocol, never this module.
import { createHmac } from "node:crypto";
import { functions, tail, version } from "./meter";
import { ids, type SkillId } from "./skills/types";
import type { Summary } from "./protocol";
import type { UsageEntry } from "@terminal3/t3n-sdk";
export function network() {
  return process.env.T3_NETWORK?.trim() === "production"
    ? "production"
    : "testnet";
}
// Public readiness reports only an operational state. No environment values.
export function readiness() {
  if (process.env.T3_LIVE?.trim() !== "true") return "disabled";
  if (!["testnet", "production"].includes(process.env.T3_NETWORK?.trim() || ""))
    return "network_required";
  if (!process.env.DATABASE_URL?.trim()) return "storage_required";
  if ((process.env.DID_PEPPER?.trim().length ?? 0) < 32)
    return "identity_required";
  if (!process.env.T3N_API_KEY?.trim()) return "identity_only";
  return "ready";
}
export function configured() {
  return readiness() === "ready";
}
export function sessionsEnabled() {
  const state = readiness();
  return state === "ready" || state === "identity_only";
}
export const mapTail = (id: SkillId) =>
  ["spresume", "spcontract", "spsecret"][ids.indexOf(id)];
export async function verifyCaller(header: string | null) {
  if (!sessionsEnabled()) throw Error("Disabled");
  const bearer = header?.match(/^Bearer ([A-Za-z0-9._~+/=-]{12,8192})$/)?.[1];
  if (!bearer || /^(?:0x)?[a-f0-9]{64}$/i.test(bearer))
    throw Error("OAuth required");
  if (/^sp1\.[\w-]{43}$/.test(bearer)) {
    const { lookup } = await import("./wallet-session");
    return lookup(bearer, network());
  }
  const { discoverWhoami, NODE_URLS } = await import("@terminal3/t3n-sdk");
  const { did } = await discoverWhoami({
    baseUrl: NODE_URLS[network()],
    bearer,
    timeoutMs: 8000,
  });
  return pseudonym(did);
}
export function pseudonym(did: string) {
  if (!/^did:t3n:[a-zA-Z0-9:._-]+$/.test(did)) throw Error("No verified DID");
  return createHmac("sha256", process.env.DID_PEPPER!)
    .update(network() + "|" + did)
    .digest("hex");
}
export async function connectTenant() {
  if (!configured()) throw Error("T3 live settings incomplete");
  const sdk = await import("@terminal3/t3n-sdk");
  const env = network(),
    key = process.env.T3N_API_KEY!;
  sdk.setEnvironment(env);
  const address = sdk.eth_get_address(key);
  const client = new sdk.T3nClient({
    wasmComponent: await sdk.loadWasmComponent(),
    trustAnchor: await sdk.resolveTrustAnchor(env),
    handlers: { EthSign: sdk.metamask_sign(address, undefined, key) },
  });
  await client.handshake();
  const tenantDid = (await client.authenticate(sdk.createEthAuthInput(address)))
    .value;
  const tenant = new sdk.TenantClient({
    t3n: client,
    tenantDid,
    environment: env,
    baseUrl: sdk.NODE_URLS[env],
  });
  return { client, tenant };
}
export function matchCharges(
  entries: UsageEntry[],
  names: Map<string, SkillId>,
  contractName?: string,
) {
  return entries.flatMap((e) => {
    if (e.kind !== "charge" || e.direction !== "out") return [];
    const r = e.reason;
    let skill: SkillId | "registration" | "validation" | undefined;
    if (r?.kind === "kv_bytes") skill = names.get(r.map);
    else if (
      contractName &&
      r?.kind === "invocation" &&
      r.script_name === contractName
    ) {
      skill =
        r.function === "validate"
          ? "validation"
          : ids.find((id) => functions[id] === r.function);
    } else if (
      contractName &&
      r?.kind === "contract_register" &&
      r.script_name === contractName &&
      r.version === version
    )
      skill = "registration";
    if (
      !skill ||
      !Number.isSafeInteger(e.seq_no) ||
      e.seq_no < 0 ||
      !Number.isSafeInteger(e.amount) ||
      e.amount <= 0
    )
      return [];
    return [{ seq: e.seq_no, amount: e.amount, skill }];
  });
}
type Connection = Awaited<ReturnType<typeof connectTenant>>;
// Expose only a fixed explanation. Never publish the raw tenant feed.
export function explainEmpty(
  entries: UsageEntry[],
  names: Map<string, SkillId>,
) {
  if (!entries.length) return "no_activity";
  const charges = entries.filter((e) => e.kind === "charge");
  if (!charges.length) return "no_charges";
  const outgoing = charges.filter((e) => e.direction === "out");
  if (!outgoing.length) return "no_outbound";
  const storage = outgoing.filter((e) => e.reason?.kind === "kv_bytes");
  const owned = storage.filter(
    (e) => e.reason?.kind === "kv_bytes" && names.has(e.reason.map),
  );
  if (owned.length)
    return owned.every((e) => e.amount === 0) ? "zero_fee" : "invalid_units";
  if (storage.length) return "different_map";
  if (
    outgoing.some(
      (e) =>
        e.reason?.kind === "invocation" &&
        e.reason.function === "map-entry-set",
    )
  )
    return "map_invocation";
  if (outgoing.some((e) => e.reason?.kind === "invocation"))
    return "invocation";
  return "other_fees";
}

export async function inspectLedger({ client, tenant }: Connection, pages = 1) {
  const names = new Map(
    ids.map((id) => [tenant.canonicalName(mapTail(id)), id]),
  );
  const contract = tenant.canonicalName(tail);
  // The default window can be empty even when the balance has a settlement
  // cursor. Probe that inclusive boundary once, then follow only older pages.
  // Never manufacture an entry from a balance or a receipt.
  const seen = new Map<number, UsageEntry>();
  let settled = 0;
  async function pageThrough(filtered: boolean, start?: number) {
    let cursor = start;
    for (let i = 0; i < pages; i++) {
      const result = await client.getUsage({
        limit: 200,
        ...(filtered ? { kinds: ["charge" as const] } : {}),
        ...(cursor === undefined ? {} : { after_seq: cursor }),
      });
      const seq = result.balance?.last_settled_seq_no;
      if (Number.isSafeInteger(seq) && seq > settled) settled = seq;
      for (const entry of result.entries) {
        if (!seen.has(entry.seq_no)) seen.set(entry.seq_no, entry);
      }
      const next = result.next_cursor;
      if (
        next == null ||
        !Number.isSafeInteger(next) ||
        next < 0 ||
        (cursor !== undefined && next >= cursor)
      )
        break;
      cursor = next;
    }
  }
  await pageThrough(true);
  if (!matchCharges([...seen.values()], names, contract).length) {
    await pageThrough(false);
    if (!seen.size && settled > 0) await pageThrough(false, settled);
  }
  const entries = [...seen.values()];
  const rows = matchCharges(entries, names, contract);
  return {
    rows,
    reason: rows.length ? undefined : explainEmpty(entries, names),
  } as const;
}

export async function ledger(conn: Connection, pages = 1) {
  return (await inspectLedger(conn, pages)).rows;
}
export async function seal(conn: Connection, s: Summary) {
  // No text, browser tokens, DID, or reversible mapping ever enters the map.
  await conn.tenant.maps.entrySet(
    mapTail(s.skill),
    s.id,
    JSON.stringify({ v: 1, skill: s.skill, counts: s.counts }),
  );
}
export function preview(skill: SkillId) {
  if (process.env.NODE_ENV === "development")
    console.info("[ShieldProof] local preview", skill);
  return { verified: false, recorded: false, mode: "preview" };
}
