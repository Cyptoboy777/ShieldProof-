import type { Account } from "./tee";
import { difference } from "../meter";
import type { Submission } from "./fields";
import manifest from "../../vendor/t3/manifest.json";

export type Balance = { available: number; reserved: number; version: number };
export const units = (n: number) =>
  (n / 1e6).toLocaleString("en-US", { maximumFractionDigits: 6 });
function clean(x: Balance | undefined): Balance | undefined {
  if (
    !x ||
    ![x.available, x.reserved, x.version].every(
      (n) => Number.isSafeInteger(n) && n >= 0,
    )
  )
    return;
  return { available: x.available, reserved: x.reserved, version: x.version };
}
export async function balance(v: Account): Promise<Balance | undefined> {
  if (!v.client.isAuthenticated() || v.client.getDid()?.value !== v.did) return;
  try {
    const row = clean(await v.client.getBalance());
    if (row) return row;
  } catch {
    /* Older nodes support only the sealed usage read. */
  }
  try {
    return clean((await v.client.getUsage({ limit: 1 })).balance);
  } catch {
    return;
  }
}
export type Receipt = { reference: string; received_at: number };
export async function verifyReceipt(
  v: Account,
  body: Submission,
  receipt: Receipt,
) {
  if (
    v.client.getDid()?.value !== v.did ||
    !v.client.isAuthenticated() ||
    receipt.reference !== body.request_id ||
    !Number.isSafeInteger(receipt.received_at) ||
    receipt.received_at <= 0
  )
    return false;
  const status = await v.client.executeAndDecode<{
    received: boolean;
    request_id: string;
    received_at: number;
    documents: { doc_type: string; fields_present: string[] }[];
  }>({
    contract_id: v.name,
    contract_version: manifest.version,
    function_name: "status",
    input: { request_id: receipt.reference },
  });
  const doc = body.documents[0];
  const keys = Object.keys(doc.fields).sort();
  const stored = status?.documents?.[0];
  return (
    status?.received === true &&
    status.request_id === receipt.reference &&
    status.received_at === receipt.received_at &&
    Array.isArray(status.documents) &&
    status.documents.length === 1 &&
    stored?.doc_type === doc.doc_type &&
    Array.isArray(stored.fields_present) &&
    stored.fields_present.length === keys.length &&
    [...stored.fields_present].sort().every((key, i) => key === keys[i])
  );
}

// Session-only aggregates. Never store a reference, DID, document, or balance.
const key = "sp.vault.activity.v1";
export const blankVault = () => ({
  confirmed: 0,
  measured: 0,
  units: 0,
  unconfirmed: 0,
});
export function vaultActivity() {
  try {
    const value = JSON.parse(sessionStorage.getItem(key) || "null");
    const out = blankVault();
    for (const k of Object.keys(out) as (keyof typeof out)[]) {
      if (!Number.isSafeInteger(value?.[k]) || value[k] < 0)
        return blankVault();
      out[k] = value[k];
    }
    if (out.measured <= out.confirmed) return out;
  } catch {}
  return blankVault();
}
export function recordVault(
  verified: boolean,
  before?: Balance,
  after?: Balance,
) {
  const out = vaultActivity();
  const delta = difference(before, after);
  if (verified) {
    out.confirmed++;
    if (delta.state === "measured") {
      out.measured++;
      out.units += delta.amount;
    }
  } else out.unconfirmed++;
  try {
    sessionStorage.setItem(key, JSON.stringify(out));
  } catch {}
}
export function clearVault() {
  try {
    sessionStorage.removeItem(key);
  } catch {}
}
