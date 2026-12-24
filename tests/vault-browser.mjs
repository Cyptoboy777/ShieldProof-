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
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  page.setDefaultTimeout(40000);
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
    executeAndDecode(args){trace.writes.push(args);return {reference:args.input.request_id,received_at:1}}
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
  const btn = (name) => page.getByRole("button", { name }).first();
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
    assert.equal(await page.locator("dl dd").count(), 1);
    await btn("Connect T3").click();
    await page.getByText("Your private key stays in your wallet.").waitFor();
  };
  await page.goto(origin + "/vault");
  await btn(/Try a sample/).click();
  await page.getByLabel("Field name 1", { exact: true }).waitFor();
  assert.equal(await btn("Review for vault").count(), 0);
  const buffer = Buffer.from(
    await page
      .locator("canvas[aria-label='Local document preview']")
      .evaluate((el) => el.toDataURL().split(",")[1]),
    "base64",
  );
  await btn("Clear").click();
  await loadImage(buffer);
  await btn("Sign in with wallet").click();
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
  await page.locator(".v-send button.link").click();
  await btn("Review for vault").click();
  await btn("Connect T3").click();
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
  assert.deepEqual(errors, []);
  assert.equal(
    requests.some((r) => /\/api\/|Maya|Example Labs|Example Person/.test(r)),
    false,
  );
  console.log(
    "Vault browser passed: real local OCR, mocked wallet and OTP, consent gates, private map ACL, selected-only ingest and receipt, no API calls.",
  );
} finally {
  await browser.close();
}
