import { build } from "esbuild";
import { mkdir, readFile, copyFile } from "node:fs/promises";
import { createHash } from "node:crypto";
const dir = "public/vault-assets/";
const sdk = "node_modules/@terminal3/t3n-sdk/dist/";
await mkdir(dir, { recursive: true });
const { sha256 } = JSON.parse(
  await readFile("vendor/t3/manifest.json", "utf8"),
);
const contract = "vendor/t3/doc-intake.wasm";
if (
  createHash("sha256")
    .update(await readFile(contract))
    .digest("hex") !== sha256
)
  throw Error("Unexpected doc-intake digest");
for (const [source, name] of [
  [contract, "doc-intake.wasm"],
  [sdk + "wasm/generated/session.core.wasm", "session.core.wasm"],
  ["node_modules/tesseract.js/dist/worker.min.js", "worker.min.js"],
  [
    "node_modules/@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz",
    "eng.traineddata.gz",
  ],
  ["node_modules/tesseract.js/LICENSE.md", "tesseract-license.txt"],
  ["node_modules/tesseract.js-core/LICENSE", "core-license.txt"],
  ["vendor/t3/LICENSE", "doc-intake-license.txt"],
  ["node_modules/@terminal3/t3n-sdk/LICENSE", "sdk-license.txt"],
  ...["", "-simd", "-relaxedsimd"].map((variant) => {
    const name = "tesseract-core" + variant + "-lstm.wasm.js";
    return ["node_modules/tesseract.js-core/" + name, name];
  }),
])
  await copyFile(source, dir + name);
// The SDK's generated component resolves its WASM relative to import.meta.url.
await build({
  stdin: {
    contents:
      'export { fetchTrustedManifest, isUnsafeTrustServer, loadWasmComponent, T3nClient, TenantClient, createEmailOtpAuthInput, createEthAuthInput, metamask_get_address, metamask_sign } from "@terminal3/t3n-sdk"',
    resolveDir: process.cwd(),
  },
  bundle: true,
  format: "esm",
  platform: "browser",
  target: "es2022",
  external: ["node:*"],
  legalComments: "inline",
  outfile: dir + "t3.mjs",
});
