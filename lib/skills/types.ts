import type { Counts } from "../shield";
export const ids = [
  "resume-shield",
  "contract-guard",
  "dev-secret-blocker",
] as const;
export type SkillId = (typeof ids)[number];
export type Skill = {
  id: SkillId;
  name: string;
  short: string;
  description: string;
  sample: string;
  check: (redacted: string, counts: Counts) => string[];
};
