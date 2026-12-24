import { summary } from "@/lib/protocol";
import { privacyScore } from "@/lib/shield";
import {
  verifyCaller,
  configured,
  preview,
  connectTenant,
  seal,
  inspectLedger,
  network,
} from "@/lib/t3-client";
import { measureScore } from "@/lib/meter";
import {
  recordMeasurement,
  meterStatus,
  reserve,
  finish,
  saveCharges,
} from "@/lib/db";
import { reply, readSmall } from "@/lib/http";
export const runtime = "nodejs";
export const maxDuration = 60;
export function GET(req: Request) {
  const client = new URL(req.url).searchParams.get("client");
  if (client === "browser" || client === "node") {
    const file =
      client === "browser" ? "/shieldproof-browser.mjs" : "/shieldproof.mjs";
    return new Response(null, { status: 307, headers: { Location: file } });
  }
  return reply({
    version: 1,
    client: "/shieldproof.mjs",
    mode: configured() ? network() : "preview",
    accepts: ["version", "id", "skill", "counts"],
    rawText: false,
  });
}
export async function POST(req: Request) {
  const parsed = summary.safeParse(await readSmall(req).catch(() => null));
  if (!parsed.success)
    return reply(
      {
        error:
          "Send only a v1 summary from the local plugin. No document fields.",
      },
      400,
    );
  const body = parsed.data;
  const score = privacyScore(body.counts);
  const auth = req.headers.get("authorization");
  if (!auth && req.headers.get("x-shield-mode") === "preview")
    return reply({ ...preview(body.skill), score });
  if (!configured())
    return reply({ error: "T3 disabled. Use explicit preview mode." }, 503);
  const actor = await verifyCaller(auth).catch(() => null);
  if (!actor) return reply({ error: "T3 bearer verification failed." }, 401);
  const status = await reserve(body, actor).catch(() => null);
  if (status === "limited")
    return reply({ error: "Daily audit limit reached." }, 429);
  if (status === "conflict")
    return reply({ error: "Receipt pending or ID already used." }, 409);
  if (status === "done")
    return reply({ verified: true, recorded: true, replay: true, score });
  if (status !== "reserved")
    return reply({ error: "Storage unavailable." }, 503);
  try {
    const conn = await connectTenant();
    const ready = (await meterStatus().catch(() => "unavailable")) === "ready";
    const measured = ready
      ? await measureScore(conn, body.skill, body.counts)
      : undefined;
    const balanceMeasured = measured
      ? await recordMeasurement(body.id, body.skill, measured.delta).catch(
          () => false,
        )
      : false;
    await seal(conn, body);
    await finish(body.id, "done");
    const inserted = await inspectLedger(conn)
      .then(({ rows }) => (rows.length ? saveCharges(rows) : null))
      .catch(() => null);
    return reply({
      verified: true,
      recorded: true,
      score: measured?.score ?? score,
      balanceMeasured,
      measuredCredits:
        balanceMeasured && measured?.delta.state === "measured"
          ? measured.delta.amount / 1_000_000
          : null,
      contractVerified: ready,
      synced: inserted !== null,
      newCharges: inserted,
      network: network(),
    });
  } catch {
    await finish(body.id, "unknown").catch(() => {});
    return reply(
      {
        error: "Receipt unconfirmed. Check the tenant ledger before retrying.",
      },
      502,
    );
  }
}
