import type { T3nClient, TenantClient } from "@terminal3/t3n-sdk";
import manifest from "../../vendor/t3/manifest.json";
import type { Submission } from "./fields";

type SDK = typeof import("@terminal3/t3n-sdk");
type Vault = {
  client: T3nClient;
  tenant: TenantClient;
  did: string;
  name: string;
};
type Destination = Pick<Vault, "name"> & {
  tenant: {
    contracts: Pick<TenantClient["contracts"], "list" | "versions">;
    maps: Pick<TenantClient["maps"], "getStatus">;
  };
};
export class VaultCreditRequired extends Error {}

export async function connect() {
  const path = "/vault-assets/t3.mjs";
  const sdk: SDK = await import(/* webpackIgnore: true */ path);
  const baseUrl = location.origin + "/api/vault/tee";
  const trustAnchor = await sdk.fetchTrustedManifest("testnet", { baseUrl });
  if (sdk.isUnsafeTrustServer(trustAnchor)) throw Error("Unverified node");
  let walletAddress = "";
  const client = new sdk.T3nClient({
    handlers: {
      EthSign: async (event) => {
        if (!walletAddress) throw Error("Wallet sign-in not requested");
        const address = walletAddress;
        walletAddress = "";
        return sdk.metamask_sign(address)(event);
      },
    },
    baseUrl,
    trustAnchor,
    wasmComponent: await sdk.loadWasmComponent(),
  });
  const handshake = await client.handshake();
  if (handshake.authenticated || client.isAuthenticated())
    throw Error("Fresh sign-in required");
  return async (
    auth:
      | { kind: "wallet" }
      | { kind: "email"; email: string; getOtpCode: () => Promise<string> },
  ): Promise<Vault> => {
    if (auth.kind === "wallet")
      walletAddress = await sdk.metamask_get_address();
    const input =
      auth.kind === "wallet"
        ? sdk.createEthAuthInput(walletAddress)
        : sdk.createEmailOtpAuthInput({
            email: auth.email,
            getOtpCode: auth.getOtpCode,
          });
    const did = (await client.authenticate(input)).value;
    if (
      !client.isAuthenticated() ||
      !did.startsWith("did:t3n:") ||
      client.getDid()?.value !== did
    )
      throw Error("Account not verified");
    const tenant = new sdk.TenantClient({
      t3n: client,
      baseUrl,
      tenantDid: did,
    });
    const me = (await tenant.tenant.me().catch((error: unknown) => {
      if (
        error instanceof Error &&
        /\bInsufficientCredit\b/.test(error.message)
      )
        throw new VaultCreditRequired();
      throw error;
    })) as { status?: string } | null;
    if (!me || (me.status !== undefined && me.status !== "active"))
      throw Error("Active developer account required");
    return { client, tenant, did, name: tenant.canonicalName(manifest.tail) };
  };
}
export type Login = Awaited<ReturnType<typeof connect>>;
export type Account = Awaited<ReturnType<Login>>;

// Never interpret a network failure as an absent contract. Refuse conflicting
// deployments and partial setups instead of overwriting another app's maps.
export async function inspect({ tenant, name }: Destination) {
  const exists = (await tenant.contracts.list()).includes(name);
  if (exists) {
    const [version] = await tenant.contracts.versions(manifest.tail);
    if (
      !version ||
      version.name !== name ||
      version.status !== "active" ||
      version.version !== manifest.version ||
      version.wasm_sha256.toLowerCase().replace(/^0x/, "") !== manifest.sha256
    )
      throw Error("Contract mismatch");
  }
  for (const map of manifest.maps) {
    const status = await tenant.maps.getStatus(map);
    if (status !== (exists ? "active" : "absent")) throw Error("Map conflict");
  }
  return exists ? "ready" : "missing";
}
function verifyAccount(v: Vault) {
  if (
    !v.client.isAuthenticated() ||
    v.client.getDid()?.value !== v.did ||
    v.tenant.canonicalName(manifest.tail) !== v.name
  )
    throw Error("Account changed");
}
export async function setup(v: Vault, consent: boolean) {
  if (!consent) throw Error("Setup permission required");
  verifyAccount(v);
  if ((await inspect(v)) !== "missing") throw Error("Vault already exists");
  const res = await fetch("/vault-assets/doc-intake.wasm", {
    credentials: "omit",
    redirect: "error",
  });
  if (!res.ok) throw Error("Cannot fetch vault contract");
  const wasm = new Uint8Array(await res.arrayBuffer());
  const hash = Array.from(
    new Uint8Array(await crypto.subtle.digest("SHA-256", wasm)),
    (b) => b.toString(16).padStart(2, "0"),
  ).join("");
  if (hash !== manifest.sha256) throw Error("Vault integrity check failed");
  const { tenant } = v;
  const { name, contract_id: id } = await tenant.contracts.register({
    tail: manifest.tail,
    version: manifest.version,
    wasm,
  });
  if (name !== v.name || !Number.isSafeInteger(id))
    throw Error("Unconfirmed registration");
  for (const tail of manifest.maps) {
    await tenant.maps.create({
      tail,
      visibility: "private",
      writers: { only: [id] },
      readers: { only: [id] },
    });
  }
  await tenant.maps.entrySet("config", "contract_id", String(id));
  if ((await inspect(v)) !== "ready") throw Error("Setup unconfirmed");
}
export async function seal(
  v: Vault,
  body: Submission,
  beforeWrite?: () => Promise<void>,
) {
  verifyAccount(v);
  if ((await inspect(v)) !== "ready") throw Error("Vault unavailable");
  verifyAccount(v);
  await beforeWrite?.();
  verifyAccount(v);
  const receipt = await v.client.executeAndDecode<{
    reference: string;
    received_at: number;
  }>({
    contract_id: v.name,
    contract_version: manifest.version,
    function_name: "ingest",
    input: body,
  });
  if (
    receipt?.reference !== body.request_id ||
    !Number.isSafeInteger(receipt.received_at) ||
    receipt.received_at <= 0
  )
    throw Error("Unconfirmed receipt");
  return { reference: receipt.reference, received_at: receipt.received_at };
}
