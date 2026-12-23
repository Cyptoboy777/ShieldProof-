import type { Skill } from "./types";
export const resume: Skill = {
  id: "resume-shield",
  name: "Resume Shield",
  short: "Resume",
  description: "ATS & clarity",
  sample: `Name: Maya Chen
Product Designer  |  maya@example.com
Phone: +1 (415) 555-0136
Current salary: $92,000

Experience
• Responsible for onboarding and support.
• Redesigned onboarding, cutting drop-off by 24%.

Skills
Figma, prototyping, accessibility`,
  check(t, c) {
    const out = [];
    if (c.SALARY)
      out.push(
        "Keep salary history out of the resume. Discuss expectations separately.",
      );
    if (!/^\s*(?:work |professional )?experience\b/im.test(t))
      out.push(
        "Use an “Experience” heading so ATS parsers can locate your work history.",
      );
    if (!/^\s*(?:technical )?skills\b/im.test(t))
      out.push("Add a Skills section with tools named in your target role.");
    if (!/^\s*education\b/im.test(t))
      out.push(
        "Add an Education or Training section with relevant credentials.",
      );
    if (
      !/\b\d+(?:\.\d+)?(?:%|x\b| (?:users|customers|hours|projects))/i.test(t)
    )
      out.push(
        "Quantify at least one result with a percentage, time saved or scale.",
      );
    if (/responsible for|assisted with|helped with|worked on/i.test(t))
      out.push(
        "Replace passive duties with an action, what changed and a measurable outcome.",
      );
    if (t.split("\n").some((line) => line.split(/\s+/).length > 35))
      out.push("Split long bullets so each describes one outcome.");
    return out.length
      ? out
      : [
          "Core sections and impact signals found. Tailor the first two bullets to the job description.",
        ];
  },
};
