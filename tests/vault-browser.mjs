import { chromium } from "@playwright/test";
import assert from "node:assert/strict";
import manifest from "../vendor/t3/manifest.json" with { type: "json" };
const origin = process.env.TEST_ORIGIN || "http://127.0.0.1:3281";
if (!["127.0.0.1", "localhost"].includes(new URL(origin).hostname))
  throw Error("Use a local fixture server.");
const options = process.env.CHROME_MODULE
  ? (await import(process.env.CHROME_MODULE)).default
  : null;
const browser = await chromium.launch(
  options
    ? { args: options.args, executablePath: await options.executablePath() }
    : {},
);
try {
  const page = await browser.newPage({
    reducedMotion: "reduce",
    viewport: { width: 390, height: 844 },
  });
  page.setDefaultTimeout(60000);
  const requests = [],
    errors = [];
  page.on("request", (r) =>
    requests.push(r.url() + " " + (r.postData() || "")),
  );
  page.on("pageerror", (e) => errors.push(e.message));
  // Block all API calls. Exercise the real OCR, setup and seal UI against a local test double.
  await page.route("**/api/**", (route) => route.abort());
  await page.route("**/vault-assets/t3.mjs", (r) =>
    r.fulfill({
      contentType: "text/javascript",
      body: `
  const did="did:t3n:"+"a".repeat(40),name="z:"+"a".repeat(40)+":doc-intake";
  const trace=window.vaultTest={setup:0,maps:[],writes:[]};
  export const fetchTrustedManifest=async()=>({}),isUnsafeTrustServer=()=>false,loadWasmComponent=()=>({}),
    metamask_get_address=async()=>"0x"+"a".repeat(40),
    createEthAuthInput=address=>({address}),
    createEmailOtpAuthInput=input=>input;
  export class T3nClient {
    handshake(){return {authenticated:false}}
    isAuthenticated(){return !!this.active}
    getDid(){return {value:did}}
    async authenticate(input){
      if (!input.address && await input.getOtpCode()!=="123456") throw Error("wrong OTP");
      this.active=true;return this.getDid()
    }
    getBalance(){return {available:12000000-250000*trace.writes.length,reserved:0,version:1+trace.writes.length}}
    executeAndDecode(args){
      if(args.function_name==="status"){
        const stored=trace.writes[0].input;
        if(args.input.request_id!==stored.request_id) throw Error("wrong reference");
        return {received:true,request_id:stored.request_id,received_at:1,documents:stored.documents.map(d=>({doc_type:d.doc_type,fields_present:Object.keys(d.fields)}))};
      }
      trace.writes.push(args);return {reference:args.input.request_id,received_at:1}
    }
  }
  export class TenantClient {
    canonicalName(){return name}
    tenant={me:async()=>{
      if (trace.unfunded) throw Error("InsufficientCredit (test fixture)");
      return {status:"active"};
    }};
    contracts={
      list:()=>trace.setup?[name]:[],
      versions:()=>[{name,status:"active",version:"${manifest.version}",wasm_sha256:"${manifest.sha256}"}],
      register:()=>{trace.setup++;return {name,contract_id:42}}
    };
    maps={
      getStatus:tail=>trace.maps.some(m=>m.tail===tail)?"active":"absent",
      create:m=>trace.maps.push(m),entrySet:()=>{}
    }
  }
`,
    }),
  );
  const btn = (name) =>
    page.getByRole("button", { name, exact: typeof name === "string" }).first();
  const trace = () => page.evaluate(() => window.vaultTest);
  const loadImage = async (buffer) => {
    await page
      .getByLabel("Document image")
      .setInputFiles({ name: "test.png", mimeType: "image/png", buffer });
    const pick = page.getByLabel("Include field 1", { exact: true });
    await pick.waitFor();
    assert.equal(await pick.isChecked(), false);
    assert.equal(await btn("Review for vault").isDisabled(), true);
    await pick.check();
    await page.getByLabel("Value 1", { exact: true }).fill("Example Person");
    assert.equal(await pick.isChecked(), false);
    await pick.check();
    await btn("Review for vault").click();
    assert.equal(await page.locator(".v-send dl dd").count(), 1);
    await page
      .locator(".v-send")
      .getByRole("button", { name: "Connect T3" })
      .click();
    await page
      .locator(".v-send")
      .getByText("Your private key stays in your wallet.")
      .waitFor();
  };
  const direct = await page.goto(origin + "/vault");
  assert.equal(direct.status(), 200);
  await page.route("**/api/session", (r) =>
    r.fulfill({ json: { enabled: false, network: "local" } }),
  );
  const home = await page.goto(origin + "/?skill=vault#workspace");
  assert.match(home.headers()["permissions-policy"], /camera=\(self\)/);
  assert.match(home.headers()["content-security-policy"], /wasm-unsafe-eval/);
  await page.locator(".v-inline").waitFor();
  await btn(/Try a sample/).click();
  await page.getByLabel("Field name 1", { exact: true }).waitFor();
  assert.equal(await btn("Review for vault").count(), 0);
  const buffer = Buffer.from(
    await page
      .locator("canvas[aria-label='Local document preview']")
      .evaluate((el) => el.toDataURL().split(",")[1]),
    "base64",
  );
  await page
    .locator(".v-pane")
    .getByRole("button", { name: "Clear", exact: true })
    .click();
  await loadImage(buffer);
  await btn("Sign in with wallet").click();
  await page.locator(".v-credit").getByText("12", { exact: true }).waitFor();
  await btn("Refresh balance").click();
  await page.locator(".v-credit").getByText("12", { exact: true }).waitFor();
  const setup = btn("Set up my vault"),
    seal = btn("Seal selected fields");
  await setup.waitFor();
  assert(await setup.isDisabled());
  assert.equal((await trace()).setup, 0);
  await page.locator(".v-consent input").check();
  await setup.click();
  await seal.waitFor();
  assert(await seal.isDisabled());
  const { maps, setup: count, writes } = await trace();
  assert.equal(count, 1);
  assert.equal(writes.length, 0);
  assert.deepEqual(
    maps,
    manifest.maps.map((tail) => ({
      tail,
      visibility: "private",
      readers: { only: [42] },
      writers: { only: [42] },
    })),
  );
  await page.locator(".v-consent input").check();
  await seal.click();
  await page.getByText("Stored in your vault").waitFor();
  const sent = (await trace()).writes;
  assert.equal(sent.length, 1);
  assert.equal(sent[0].function_name, "ingest");
  assert.deepEqual(Object.keys(sent[0].input.documents[0].fields), [
    "employee_name",
  ]);
  assert.doesNotMatch(JSON.stringify(sent), /Maya|Example Labs|4200/);
  assert.deepEqual(await page.locator(".v-credit dd").allTextContents(), [
    "12",
    "11.75",
    "0.25",
  ]);
  await page.getByText(/Verified by T3 status/).waitFor();
  const local = await page.evaluate(() =>
    JSON.parse(sessionStorage.getItem("sp.vault.activity.v1")),
  );
  assert.deepEqual(local, {
    confirmed: 1,
    measured: 1,
    units: 250000,
    unconfirmed: 0,
  });
  await btn("Clear & finish").click();
  await loadImage(buffer);
  await page.getByLabel("Developer email").fill("test@example.invalid");
  await btn("Send sign-in code").click();
  await page.getByLabel("Code from Terminal 3").fill("123456");
  await btn("Verify code").click();
  await seal.waitFor();
  assert(await seal.isDisabled());
  assert.equal((await trace()).setup, 1);
  assert.equal((await trace()).writes.length, 1);
  assert.equal(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
    true,
  );
  await page
    .locator(".v-send")
    .getByRole("button", { name: "Review", exact: true })
    .click();
  await btn("Review for vault").click();
  await page
    .locator(".v-send")
    .getByRole("button", { name: "Connect T3" })
    .click();
  await page.evaluate(() => {
    window.vaultTest.unfunded = true;
  });
  await btn("Sign in with wallet").click();
  await page
    .getByText(/Signed in to T3. This account needs more test credits/)
    .waitFor();
  assert.equal(await setup.count(), 0);
  assert.equal(await seal.count(), 0);
  assert.equal((await trace()).writes.length, 1);
  await page.route("**/api/analytics", (r) =>
    r.fulfill({
      json: {
        network: "testnet",
        docs: 0,
        unique: 0,
        credits: 0,
        counts: {},
        bySkill: {},
        recent: [],
        charges: {},
      },
    }),
  );
  await page.goto(origin + "/?skill=dev-secret-blocker#workspace", {
    waitUntil: "networkidle",
  });
  await page
    .getByRole("button", { name: "Private Document Vault", exact: true })
    .click();
  await page.getByRole("button", { name: "Choose image" }).waitFor();
  assert.equal(page.context().pages().length, 1);
  assert.equal(new URL(page.url()).search, "?skill=vault");
  await page
    .locator(".skillset")
    .getByRole("button", { name: /Dev Secret Blocker/ })
    .click();
  assert.equal(await page.locator(".v-inline").count(), 0);
  await page.goto(origin + "/analytics#vault");
  await page.getByText("Verified seals", { exact: true }).waitFor();
  await page
    .locator("#vault")
    .getByText("0.25 (1/1)", { exact: true })
    .waitFor();
  assert.deepEqual(await page.locator("#vault dd").allTextContents(), [
    "1",
    "0",
    "0.25 (1/1)",
  ]);
  await btn("Public T3").click();
  assert.equal(await page.locator("#vault dd").count(), 0);
  await btn(/This tab/).click();
  await btn("Clear tab history").click();
  assert.equal(await page.locator("#vault dd").first().innerText(), "0");
  assert.deepEqual(errors, []);
  assert.equal(
    requests.some((r) =>
      /\/api\/vault|Maya|Example Labs|Example Person|TEST12345/.test(r),
    ),
    false,
  );
  console.log(
    "Vault browser passed: real local OCR, mocked wallet and OTP, consent gates, private map ACL, selected-only ingest and receipt, inline Vault, private analytics, no live T3 calls.",
  );
} finally {
  await browser.close();
}
