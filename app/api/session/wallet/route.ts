import { z } from "zod";
import { sessionsEnabled, network, pseudonym } from "@/lib/t3-client";
import { readSmall, reply } from "@/lib/http";
import {
  begin,
  deliver,
  issue,
  proof,
  removeLogin,
  revoke,
  signInMessage,
  waitForSignature,
} from "@/lib/wallet-session";
export const runtime = "nodejs";
export const maxDuration = 60;
const start = z.strictObject({
  address: z.string().regex(/^0x[a-fA-F0-9]{40}$/),
  chain: z.int().positive(),
});
const answer = z.strictObject({
  id: z.string().regex(/^[\w-]{43}$/),
  signature: z.string().regex(/^0x[a-fA-F0-9]{130}$/),
});
function allowed(req: Request) {
  const origin = req.headers.get("origin");
  return (
    sessionsEnabled() &&
    !!origin &&
    URL.canParse(origin) &&
    new URL(origin).origin === origin &&
    new URL(origin).host === req.headers.get("host") &&
    (origin.startsWith("https://") ||
      /^http:\/\/(?:localhost|127\.0\.0\.1)(?::\d+)?$/.test(origin))
  );
}
export async function PUT(req: Request) {
  if (!allowed(req)) return reply({}, 403);
  const a = answer.safeParse(await readSmall(req).catch(() => null));
  if (!a.success) return reply({}, 400);
  const ok = await deliver(a.data.id, a.data.signature).catch(() => false);
  return reply({ ok }, ok ? 200 : 409);
}
export async function DELETE(req: Request) {
  if (!allowed(req)) return reply({}, 403);
  const token = req.headers
    .get("authorization")
    ?.match(/^Bearer (sp1\.[\w-]{43})$/)?.[1];
  if (!token) return reply({}, 400);
  try {
    await revoke(token);
    return reply({ ok: true });
  } catch {
    return reply({}, 503);
  }
}
export async function POST(req: Request) {
  if (!allowed(req)) return reply({}, 403);
  const a = start.safeParse(await readSmall(req).catch(() => null));
  if (!a.success) return reply({}, 400);
  const { address, chain } = a.data;
  const deadline = Date.now() + 51000;
  const id = await begin().catch(() => null);
  if (!id)
    return reply({ error: "Session store busy or schema missing." }, 503);
  const stream = new ReadableStream({
    async start(controller) {
      const send = (data: object) =>
        controller.enqueue(
          new TextEncoder().encode(JSON.stringify(data) + "\n"),
        );
      try {
        const sdk = await import("@terminal3/t3n-sdk");
        const env = network();
        sdk.setEnvironment(env);
        const client = new sdk.T3nClient({
          wasmComponent: await sdk.loadWasmComponent(),
          trustAnchor: await sdk.resolveTrustAnchor(env),
          handlers: {
            EthSign: async (event) => {
              if (typeof event.challenge !== "string") throw Error();
              const message = signInMessage(
                address,
                req.headers.get("origin")!,
                chain,
                event.challenge,
              );
              send({ id, message });
              const signature = await waitForSignature(
                id,
                req.signal,
                deadline,
              );
              return proof(address, message, signature);
            },
          },
        });
        await client.handshake();
        const did = await client.authenticate(
          sdk.createEthAuthInput(address.toLowerCase()),
        );
        if (req.signal.aborted || Date.now() >= deadline) throw Error();
        const token = await issue(pseudonym(did.value), env);
        send({ verified: true, token });
      } catch {
        try {
          send({ error: "T3 sign-in unsuccessful" });
        } catch {}
      } finally {
        await removeLogin(id).catch(() => {});
        try {
          controller.close();
        } catch {}
      }
    },
  });
  return new Response(stream, {
    headers: {
      "Content-Type": "application/x-ndjson",
      "Cache-Control": "no-store, no-transform",
      "X-Accel-Buffering": "no",
    },
  });
}
