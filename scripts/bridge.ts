// Optional loopback-only HTTP wrapper for non-JavaScript tools. Never deploy this to Vercel.
import { createServer } from "node:http";
import { timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { redact } from "../lib/plugin";
import { ids } from "../lib/skills/types";
import { limit } from "../lib/shield";
const key = process.env.SHIELD_BRIDGE_KEY;
if (!key || key.length < 32)
  throw Error(
    "Provide a random SHIELD_BRIDGE_KEY with at least 32 characters.",
  );
const auth = Buffer.from("Bearer " + key);
const body = z.strictObject({
  skill: z.enum(ids),
  text: z.string().min(1).max(limit),
});
const server = createServer(async (req, res) => {
  function send(status: number, value: unknown) {
    res.writeHead(status, {
      "Content-Type": "application/json",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    });
    res.end(JSON.stringify(value));
  }
  const supplied = Buffer.from(req.headers.authorization || "");
  if (
    req.headers.host !== "127.0.0.1:3282" ||
    req.headers.origin ||
    supplied.length !== auth.length ||
    !timingSafeEqual(auth, supplied)
  )
    return send(403, { error: "Forbidden" });
  if (
    req.method !== "POST" ||
    req.url !== "/api/plugin/redact" ||
    req.headers["content-type"]?.split(";")[0] !== "application/json"
  )
    return send(400, { error: "POST JSON required" });
  try {
    let raw = "";
    req.setEncoding("utf8");
    for await (const part of req) {
      raw += part;
      if (raw.length > limit * 2) return send(413, { error: "Too large" });
    }
    const input = body.safeParse(JSON.parse(raw));
    if (!input.success) return send(400, { error: "Expected text and skill" });
    const result = await redact(
      input.data.text,
      input.data.skill,
      process.env.SHIELD_ORIGIN,
      process.env.SHIELD_T3_BEARER,
    );
    send(200, result);
  } catch {
    send(400, { error: "Unable to process document or obtain receipt." });
  }
});
server.requestTimeout = 15000;
server.listen(3282, "127.0.0.1", () =>
  console.log(
    "ShieldProof local plugin on http://127.0.0.1:3282/api/plugin/redact",
  ),
);
