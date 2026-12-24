import { chromium } from "@playwright/test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const origin = process.env.TEST_ORIGIN || "http://127.0.0.1:3281";
const options = process.env.CHROME_MODULE
  ? (await import(process.env.CHROME_MODULE)).default
  : null;
const browser = await chromium.launch(
  options
    ? { args: options.args, executablePath: await options.executablePath() }
    : {},
);
const page = await browser.newPage({ viewport: { width: 1366, height: 940 } });
const trace = [],
  errors = [];
page.setDefaultTimeout(Number(process.env.UI_TIMEOUT_MS || 15000));
page.on("request", (r) => trace.push(r.url() + " " + (r.postData() || "")));
page.on("pageerror", (e) => errors.push(e.message));
page.on("console", (m) => {
  if (["error", "warning"].includes(m.type()))
    console.log(m.type(), m.text().slice(0, 150));
});
const click = (name) => page.getByRole("button", { name }).first().click();
const shot = async (name) => {
  if (process.env.SHOTS)
    await page.screenshot({
      path: process.env.SHOTS + "/" + name + ".png",
      fullPage: true,
    });
};
try {
  await page.goto(origin, { waitUntil: "networkidle" });
  await shot("desktop");
  await page.locator(".stage[data-renderer]").waitFor();
  const renderer = await page.locator(".stage").getAttribute("data-renderer");
  assert.ok(["webgl", "fallback"].includes(renderer));
  assert.ok(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  );

  await page.locator(".shield-scene[data-scroll-progress]").waitFor();
  await page.evaluate(() => window.scrollTo({ top: 240, behavior: "instant" }));
  await page.waitForFunction(
    () =>
      Number(
        document.querySelector("canvas.shield-scene")?.dataset.scrollProgress,
      ) > 0.15,
  );
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
  await page.waitForFunction(
    () =>
      Number(
        document.querySelector("canvas.shield-scene")?.dataset.scrollProgress,
      ) < 0.02,
  );
  await click("Pause 3D motion");
  await page.evaluate(() => window.scrollTo({ top: 180, behavior: "instant" }));
  await page.waitForFunction(
    () =>
      Number(
        document.querySelector("canvas.shield-scene")?.dataset.scrollProgress,
      ) === 0,
  );
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
  await click("Resume 3D motion");
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.evaluate(() => window.scrollTo({ top: 200, behavior: "instant" }));
  await page.waitForTimeout(200);
  assert.equal(
    Number(
      await page.locator(".shield-scene").getAttribute("data-scroll-progress"),
    ),
    0,
  );
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await click("Before");
  assert.match(
    await page.locator(".demo-rows").innerText(),
    /maya@example.com/,
  );
  await click("After masking");
  assert.doesNotMatch(
    await page.locator(".demo-rows").innerText(),
    /maya@example.com/,
  );
  assert.match(await page.locator(".demo-rows").innerText(), /EMAIL/);
  await click("Audit sample");
  await page.getByText(/Sample only/).waitFor();
  assert.ok(!trace.some((line) => line.includes("/api/plugin/redact ")));
  await page.getByRole("link", { name: "Open scanner" }).click();
  assert.equal(new URL(page.url()).hash, "#workspace");
  assert.match(
    await page.locator(".scan-widgets").innerText(),
    /Sensitive matches/,
  );
  for (const [id, name] of [
    ["contract-guard", "Contract Guard"],
    ["dev-secret-blocker", "Dev Secret Blocker"],
    ["resume-shield", "Resume Shield"],
  ]) {
    await page.goto(origin + "/?skill=" + id + "&text=ignored-marker", {
      waitUntil: "networkidle",
    });
    assert.equal(
      await page.getByRole("button", { name }).getAttribute("aria-pressed"),
      "true",
    );
    assert.ok(
      !(await page.locator("textarea").inputValue()).includes("ignored-marker"),
    );
    await click("Run audit");
    await page.getByText(/Sample only/).waitFor();
    const draft = new URL(
      await page.locator('a[target="_blank"]').getAttribute("href"),
    ).searchParams.get("text");
    assert.ok(draft.endsWith(origin + "/?skill=" + id));
    await page.getByRole("button", { name: /Try your own/ }).click();
    assert.equal(await page.locator("textarea").inputValue(), "");
    await click("Try sample");
  }
  await click("Contract Guard");
  assert.equal(page.url(), origin + "/?skill=contract-guard");
  await click("Run audit");
  await page.getByText(/Auto-renewal/).waitFor();
  await click("Dev Secret Blocker");
  assert.match(await page.locator(".document").innerText(), /JWT:/);
  assert.match(await page.locator(".demo-rows").innerText(), /SP:JWT:/);
  await click("Plugin / API");
  await page.locator("pre").waitFor();
  await click("Plugin / API");
  await click("Resume Shield");
  assert.match(await page.locator(".demo-rows").innerText(), /SP:PHONE:/);
  await click("New document");
  const email = "private-marker-167@example.test";
  await page.locator("textarea").fill("Email: " + email + "\\nSalary: $80,000");
  assert.match(await page.locator(".scan-widgets").innerText(), /EMAIL/);
  assert.doesNotMatch(
    await page.locator(".demo-rows").innerText(),
    /private-marker/,
  );
  const category = page.getByRole("button", { name: "EMAIL 1" });
  await category.click();
  assert.equal(await category.getAttribute("aria-pressed"), "true");
  assert.equal(
    await page.locator('mark[data-kind="EMAIL"]').getAttribute("data-selected"),
    "true",
  );
  await category.click();
  assert.equal(await category.getAttribute("aria-pressed"), "false");
  assert.doesNotMatch(
    await page.locator(".scan-widgets").innerText(),
    /private-marker/,
  );
  assert.doesNotMatch(
    await page.locator(".document").innerText(),
    /private-marker/,
  );
  await click("Reveal original");
  const original = page.getByLabel("Original document");
  await original.fill(
    "Orchid+ for Orchid+\nEmail: " + email + "\nSalary: $80,000",
  );
  await original.press("Control+Home");
  for (let k = 0; k < 7; k++) await original.press("Shift+ArrowRight");
  await click("Mask selection");
  assert.match(
    await page.locator(".document").innerText(),
    /\[HIDDEN\] for \[HIDDEN\]/,
  );
  const downloaded = page.waitForEvent("download");
  await click("Download masked text");
  const file = await downloaded;
  assert.equal(file.suggestedFilename(), "shieldproof-masked.txt");
  assert.equal(
    await readFile(await file.path(), "utf8"),
    await page.locator(".document").textContent(),
  );
  await click("Undo last manual mask");
  assert.match(await page.locator(".document").innerText(), /Orchid/);
  await click("Run audit");
  await page.getByText(/Recorded in this tab/).waitFor();
  assert.ok(
    !(
      await page.evaluate(
        () => JSON.stringify(sessionStorage) + JSON.stringify(localStorage),
      )
    ).includes("private-marker"),
  );
  assert.ok(
    decodeURIComponent(
      await page.locator('a[target="_blank"]').getAttribute("href"),
    ).includes("@terminal3io"),
  );
  assert.doesNotMatch(
    decodeURIComponent(
      await page.locator('a[target="_blank"]').getAttribute("href"),
    ),
    /private-marker/,
  );
  assert.ok(!trace.join("").includes("private-marker"));
  await page.getByRole("link", { name: "Analytics" }).click();
  await page.getByText(/Terminal 3 offline/).waitFor();
  await click("This tab");
  await page.getByText("Resume Shield").first().waitFor();
  assert.equal(await page.locator(".metrics strong").nth(2).innerText(), "1");
  const totals = await page.locator(".metrics").innerText();
  await click("Percent");
  assert.match(await page.locator(".category").first().innerText(), /50%/);
  await click("Count");
  const filter = page.getByLabel("Filter recent audits by skill");
  await filter.selectOption("contract-guard");
  await page.getByText("No recent audits for this skill.").waitFor();
  assert.equal(await page.locator(".metrics").innerText(), totals);
  await filter.selectOption("");
  await shot("analytics");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole("link", { name: "Scanner" }).click();
  await page.locator("textarea").waitFor();
  await shot("mobile");
  assert.ok(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  );
  for (const ext of ["md", "txt"]) {
    await page.locator("input[type=file]").setInputFiles({
      name: "example." + ext,
      mimeType: "text/plain",
      buffer: Buffer.from(email),
    });
    await page.locator("textarea").evaluate((el) => el.blur());
    await page.waitForFunction(
      (e) => document.querySelector("textarea").value === e,
      email,
    );
    await click("Clear");
  }
  const content =
    "BT /F1 14 Tf 30 300 Td (private-marker-167@example.test) Tj ET";
  const objs = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 400 400] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    "<< /Length " + content.length + " >>\nstream\n" + content + "\nendstream",
  ];
  let body = "%PDF-1.4\n",
    xref = "xref\n0 6\n0000000000 65535 f \n";
  for (const [i, obj] of objs.entries()) {
    xref += String(body.length).padStart(10, "0") + " 00000 n \n";
    body += i + 1 + " 0 obj\n" + obj + "\nendobj\n";
  }
  const pdf = Buffer.from(
    body +
      xref +
      "trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n" +
      body.length +
      "\n%%EOF\n",
  );
  await page.locator("input[type=file]").setInputFiles({
    name: "local.pdf",
    mimeType: "application/pdf",
    buffer: pdf,
  });
  await page.waitForFunction(() =>
    document.querySelector("textarea").value.includes("private-marker"),
  );
  assert.match(await page.locator(".document").innerText(), /EMAIL:/);
  assert.ok(!trace.join("").includes("private-marker"));
  // With no WebGL, both the scene controls and the scanner stay usable.
  await page.addInitScript(() => {
    const get = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (kind, options) {
      if (kind.startsWith("webgl")) return null;
      return get.call(this, kind, options);
    };
  });
  await page.goto(origin + "/?skill=contract-guard");
  await page.locator('.stage[data-renderer="fallback"] .crest').waitFor();
  await page
    .locator(".demo-rows")
    .getByText(/SP:LEGAL:1/)
    .waitFor();
  await click("Before");
  assert.match(
    await page.locator(".demo-rows").innerText(),
    /Example Works LLC/,
  );
  await page.setViewportSize({ width: 320, height: 765 });
  assert.ok(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  );
  await click("After masking");
  await click("Run audit");
  await page.getByText(/Sample only/).waitFor();
  for (const [width, height] of [
    [320, 568],
    [390, 844],
    [667, 375],
    [1366, 860],
  ]) {
    await page.setViewportSize({ width, height });
    const layout = await page.evaluate(() => {
      const box = (selector) =>
        document.querySelector(selector).getBoundingClientRect();
      const canvas = box(".story-stage canvas"),
        title = box(".story h2");
      return {
        wide: document.documentElement.scrollWidth > innerWidth,
        overlap:
          innerWidth <= 850 && canvas.height > 0 && canvas.bottom > title.top,
      };
    });
    assert.deepEqual(layout, { wide: false, overlap: false });
  }
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.locator(".story-stage canvas").waitFor({ state: "hidden" });
  await page.locator(".lens").scrollIntoViewIfNeeded();
  const still = await page.locator(".lens").getAttribute("style");
  await page.waitForTimeout(350);
  assert.equal(await page.locator(".lens").getAttribute("style"), still);
  assert.ok(!trace.join("").includes("Orchid+"));
  assert.deepEqual(errors, []);
  console.log(
    "UI, mobile, samples, file extraction, tab history, share and network checks passed.",
  );
} catch (e) {
  console.log(errors);
  console.log(
    (
      await page
        .locator("body")
        .innerText({ timeout: 2000 })
        .catch(() => "")
    ).slice(-700),
  );
  throw e;
} finally {
  await browser.close();
}
