import { createHash, randomBytes } from "node:crypto";
import { neon } from "@neondatabase/serverless";
import { verifyMessage, getBytes, Signature } from "ethers";
const db = () => neon(process.env.DATABASE_URL!);
const fingerprint = (token: string) =>
  createHash("sha256").update(token).digest("hex");
const random = () => randomBytes(32).toString("base64url");
export function signInMessage(
  address: string,
  origin: string,
  chain: number,
  challenge: string,
  now = Date.now(),
) {
  const nonce = Buffer.from(challenge, "base64");
  if (nonce.length !== 32) throw Error("Bad challenge");
  const url = new URL(origin);
  if (
    url.protocol !== "https:" &&
    !["localhost", "127.0.0.1"].includes(url.hostname)
  )
    throw Error("Invalid origin");
  return `${url.host} wants you to sign in with your Ethereum account:\n${address.toLowerCase()}\n\n\nURI: ${url.origin}\nVersion: 1\nChain ID: ${chain}\nNonce: 0x${nonce.toString("hex")}\nIssued At: ${new Date(now).toISOString()}\nExpiration Time: ${new Date(now + 300000).toISOString()}`;
}
export function proof(address: string, message: string, signature: string) {
  const bytes = getBytes(Signature.from(signature).serialized);
  if (
    verifyMessage(message, Signature.from(signature)).toLowerCase() !==
    address.toLowerCase()
  )
    throw Error("Signature mismatch");
  return new TextEncoder().encode(
    JSON.stringify({
      host_to_guest: "EthSign",
      message,
      signature: Buffer.from(bytes).toString("base64"),
    }),
  );
}
export async function issue(actor: string, network: string) {
  const token = "sp1." + random();
  await db()`insert into sp_sessions(key_hash,actor,network) values(${fingerprint(token)},${actor},${network})`;
  return token;
}
export async function lookup(token: string, network: string) {
  const [row] =
    await db()`select actor from sp_sessions where key_hash=${fingerprint(token)} and network=${network} and expires>now()`;
  if (!row?.actor) throw Error("Expired");
  return String(row.actor);
}
export async function revoke(token: string) {
  await db()`delete from sp_sessions where key_hash=${fingerprint(token)}`;
}
export async function begin() {
  const id = random();
  const sql = db();
  const [, , , rows] = await sql.transaction([
    sql`select pg_advisory_xact_lock(172945122)`,
    sql`delete from sp_sessions where expires<=now()`,
    sql`delete from sp_login where expires<=now()`,
    sql`insert into sp_login(key_hash) select ${fingerprint(id)} where (select count(*) from sp_login)<25 returning key_hash`,
  ]);
  if (!rows?.length) throw Error("Login limit");
  return id;
}
export async function deliver(id: string, signature: string) {
  const rows =
    await db()`update sp_login set signature=${signature} where key_hash=${fingerprint(id)} and signature is null and expires>now() returning key_hash`;
  return rows.length === 1;
}
export async function removeLogin(id: string) {
  await db()`delete from sp_login where key_hash=${fingerprint(id)}`;
}
export async function waitForSignature(
  id: string,
  signal: AbortSignal,
  until: number,
) {
  while (Date.now() < until && !signal.aborted) {
    const [entry] =
      await db()`delete from sp_login where key_hash=${fingerprint(id)} and signature is not null and expires>now() returning signature`;
    if (entry?.signature) return String(entry.signature);
    await new Promise((resolve) => setTimeout(resolve, 1100));
  }
  throw Error("Expired");
}
