# ShieldProof

A local document firewall for the [Terminal 3 Build+Scale Agent Micro Grant](https://dorahacks.io/hackathon/t3-build-scale-grant/detail). Paste text or open a TXT, MD or text-based PDF, inspect the detected values, and run a skill. The app never needs to upload document content, including redacted prose.

## Start locally

Use Node 24 LTS and npm. From the unzipped ShieldProof folder run these commands. Windows PowerShell users can substitute `npm.cmd` for `npm`.

```sh
npm ci
npm run dev
```

Open [localhost:3000](http://localhost:3000). No credentials are needed for local mode. Select a skill to switch samples. Choose **New document** to replace the sample. **Blurred** reveals the input. **Run Safe AI Audit** checks the current text. **Share score** opens a draft tagged @terminal3io with only the pre-mask score, site origin and generic copy.

## Architecture

| Skill | Local checks | Private receipt map |
| --- | --- | --- |
| resume-shield | ATS headings, measurable impact, passive language and compensation | spresume |
| contract-guard | Renewal, indemnity, cancellation, liability, IP and dispute terms | spcontract |
| dev-secret-blocker | Keys, JWTs, environment credentials, private keys and English recovery words | spsecret |

All skills share every masking rule. `shield(text)` returns counts, marked parts and a masked string. `scan.rehydrate(scan.redacted)` restores the original locally. Only restore trusted output. `scan.dispose()` clears its token map. The UI never persists the map. The audit checks masked text and sends only built-in findings to the browser Prompt API when an on-device model is already available. Without a model the UI identifies the rules-only result. No cloud AI call or automatic model download.

Each contact or address match subtracts 5 score points, each secret 25 and other matches 10, floored at zero. A score of 100 means no rules matched. Review every output. Free-form names, addresses, non-English phrases, OCR, uncommon credentials and unusual PDF layouts can be missed. Limits are 5 MB, 60 PDF pages and 100,000 characters. Visual blur does not prevent access by browser extensions. No legal advice or ATS ranking is provided.

## Enable verified receipts

1. Follow the [T3 ADK quickstart](https://docs.terminal3.io/developers/adk/get-started/quickstart). Obtain a funded, dedicated tenant and confirm how your issuer provides short-lived OAuth bearers accepted by T3 discovery. Use a separate tenant and database per network. This release connects existing T3 users. It does not issue wallets, OAuth tokens or new user DIDs.
2. Create a Neon Postgres database. Execute `schema.sql` once using its SQL editor. Copy `.env.example` to `.env.local`. Fill in `DATABASE_URL`, `T3_NETWORK=testnet`, `T3N_API_KEY` and `DID_PEPPER`. Generate the pepper once with `node -p "crypto.randomBytes(32).toString('hex')"`. Keep it stable. Set `T3_LIVE=true`. Never expose these server secrets in client variables, chat, screenshots or source control.
3. Run `npm run provision` once for a new tenant. This creates the three [private maps](https://docs.terminal3.io/developers/adk/tips/create-kv-maps). T3 operations can cost credits. If a map already exists, verify access and finish creating only missing maps. Restart Next.
4. Choose **Local session** and enter a short-lived T3 OAuth bearer. Never paste a signing key or the tenant key. The bearer stays in page memory and is relayed to T3 via the server for verification. `discoverWhoami` resolves the caller. The server HMACs the DID. A different, server-held tenant key performs the attested handshake and writes the receipt. The tenant pays for storage. This is not per-user delegated billing.
5. Run one consenting trial, inspect the private map, then run `npm run sync`. Compare [T3 usage](https://docs.terminal3.io/t3n/how-t3n-works/tokens) with `/analytics` before publishing numbers. No live tenant is included. Configure ingress abuse limits and disable body, authorization and session-replay logging before opening access.

**Evidence.** Public totals update every 15 seconds. Each completed non-sample app receipt counts once, even if a document is rescanned. DIDs count distinct verified credentials’ identities. Client-reported counts are not proof of document contents. Postgres uses a unique request ID and limits attempts to 20 per DID and 500 globally over 24 hours. Inspect uncertain writes before retrying. No automatic billing retries. Only outgoing `kv_bytes` charges matched to the three dedicated maps are counted, deduplicated by ledger sequence and divided by 1,000,000. Other fees are excluded. A write can show zero if charges have not posted or cannot be attributed. Automatic sync reads the latest 200 charges. Manual sync reads up to 10,000. Historical charges in reused maps would distort results.

**Privacy.** Local analytics uses tab session storage and can be cleared. Samples are excluded in the UI. Live storage contains event UUIDs, pseudonymous caller hashes, skills, counts, status and times. The T3 map holds only a random ID, version, skill and counts. The public log shows rounded minutes, skill and total items. Set a retention policy for your deployment. Hosting providers may retain request metadata.

## Plugins

Open **Plugin / API Ready** for the current curl commands. Review downloaded code before running it. Substitute your trusted origin for localhost. PowerShell users can use `curl.exe` and `Get-Content -Raw document.txt | node shieldproof.mjs resume-shield http://localhost:3000`.

```sh
curl -fsSL "http://localhost:3000/api/plugin/redact?client=node" -o shieldproof.mjs
node shieldproof.mjs resume-shield http://localhost:3000 < document.txt
```

The Node helper and `?client=browser` ES module export `redact(text, skillId, origin?, bearer?)`. Bundle the browser module with your extension. Without an origin redaction runs entirely locally. With an origin the helper posts only `{ version, id, skill, counts }`. The CLI uses explicit preview unless `SHIELD_T3_BEARER` is set. Hosted `POST /api/plugin/redact` accepts JSON and either a Bearer header or `X-Shield-Mode: preview`. Extra fields, raw text and oversized summaries are rejected. Never send a real document to the hosted endpoint.

For an HTTP-only tool, set a separate random `SHIELD_BRIDGE_KEY` of at least 32 characters and run `npm run bridge` on the same machine. POST `{"text":"a@example.org","skill":"resume-shield"}` as JSON to `http://127.0.0.1:3282/api/plugin/redact` with `Authorization: Bearer <bridge key>`. The local service returns masked text. Set `SHIELD_ORIGIN` and `SHIELD_T3_BEARER` on that process to verify summaries. Never expose the bridge publicly. Messages sent through a bot already pass through its provider.

## Vercel and DoraHacks

Import the folder as a Next.js project. Use Node 24, `npm ci` and `npm run build`. Install dev dependencies for the build. Postinstall generates the same-origin PDF assets and plugin clients. Deploy without credentials for a local demo or add the five server variables above for connected mode. Keep previews separate. Check hosting, database and T3 allowances before promising free operation.

Run `npm test`, `npm run check` and `npm run build`. For browser checks start `npm run start -- -p 3281` with T3 disabled, install Chromium with `npx playwright install chromium` and run `npm run test:browser` in another terminal. Tests use fixtures and an embedded Postgres instance. Live provider checks require your own credentials.

For the judging demo, show the three skills, a redacted side-by-side comparison, one authorized receipt and the matching ledger record. Share the public analytics URL, repository, short demo and X post. Label testnet usage and synthetic examples clearly. Confirm the cutoff directly on DoraHacks.

## Source tree

```text
ShieldProof/
  app/
    layout.tsx  page.tsx  header.tsx  globals.css  icon.svg
    analytics/page.tsx
    api/analytics/route.ts
    api/session/route.ts
    api/plugin/redact/route.ts
  lib/
    shield.ts  t3-client.ts  browser.ts  protocol.ts  plugin.ts  db.ts  http.ts
    skills/
      index.ts  types.ts  resume-shield.ts  contract-guard.ts  dev-secret-blocker.ts
  scripts/
    pdf-worker.mjs  bundle.mjs  plugin.ts  bridge.ts  provision.ts  sync.ts
  tests/
    core.test.ts  browser.mjs
  .env.example  .gitignore  README.md  schema.sql
  next-env.d.ts  next.config.mjs  postcss.config.mjs  tsconfig.json
  package.json  package-lock.json
```

The generated `public/` directory is recreated on install. Exact package versions are in the manifest and lockfile. To register another skill, add its ID and module in `lib/skills`, update the icon list, add a dedicated tenant map in `lib/t3-client.ts` and extend the tests.
