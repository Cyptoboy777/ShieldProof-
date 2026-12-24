import { limit, shield, type Scan } from "./shield";
import type { Skill } from "./skills";
import { empty, localEvent, type Stats, type Summary } from "./protocol";
export async function extract(f: File) {
  if (f.size > 5 * 1024 * 1024) throw Error("Choose a file under 5 MB.");
  let text = "";
  if (/\.(txt|md)$/i.test(f.name)) text = await f.text();
  else if (/\.pdf$/i.test(f.name)) {
    const pdf = await import("pdfjs-dist");
    pdf.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";
    const task = pdf.getDocument({
      data: new Uint8Array(await f.arrayBuffer()),
      useWasm: false,
      disableFontFace: true,
      standardFontDataUrl: location.origin + "/pdf-fonts/",
      cMapUrl: location.origin + "/pdf-cmaps/",
      cMapPacked: true,
      useWorkerFetch: true,
      stopAtErrors: true,
    });
    try {
      const doc = await task.promise;
      if (doc.numPages > 60)
        throw Error("Choose a PDF with 60 pages or fewer.");
      for (let i = 1; i <= doc.numPages; i++) {
        const page = await doc.getPage(i);
        const content = await page.getTextContent();
        for (const item of content.items)
          if ("str" in item) text += item.str + (item.hasEOL ? "\n" : "");
        text += "\n";
        page.cleanup();
        if (text.length > limit) break;
      }
    } finally {
      await task.destroy();
    }
  } else throw Error("Choose a TXT, Markdown or text PDF file.");
  if (!text.trim()) throw Error("No text found. Scanned PDFs need OCR first.");
  if (text.length > limit)
    throw Error("The document exceeds 100,000 characters.");
  return text;
}
type Model = {
  availability: () => Promise<string>;
  create: (opts: { signal: AbortSignal }) => Promise<{
    prompt: (prompt: string, opts: { signal: AbortSignal }) => Promise<string>;
    destroy: () => void;
  }>;
};
export async function audit(skill: Skill, scan: Scan) {
  const findings = skill.check(scan.redacted, scan.counts);
  const model = (window as Window & { LanguageModel?: Model }).LanguageModel;
  const signal = AbortSignal.timeout(15000);
  try {
    if (model && (await model.availability()) === "available") {
      const session = await model.create({ signal });
      try {
        // No free-form document input in the model prompt. Only trusted skill output.
        const suggestion = await session.prompt(
          "As a " +
            skill.description +
            " assistant, give one concrete next step and a short generic example in plain English (max 65 words). Never request personal information. Base it on these checks: " +
            findings.join(" "),
          { signal },
        );
        if (suggestion.trim())
          return { findings, extra: shield(suggestion.slice(0, 900)).redacted };
      } finally {
        session.destroy();
      }
    }
  } catch {
    /* Local checks remain available on unsupported devices. */
  }
  return { findings, extra: "" };
}
const key = "shieldproof.tab.v1";
export function tabStats(): Stats {
  try {
    return JSON.parse(sessionStorage.getItem(key) || "null") || empty();
  } catch {
    return empty();
  }
}
export function logLocal(s: Summary) {
  try {
    sessionStorage.setItem(key, JSON.stringify(localEvent(tabStats(), s)));
    return true;
  } catch {
    return false;
  }
}
export function clearLocal() {
  try {
    sessionStorage.removeItem(key);
  } catch {}
}
export async function copy(value: string) {
  try {
    await navigator.clipboard.writeText(value);
    return true;
  } catch {
    return false;
  }
}

// The caller supplies a fixed filename, never the original document name.
export function saveLocal(
  filename: string,
  content: string,
  type = "text/plain",
) {
  const url = URL.createObjectURL(
    new Blob([content], { type: type + ";charset=utf-8" }),
  );
  const a = document.createElement("a");
  a.download = filename;
  a.href = url;
  try {
    a.click();
  } finally {
    setTimeout(() => URL.revokeObjectURL(url), 10000);
  }
}
