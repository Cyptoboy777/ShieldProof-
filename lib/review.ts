import type { Scan } from "./shield";
import type { Stats } from "./protocol";
import { ids } from "./skills/types";

export type ReviewPart = Scan["parts"][number] & { manual?: boolean };

// Apply literal, user-selected terms to plain text only. Never rewrite a
// scanner token or include the terms in counts, audit requests or public links.
export function review(scan: Scan, terms: readonly string[]) {
  let parts: ReviewPart[] = scan.parts;
  for (const term of terms) {
    if (!term.trim()) continue;
    const next: ReviewPart[] = [];
    for (const part of parts) {
      if (part.kind || part.manual || !part.text.includes(term)) {
        next.push(part);
        continue;
      }
      const values = part.text.split(term);
      for (const [index, value] of values.entries()) {
        if (index) next.push({ text: "[HIDDEN]", manual: true });
        if (value) next.push({ text: value });
      }
    }
    parts = next;
  }
  return {
    parts,
    extra: parts.filter((p) => p.manual).length,
    redacted: terms.length ? parts.map((p) => p.text).join("") : scan.redacted,
  };
}

export function auditCredits(data: Stats) {
  return (
    ids.reduce(
      (total, id) => total + Math.round((data.charges[id] ?? 0) * 1e6),
      0,
    ) / 1e6
  );
}

// Export a strict allowlist of public totals. Recent events and any future
// API fields stay out of the file.
export function snapshot(data: Stats, origin: string, receivedAt: string) {
  if (!data.network || data.network === "local")
    throw Error("Public analytics unavailable");
  return {
    product: "ShieldProof",
    network: data.network,
    source: origin + "/api/analytics",
    dashboard: origin + "/analytics",
    receivedAt,
    uniqueDids: data.unique,
    auditReceipts: data.docs,
    itemsMasked: Object.values(data.counts).reduce((sum, n) => sum + n, 0),
    credits: {
      tracked: data.credits,
      audits: auditCredits(data),
      validation: data.charges.validation ?? 0,
      registration: data.charges.registration ?? 0,
      measured: data.measuredCredits ?? 0,
      itemized: data.ledgerCredits ?? data.credits,
    },
    skills: ids.map((id) => ({
      id,
      receipts: data.bySkill[id] ?? 0,
      credits: data.charges[id] ?? 0,
    })),
    ledgerSync: data.ledgerSync
      ? { at: data.ledgerSync.at, state: data.ledgerSync.state }
      : null,
    accounting:
      "Tenant usage. Audit spending can include billed attempts. Validation and registration are separate. Measured and itemized amounts describe the same tracked total by source. DIDs are distinct verified identifiers, not a count of people.",
  };
}
