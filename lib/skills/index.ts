import { resume } from "./resume-shield";
import { contract } from "./contract-guard";
import { dev } from "./dev-secret-blocker";
export const skills = [resume, contract, dev];
export type { Skill, SkillId } from "./types";

// Copying a built-in example through a PDF, terminal or different OS can change
// whitespace and punctuation width. Keep those examples out of usage totals.
const normalizeSample = (value: string) =>
  value
    .normalize("NFKC")
    .replace(/[\s\u200b-\u200f\u2060\ufeff]+/gu, "")
    .toLowerCase();
const examples = new Set(skills.map(({ sample }) => normalizeSample(sample)));
export function isExample(text: string) {
  return examples.has(normalizeSample(text));
}
