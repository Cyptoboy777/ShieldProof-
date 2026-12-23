import type { Skill } from "./types";
const checks: [RegExp, string][] = [
  [
    /indemnif|hold harmless/i,
    "Indemnity · Check which claims are covered and ask about a liability cap.",
  ],
  [
    /unlimited liability|without (?:a )?limit|uncapped/i,
    "Uncapped exposure · Ask counsel about a maximum liability amount.",
  ],
  [
    /auto(?:matic(?:ally)?)?[- ]?renew|renews? automatically/i,
    "Auto-renewal · Record the opt-out deadline and confirm how notice must be given.",
  ],
  [
    /sole discretion|unilaterally|without (?:prior )?notice/i,
    "Unilateral changes · Request prior written notice and a right to exit.",
  ],
  [
    /non[- ]?compete|restrictive covenant/i,
    "Restrictions · Review geography, duration and permitted future work.",
  ],
  [
    /intellectual property|assigns? all|work for hire/i,
    "Ownership · Separate pre-existing work from new deliverables.",
  ],
  [
    /arbitration|exclusive jurisdiction/i,
    "Disputes · Check forum, fees and access to remedies.",
  ],
];
export const contract: Skill = {
  id: "contract-guard",
  name: "Contract Guard",
  short: "Contract",
  description: "Clause review",
  sample: `Client: Example Works LLC
Tax ID: 12-3456789
Payment: $7,500 within 30 days.

This agreement renews automatically every year.
The supplier must indemnify the client without limit.
Terms may change without prior notice.`,
  check(t) {
    const flags = checks.filter(([r]) => r.test(t)).map(([, tip]) => tip);
    if (!/terminat|cancel/i.test(t))
      flags.push(
        "Exit terms · Check whether either party can terminate and what fees survive.",
      );
    return [
      ...flags,
      "Screening only. Have a qualified reviewer check the full agreement.",
    ];
  },
};
