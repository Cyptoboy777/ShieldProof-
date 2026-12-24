import type { NextRequest } from "next/server";
export const runtime = "nodejs";
export const maxDuration = 45;
// Blind transport for the browser SDK. No ShieldProof tenant key or app session.
// Only the T3 session identifier and load-balancer affinity may cross the relay.
const node = "https://cn-api.sg.testnet.t3n.terminal3.io";
const prefix = "/api/vault/tee";
// T3's load balancer can quote its routing token. Keep the exact wire
// representation so the handshake and authenticated RPCs reach the same node.
const affinity = /^(?:"[a-zA-Z0-9_.~=-]{1,512}"|[a-zA-Z0-9_.~=-]{1,512})$/;
const fail = (status: number) =>
  new Response(null, { status, headers: { "Cache-Control": "no-store" } });
async function relay(req: NextRequest) {
  const { pathname, search } = req.nextUrl;
  const path = pathname.slice(prefix.length);
  const rpc = req.method === "POST";
  const contentType = req.headers.get("content-type") || "";
  if (
    req.headers.get("sec-fetch-site") &&
    req.headers.get("sec-fetch-site") !== "same-origin"
  )
    return fail(403);
  if (rpc) {
    if (path !== "/api/rpc" || search) return fail(404);
    const origin = req.headers.get("origin");
    // Under no-referrer, browsers may omit Origin or send "null".
    // Only accept that case with explicit same-origin Fetch Metadata.
    if (origin === null || origin === "null") {
      if (req.headers.get("sec-fetch-site") !== "same-origin") return fail(403);
    } else if (
      !URL.canParse(origin) ||
      new URL(origin).host !== req.headers.get("host") ||
      new URL(origin).protocol !== req.nextUrl.protocol
    )
      return fail(403);
    // Contract registration uses the SDK's multipart transport for WASM.
    if (
      contentType.split(";")[0] !== "application/json" &&
      !/^multipart\/form-data;\s*boundary=[a-zA-Z0-9_-]{1,70}$/.test(
        contentType,
      )
    )
      return fail(415);
    const size = Number(req.headers.get("content-length"));
    if (!size || size > 2 * 1024 * 1024) return fail(413);
  } else if (
    !(path === "/status" && (search === "" || search === "?attestation=1")) &&
    // TenantClient resolves this version before it can check the account,
    // inventory the vault, or register its maps.
    !(
      path === "/api/contracts/current" &&
      search === "?name=tee%3Atenant%2Fcontracts"
    ) &&
    !(path === "/api/trust-manifest" && !search)
  )
    return fail(404);
  const headers = new Headers({ accept: "application/json" });
  const sticky = req.cookies.get("sp_t3_node")?.value;
  if (sticky && affinity.test(sticky)) headers.set("cookie", "GCLB=" + sticky);
  if (rpc) {
    headers.set("content-type", contentType);
    const session = req.headers.get("session-id");
    if (session) headers.set("session-id", session);
  }
  try {
    const response = await fetch(node + path + search, {
      method: req.method,
      headers,
      body: rpc ? await req.arrayBuffer() : undefined,
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(38000),
    });
    const out = new Headers({
      "Cache-Control": "private, no-store",
      "Content-Type": "application/json",
      "Cross-Origin-Resource-Policy": "same-origin",
    });
    const session = response.headers.get("session-id");
    if (session && rpc) out.set("session-id", session);
    for (const cookie of response.headers.getSetCookie()) {
      const value = cookie.match(/^GCLB=([^;]+)/i)?.[1];
      // NextRequest.cookies decodes this once on the return trip. Never
      // propagate unrelated cookies or the upstream cookie attributes.
      if (value && affinity.test(value))
        out.append(
          "Set-Cookie",
          `sp_t3_node=${encodeURIComponent(value)}; Path=${prefix}; Max-Age=900; Secure; HttpOnly; SameSite=Strict`,
        );
    }
    return new Response(response.body, {
      status: response.status,
      headers: out,
    });
  } catch {
    return fail(502);
  }
}
export { relay as GET, relay as POST };
