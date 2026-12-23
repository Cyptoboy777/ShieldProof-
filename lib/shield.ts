import { wordlist } from "@scure/bip39/wordlists/english.js";

export const kinds = [
  "EMAIL",
  "PHONE",
  "ADDRESS",
  "NAME",
  "PAN",
  "AADHAAR",
  "SSN",
  "BANK",
  "CARD",
  "SALARY",
  "API_KEY",
  "JWT",
  "SEED",
  "SECRET",
  "LEGAL",
] as const;
export type Kind = (typeof kinds)[number];
export type Counts = Partial<Record<Kind, number>>;
export const limit = 100_000;
type Hit = { start: number; end: number; kind: Kind; rank: number };
const english = new Set(wordlist);
const highRisk = new Set<Kind>(["API_KEY", "SECRET", "JWT", "SEED"]);
export function privacyScore(counts: Counts) {
  // A pre-scan exposure heuristic, not a probability of safety.
  return Math.max(
    0,
    100 -
      kinds.reduce(
        (n, k) =>
          n +
          (counts[k] ?? 0) *
            (highRisk.has(k)
              ? 25
              : ["EMAIL", "NAME", "PHONE", "ADDRESS"].includes(k)
                ? 5
                : 10),
        0,
      ),
  );
}
export function shield(source: string) {
  if (source.length > limit)
    throw Error("Document limit is 100,000 characters.");
  // Preserve original offsets across invisible separators and full-width ASCII.
  const map: number[] = [];
  let text = "";
  for (let i = 0; i < source.length; i++) {
    const c = source[i];
    if (/[\u00ad\u200b-\u200f\u202a-\u202e\u2060-\u206f\ufeff]/.test(c))
      continue;
    map.push(i);
    text += /[！-～]/.test(c)
      ? String.fromCharCode(c.charCodeAt(0) - 65248)
      : c === "\u00a0"
        ? " "
        : c;
  }
  map.push(source.length);
  const hits: Hit[] = [];
  function rule(kind: Kind, regex: RegExp, rank = 1) {
    for (const m of text.matchAll(regex)) {
      const value = m[1] ?? m[0];
      const start = m.index! + m[0].lastIndexOf(value);
      if (value) hits.push({ start, end: start + value.length, kind, rank });
    }
  }
  rule(
    "SECRET",
    /-----BEGIN (?:[A-Z0-9 ]{0,32})PRIVATE KEY-----[\s\S]*?(?:-----END (?:[A-Z0-9 ]{0,32})PRIVATE KEY-----|$)/g,
    10,
  );
  rule("JWT", /\beyJ[\w-]{4,}\.[\w-]+\.[\w-]*/g, 9);
  rule(
    "API_KEY",
    /\b(?:sk-(?:proj-|ant-)?[\w-]{10,}|(?:sk|pk|rk)_(?:live|test)_[\w-]{8,}|gh[pours]_[\w-]{10,}|github_pat_[\w-]{12,}|xox[baprs]-[\w-]{8,}|(?:AKIA|ASIA)[A-Z0-9]{16}|AIza[\w-]{25,}|npm_[a-zA-Z0-9]{16,}|SG\.[\w-]{10,}\.[\w-]{10,})/g,
    8,
  );
  rule(
    "API_KEY",
    /\b(?:api[ _-]?key|access[ _-]?key)["']?[ \t]*[:=][ \t]*["']?([^\s"',;]+)/gi,
    7,
  );
  rule("SECRET", /\b(?:bearer|basic)[ \t]+([A-Za-z0-9=+._~/-]{5,})/gi, 6);
  rule(
    "SECRET",
    /\b[\w.-]{0,70}(?:secret|token|password|passwd|pwd|private[_-]?key|connection_string|database_url|redis_url|auth_key|access_key|api_key|credentials?)\b["']?[ \t]*[:=][ \t]*("[^"\r\n]*"|'[^'\r\n]*'|[^\s,;]+)/gi,
    6,
  );
  rule(
    "SECRET",
    /^[ \t]*(?:export[ \t]+)?[A-Z][A-Z0-9_]{1,80}[ \t]*=[ \t]*("[^"\r\n]*"|'[^'\r\n]*'|[^\r\n#]+)/gm,
    5,
  );
  rule(
    "SECRET",
    /\b(?:postgres(?:ql)?|mysql|redis|mongodb(?:\+srv)?|https?):\/\/[^\s/]*:[^\s/]+@[^\s]+/gi,
    7,
  );
  rule("SECRET", /\b(?:0x)?[a-f0-9]{64}\b/gi, 7);
  rule(
    "SEED",
    /\b(?:seed(?:[ _-]?(?:words|phrase))?|mnemonic|recovery[ _-]?phrase|secret[ _-]?phrase)["']?\s*[:=]\s*([^\r\n]+)/gi,
    10,
  );
  let run = 0,
    begin = 0,
    prev = 0;
  function flush() {
    if (run >= 12)
      hits.push({ start: begin, end: prev, kind: "SEED", rank: 10 });
    run = 0;
  }
  for (const m of text.matchAll(/[a-z]+/gi)) {
    if (!/^[\s,;-]*$/.test(text.slice(prev, m.index))) flush();
    if (english.has(m[0].toLowerCase())) {
      if (!run) begin = m.index!;
      run++;
    } else flush();
    prev = m.index! + m[0].length;
  }
  flush();
  rule(
    "EMAIL",
    /[\p{L}\d.!#$%&'*+/?^_`{|}~-]{1,128}@[\p{L}\d-]{1,63}(?:\.[\p{L}\d-]{1,63})+/gu,
    4,
  );
  rule("PAN", /\b[A-Z]{5}\d{4}[A-Z]\b/gi, 4);
  rule("SSN", /(?<!\d)\d{3}[- ]\d{2}[- ]\d{4}(?!\d)/g, 4);
  rule("SSN", /\bSSN[ \t:#=-]*(\d{9})\b/gi, 5);
  rule("AADHAAR", /(?<!\d)\d{4}[ -]?\d{4}[ -]?\d{4}(?!\d)/g, 3);
  rule(
    "BANK",
    /\b(?:iban|(?:bank[ -]?)?(?:account|acct|a\/c|routing)(?:[ \t]*(?:number|no\.?|#))?|ifsc|swift|sort code|cvv|cvc)[ \t:#=-]*([A-Z]{0,5}\d(?:[ -]?[A-Z0-9]){2,33})\b/gi,
    5,
  );
  rule("BANK", /\b(?:[A-Z]{4}0[A-Z0-9]{6}|[A-Z]{2}\d{2}[A-Z0-9]{11,30})\b/g, 4);
  rule("BANK", /(?<!\d)\d{20,}(?!\d)/g, 3);
  rule("CARD", /(?<!\d)(?:\d[ -]?){12,18}\d(?!\d)/g, 4);
  rule(
    "PHONE",
    /(?<!\d)(?:\+\d{1,3}[ .-]?)?(?:\(\d{2,5}\)[ .-]?)?\d(?:[ .-]?\d){6,14}(?!\d)(?:[ \t]*(?:ext\.?|x)[ \t]*\d{1,6})?/gi,
    1,
  );
  rule("PHONE", /\+\d{1,3}[\s.-]?\(?\d{2,5}\)?[ .-]?\d(?:[ .-]?\d){4,9}/g, 4);
  rule(
    "SALARY",
    /(?:[$€£₹¥]|\b(?:inr|usd|eur|gbp|rs\.?|salary|ctc|compensation|pay|wages|stipend|remuneration|income)\b)[ \t:=.-]*(?:of[ \t]+|is[ \t]+)?(?:[$₹€£]|inr|usd|rs\.?)?[ \t]*\d[\d,.]{0,32}(?:[ \t]*(?:k|m|lpa|lakhs?|crores?|million|per annum)\b)?/gi,
    5,
  );
  rule(
    "SALARY",
    /\b\d[\d,.]{0,32}[ \t]*(?:lpa|lakhs?|crores?|usd|inr|k[ \t]*\/[ \t]*(?:year|month|yr))\b/gi,
    5,
  );
  rule(
    "ADDRESS",
    /\b(?:address|residence|location)[ \t]*[:=-][ \t]*([^\n\r|;]+)/gi,
    4,
  );
  rule(
    "ADDRESS",
    /\b\d{1,6}[A-Z]?[ \t]+(?:[\p{L}\d.'-]{1,28}[ \t]+){1,6}(?:road|rd|street|st|lane|ln|drive|dr|avenue|ave|blvd|boulevard|way|court|ct|nagar)\b[^\r\n;|]{0,100}/giu,
    4,
  );
  rule(
    "NAME",
    /^(?:#\s*)?([A-Z][a-z'’-]+(?:[ \t]+[A-Z][a-z'’-]+){1,3})[ \t]*(?=\r?\n(?:[^\n]{0,100}@|[ \t]*(?:phone|email|mobile|tel)\b))/g,
    3,
  );
  rule(
    "NAME",
    /\b(?:full name|name|candidate|signed by|signatory)[ \t]*[:=][ \t]*([\p{L}\p{M} .'’-]{2,90})/giu,
    3,
  );
  rule(
    "LEGAL",
    /\b(?:party [ab]|client|employer|contractor|vendor|company|counterparty|legal entity|cin|gstin|passport|licen[cs]e|tax id|ein)[ \t]*[:#=-][ \t]*([^\n\r;|,]{2,100})/gi,
    2,
  );
  rule(
    "LEGAL",
    /\b[A-Z][\w&.-]*(?:[ \t]+[A-Z][\w&.-]*){0,5}[ \t]+(?:LLC|Ltd|Inc|LLP|Limited|Corp|GmbH)\b\.?/g,
    3,
  );
  // Merge intersections. A shorter high-priority match must never expose a suffix.
  const merged: Hit[] = [];
  for (const h of hits.sort((a, b) => a.start - b.start || b.rank - a.rank)) {
    const last = merged.at(-1);
    if (!last || last.end <= h.start) {
      merged.push({ ...h });
      continue;
    }
    last.end = Math.max(last.end, h.end);
    if (h.rank > last.rank) {
      last.kind = h.kind;
      last.rank = h.rank;
    }
  }
  const counts: Counts = {};
  const vault = new Map<string, string>();
  let prefix = "SP";
  for (const m of source.matchAll(/\[(SPX*):/g))
    if (m[1].length >= prefix.length) prefix = m[1] + "X";
  let cursor = 0,
    redacted = "";
  const parts: { text: string; kind?: Kind }[] = [];
  for (const { kind, start, end } of merged) {
    const token = `[${prefix}:${kind}:${vault.size + 1}]`;
    vault.set(token, source.slice(map[start], map[end]));
    counts[kind] = (counts[kind] ?? 0) + 1;
    const plain = source.slice(cursor, map[start]);
    parts.push({ text: plain }, { text: token, kind });
    redacted += plain + token;
    cursor = map[end];
  }
  parts.push({ text: source.slice(cursor) });
  redacted += source.slice(cursor);
  return {
    redacted,
    parts,
    counts,
    total: vault.size,
    score: privacyScore(counts),
    rehydrate: (output: string) =>
      output.replace(/\[SPX*:[A-Z_]+:\d+\]/g, (key) => vault.get(key) ?? key),
    dispose: () => vault.clear(),
  };
}
export type Scan = ReturnType<typeof shield>;
