import { z } from "zod";
import { kinds, type Counts } from "./shield";
import { ids, type SkillId } from "./skills/types";
export const summary = z.strictObject({
  version: z.literal(1),
  skill: z.enum(ids),
  id: z.uuidv4(),
  counts: z
    .partialRecord(z.enum(kinds), z.int().min(1).max(2000))
    .refine(
      (obj) => Object.values(obj).reduce((s, n) => s + (n || 0), 0) <= 2000,
    ),
});
export type Summary = z.infer<typeof summary>;
export type EventRow = { skill: SkillId; at: string; total: number };
export type Stats = {
  meter?: string;
  ledgerCredits?: number | null;
  measuredCredits?: number;
  measurementUnavailable?: boolean;
  validation?: string;
  ledgerSync?: {
    diagnostic?: import("./t3-client").HistoryScan;
    receiptCheck?: "verified" | "missing" | "unavailable";
    reason?: ReturnType<typeof import("./t3-client").explainEmpty>;
    at: string;
    state: "updated" | "current" | "empty" | "failed";
  };
  unique: number;
  credits: number;
  docs: number;
  counts: Counts;
  recent: EventRow[];
  bySkill: Partial<Record<SkillId, number>>;
  charges: Partial<Record<SkillId | "registration" | "validation", number>>;
  network: string;
};
export function empty(network = "local"): Stats {
  return {
    unique: 0,
    credits: 0,
    docs: 0,
    counts: {},
    recent: [],
    bySkill: {},
    charges: {},
    network,
  };
}
export function localEvent(previous: Stats, event: Summary): Stats {
  const s = structuredClone(previous);
  let total = 0;
  for (const k of kinds) {
    const n = event.counts[k] ?? 0;
    if (n) s.counts[k] = (s.counts[k] ?? 0) + n;
    total += n;
  }
  s.docs++;
  s.bySkill[event.skill] = (s.bySkill[event.skill] ?? 0) + 1;
  s.recent = [
    { skill: event.skill, total, at: new Date().toISOString() },
    ...s.recent,
  ].slice(0, 12);
  return s;
}
