import { randomBytes } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
const text = readFileSync(".env.example", "utf8").replace(
  "DID_PEPPER=",
  "DID_PEPPER=" + randomBytes(32).toString("hex"),
);
try {
  writeFileSync(".env.local", text, { flag: "wx", mode: 0o600 });
  console.log(
    "Created .env.local with a random DID_PEPPER. Add DATABASE_URL and T3N_API_KEY, then enable T3_LIVE.",
  );
} catch (e) {
  if (e.code === "EEXIST")
    console.log(".env.local already exists. Its values were preserved.");
  else throw e;
}
