import test from "node:test";
import assert from "node:assert/strict";
import { empty } from "../lib/protocol";
import { shield } from "../lib/shield";
import { skills, isExample } from "../lib/skills";
import { redact } from "../lib/plugin";
import { auditCredits, review, snapshot } from "../lib/review";

test("Browser and plugin keep the three built-in samples in preview across format changes", async () => {
  const saved = globalThis.fetch;
  let attempts = 0;
  globalThis.fetch = async (_url, init) => {
    const h = new Headers(init?.headers);
    assert.equal(h.has("authorization"), false);
    assert.equal(h.get("x-shield-mode"), "preview");
    attempts++;
    return Response.json({ mode: "preview", recorded: false });
  };
  try {
    for (const skill of skills) {
      const text =
        "\ufeff " +
        skill.sample
          .replaceAll("\n", "\r\n")
          .replaceAll(" ", "\u00a0")
          .toUpperCase() +
        "\n";
      assert.equal(isExample(text), true);
      const result = await redact(
        text,
        skill.id,
        "https://preview.example",
        "fixture",
      );
      assert.equal(result.receipt.recorded, false);
    }
    assert.equal(attempts, 3);
    assert.equal(isExample("A document that mentions Maya Chen"), false);
  } finally {
    globalThis.fetch = saved;
  }
});
test("Manual masks apply literally to repeated text and never overwrite automatic tokens", () => {
  const scanned = shield("Orchid+ • Orchid+ • a@example.com • EMAIL");
  const r = review(scanned, ["Orchid+", "EMAIL", "HIDDEN"]);
  assert.equal(r.redacted, "[HIDDEN] • [HIDDEN] • [SP:EMAIL:1] • [HIDDEN]");
  assert.equal(r.extra, 3);
  assert.equal(scanned.total, 1);
  assert.deepEqual(scanned.counts, { EMAIL: 1 });
  assert.equal(review(scanned, []).redacted, scanned.redacted);
  assert.equal(
    review(scanned, ["Orchid+"]).redacted.endsWith(" • EMAIL"),
    true,
  );
});
test("Public usage separates setup and audits and excludes history and unknown fields", () => {
  const data = {
    ...empty("testnet"),
    unique: 2,
    docs: 3,
    counts: { EMAIL: 3, NAME: 2 },
    credits: 0.058,
    charges: {
      "resume-shield": 0.01,
      "contract-guard": 0.02,
      "dev-secret-blocker": 0.02,
      validation: 0.003,
      registration: 0.005,
    },
    ledgerCredits: 0.038,
    measuredCredits: 0.02,
    actor: "excluded-marker",
    recent: [
      { at: "excluded-marker", total: 1, skill: "resume-shield" as const },
    ],
  };
  const a = snapshot(
    data,
    "https://shieldproof.example",
    "2026-12-24T00:00:00Z",
  );
  assert.equal(a.credits.audits, 0.05);
  assert.equal(a.itemsMasked, 5);
  assert.equal(a.credits.tracked, 0.058);
  assert.equal(a.credits.validation, 0.003);
  assert.equal(a.credits.registration, 0.005);
  assert.doesNotMatch(JSON.stringify(a), /excluded-marker|recent|actor/);
  assert.equal(auditCredits({ ...data, charges: { validation: 0.014 } }), 0);
  assert.throws(
    () => snapshot(empty(), "https://example.com", ""),
    /unavailable/,
  );
});

test("exports distinguish unavailable itemization from a zero bill including old responses", () => {
  for (const ledgerCredits of [null, undefined, 0]) {
    const item = {
      ...empty("testnet"),
      ledgerCredits,
      docs: 12,
      credits: 0.121865,
      measuredCredits: 0.121865,
    };
    const out = snapshot(item, "https://example.test", "2026-12-24");
    assert.equal(out.credits.itemized, null);
    assert.equal(out.credits.measured, 0.121865);
  }
  assert.equal(
    snapshot(empty("testnet"), "https://example.test", "").credits.itemized,
    0,
  );
});
