import { build } from "esbuild";
import { readFileSync } from "node:fs";
const banner = {
  js:
    "/*! " + readFileSync("node_modules/@scure/bip39/LICENSE", "utf8") + " */",
};
for (const platform of ["node", "browser"]) {
  const node = platform === "node";
  await build({
    entryPoints: [node ? "scripts/plugin.ts" : "lib/plugin.ts"],
    bundle: true,
    platform,
    format: "esm",
    target: node ? "node22" : "es2022",
    outfile: node ? "public/shieldproof.mjs" : "public/shieldproof-browser.mjs",
    legalComments: "inline",
    banner,
  });
}
