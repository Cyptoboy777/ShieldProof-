import { shield, limit } from "./shield";
import { skills, isExample } from "./skills/index";
export { shield, skills };
export async function redact(
  text: string,
  skillId = "resume-shield",
  origin?: string,
  bearer?: string,
) {
  const skill = skills.find((s) => s.id === skillId);
  if (!skill) throw Error("Unknown skill");
  const s = shield(text);
  s.dispose();
  const summary = {
    version: 1,
    id: crypto.randomUUID(),
    skill: skill.id,
    counts: s.counts,
  };
  let receipt;
  if (origin) {
    const url = new URL("/api/plugin/redact", origin);
    if (
      url.protocol !== "https:" &&
      !["localhost", "127.0.0.1", "[::1]"].includes(url.hostname)
    )
      throw Error("HTTPS required");
    if (bearer && /^(?:0x)?[a-f0-9]{64}$/i.test(bearer))
      throw Error("OAuth bearer required");
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
    };
    if (bearer && !isExample(text) && text.trim())
      headers.Authorization = "Bearer " + bearer;
    else headers["X-Shield-Mode"] = "preview";
    const r = await fetch(url, {
      method: "POST",
      headers,
      body: JSON.stringify(summary),
      redirect: "error",
      signal: AbortSignal.timeout(60000),
    });
    if (!r.ok) throw Error("Verification failed");
    receipt = await r.json();
  }
  return {
    redacted: s.redacted,
    score: s.score,
    feedback: skill.check(s.redacted, s.counts),
    summary,
    receipt,
  };
}
