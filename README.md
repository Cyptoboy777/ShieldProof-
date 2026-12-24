# ShieldProof

**Download your result** — After a scan, select **Download card** beside **Share score** to save `shieldproof-result.png`. The card shows the skill, sample or local scan label, pre-mask score and masked count. It excludes document text, DID and receipt details. The browser creates it locally without a T3 call.

**Share the problem with AI. Keep the private details on your device.**

[Try ShieldProof](https://shieldproof-five.vercel.app/) · [Watch the demo](https://youtu.be/oR8Jjt_X8aU) · [Read the pitch deck](./Deck.pdf) · [Inspect live analytics](https://shieldproof-five.vercel.app/analytics)

Built for the [Terminal 3 Build+Scale Agent Micro Grant](https://dorahacks.io/hackathon/t3-build-scale-grant/detail).

A developer needs help with a failed API call. The error log also contains a customer email and a bearer token. An AI assistant needs the error message. What should leave the laptop?

ShieldProof lets the developer see what the scanner found, hide anything it missed and copy a useful version of the log. The same workflow works for job applicants reviewing résumés and teams checking contracts. When someone needs evidence of a check, Terminal 3 can record a summary while the original text stays in the browser.

## See the difference

A synthetic example of what a user can safely review before sharing

| Original | Masked draft |
| --- | --- |
| Retry failed for maya@example.com | Retry failed for [SP:EMAIL:1] |
| Contact maya@example.com about HTTP 429 | Contact [SP:EMAIL:1] about HTTP 429 |

The repeated placeholder preserves context. The mapping stays local. Always review the output before sharing. A name, job title or unusual combination of details can still identify someone.

## Try it in one minute

1. Open [Dev Secret Blocker](https://shieldproof-five.vercel.app/?skill=dev-secret-blocker#workspace) and choose **Run audit** on the built-in sample. No account is needed.
2. Compare the original and masked output. Inspect each finding and manually hide any remaining sensitive text.
3. Select [Private Document Vault](https://shieldproof-five.vercel.app/?skill=vault#workspace) in the same workspace. Try the sample payslip and select one field. Samples cannot be sealed.
4. Open [Analytics](https://shieldproof-five.vercel.app/analytics). Compare **Public T3** with **This tab**. Built-in samples do not increase adoption metrics.

## What we built

| Workflow | What the user can do |
| --- | --- |
| [Resume Shield](https://shieldproof-five.vercel.app/?skill=resume-shield#workspace) | Mask contact and compensation details, then check headings and measurable impact. |
| [Contract Guard](https://shieldproof-five.vercel.app/?skill=contract-guard#workspace) | Flag renewal, cancellation, liability and ownership clauses for closer review. |
| [Dev Secret Blocker](https://shieldproof-five.vercel.app/?skill=dev-secret-blocker#workspace) | Find credentials, keys and tokens before pasting code into an assistant. |
| [Private Document Vault](https://shieldproof-five.vercel.app/?skill=vault#workspace) | Read an image locally, correct OCR errors, then approve individual fields for storage. |

### Where Terminal 3 fits

| Mode | Data leaving the device | Evidence |
| --- | --- | --- |
| Local scan | No document content | Reviewable masked draft in the browser |
| Connected audit | Authenticated request with skill, request ID, schema version and counts | Private receipt, T3 scoring when enabled, aggregate analytics |
| Personal Vault | Approved values, field metadata, document type, time and reference | Contract receipt checked against the stored record’s status |

The three audit skills use a shared local masking engine. For connected audits, our server verifies the caller, reserves a request ID, invokes the private scoring contract when ready and writes a receipt to a skill-specific map. For personal documents, the browser verifies the enclave and connects to the user's own T3 account. A status read checks the reference, timestamp, document type and field names after a seal. It does not establish whether the contents are true.

## Evidence from the testnet

**24 December 2026** · [Live dashboard](https://shieldproof-five.vercel.app/analytics) · [Public API](https://shieldproof-five.vercel.app/api/analytics)

| Workflow | Audit receipts | Measured test credits |
| --- | ---: | ---: |
| Resume Shield | 6 | 0.050591 |
| Contract Guard | 3 | 0.032160 |
| Dev Secret Blocker | 5 | 0.041585 |
| **Total audits** | **14** | **0.124336** |

The dashboard recorded **6 distinct caller DIDs** and **30 masked items**. Adding 0.010587 validation credits brings the measured tenant balance change to **0.134923 credits**. Validation is excluded from audit traction. The latest receipt check passed. The usage feed returned no itemized charges at this snapshot. These figures do not establish spending by each caller or six distinct people.

**Engineering checks** · 71 automated tests passed on the reviewed build. TypeScript and the production build passed. Browser tests exercised local OCR, consent, simulated T3 seal and receipt verification, and private analytics. The public metrics exclude personal Vault activity.

## Explore the implementation

[Masking engine](lib/shield.ts) · [Audit endpoint](app/api/plugin/redact/route.ts) · [Scoring contract](contract/) · [Vault integration](lib/vault/tee.ts) · [Credit reconciliation](lib/auto-sync.ts) · [Tests](tests/)

## Reading T3 credit evidence

The [T3 token guide](https://docs.terminal3.io/t3n/how-t3n-works/tokens) explains metered operations. The pinned SDK distinguishes the authenticated balance from the optional history returned by `getUsage`. A saved document receipt verifies storage, not the size of a charge. On an empty history, the dashboard API compares the same account's `getBalance` with the usage balance without publishing either row.

- `ledgerSync.diagnostic.history` reports returned rows, more pages, a stalled cursor or an exhausted empty feed.
- `settlement` reports whether the SDK balance has a nonzero settlement marker. It cannot identify a charge.
- `balanceCheck` reports whether the two reads match, changed or were unavailable. No balances, revisions, page cursors or DID values are included.
- To diagnose a persistently exhausted history, give Terminal 3 support the network, UTC sync time, SDK version and these status codes. Never send keys or bearer tokens.

## Private Document Vault

Select **Private Document Vault** in the scanner or open `/?skill=vault#workspace`. The original `/vault` link still works. Use a secure context (HTTPS or localhost). Use the camera, select a JPEG, PNG or WebP up to 10 MB, or try the synthetic payslip. Tesseract reads English text in a browser worker using same-origin assets. The camera stops after capture. The photo and raw transcript stay in the tab. Scans need no account, and the built-in sample cannot be sealed.

1. Check the extracted fields. Edit or add rows as needed. Fields start unchecked and edits clear their selection. OCR does not prove the authenticity of a document.
2. Review the selected values and connect to the attested Terminal 3 testnet enclave. Use the wallet or email linked to an active T3 developer account. Sign only the login message in the wallet. ShieldProof never requests or receives the wallet private key. Vault sign-in is independent of audit sign-in.
3. The browser SDK uses a fixed same-origin relay to the testnet node. The relay forwards RPC traffic, including the contract registration binary, without using a ShieldProof tenant key. Account checks and contract calls may consume test credits. A missing vault requires explicit setup approval (approximately 1,100 credits per the [upstream setup guide](https://github.com/Terminal-3/private-doc-scanner/tree/6b121036b6bf6967e287deffc2d7cea6e273e6b1/starter)). Setup creates the pinned `doc-intake` contract and private `intake` and `config` maps under the signed-in user's tenant. Existing conflicts stop the flow.
4. Separate consent sends only the reviewed fields, their source and validation flags, document type, timestamp and random reference to that vault. The account owner can read the stored values. Save the returned reference. If confirmation fails, check the reference in your T3 account before retrying. Clearing the tab does not remove a sealed record.

5. After login, refresh the available balance on demand. Two sealed balance reads bracket the single ingest call. The difference is displayed only for one downward revision with unchanged reservations. The subsequent contract status read can cost additional test credits. It must confirm the request ID, timestamp, document type and exact field names. This verifies stored metadata, not the authenticity of the document. Neither a failed read nor a timeout automatically retries the write.
6. **Analytics → This tab** shows verified and unconfirmed seals plus measured debits for verified seals. The browser stores only aggregate counts and debit units in session storage. Clear tab history to erase them. Save the receipt reference before leaving. Personal balance snapshots, IDs, document fields and references stay out of public analytics and exports.

Personal vault calls are excluded from ShieldProof's public audit metrics. The pinned Apache-2.0 contract, license and source attribution are in `vendor/t3/`. Install and build verify the binary before serving it. The browser checks it again before registration.

## Start locally

Use Node 22 LTS (22.16 or newer in the 22.x line) and npm. From the unzipped ShieldProof folder run these commands. Windows PowerShell users can substitute `npm.cmd` for `npm`.

```sh
npm ci
npm run dev
```

Open [localhost:3000](http://localhost:3000). No credentials are needed for local mode. Select a skill to switch samples. Choose **New document** to replace the sample. **Blurred** reveals the input. Select unmasked words in the visible original and choose **Mask selection** to hide exact matches locally. Review the output before copying or downloading the masked TXT file. Manual masks do not affect the automatic score or receipt counts. **Run audit** checks the current text. **Share score** opens a draft tagged @terminal3io with only the pre-mask score, skill link and generic copy.

## Motion and interaction

The scanner uses a procedural WebGL shield in `app/shield-model.ts` with three beveled shells and a raised check. `app/shield-scene.tsx` drives the viewpoint and separation from scroll position and pointer input. Rendering stops when idle or off screen. An animated CSS crest takes over when WebGL is unavailable or its context is lost. The pause button and reduced-motion setting disable viewpoint changes. Before / After uses fields from the selected built-in sample only. The editor, audit flow and Terminal 3 integration work independently of this preview. The asset-free scene was inspired by the depth and interactivity of [MotionSites Bastion](https://motionsites.ai/design/sentinel-ai-hero) and [VeilGuard](https://www.motionsites.ai/design/veilguard-cta).

The detection chips highlight the corresponding placeholders in the masked document. Public analytics highlights audit spending separately from setup and validation. **Export JSON** downloads aggregate usage, sources and timestamps without individual audit rows or identifiers. The analytics display can switch between counts and percentages. The skill filter applies only to the recent audit list and leaves receipt and credit totals unchanged.

## Architecture

| Skill | Local checks | Private receipt map |
| --- | --- | --- |
| resume-shield | ATS headings, measurable impact, passive language and compensation | spresume |
| contract-guard | Renewal, indemnity, cancellation, liability, IP and dispute terms | spcontract |
| dev-secret-blocker | Keys, JWTs, environment credentials, private keys and English recovery words | spsecret |

The three text audit skills share every masking rule. `shield(text)` returns counts, marked parts and a masked string. `scan.rehydrate(scan.redacted)` restores the original locally. Only restore trusted output. `scan.dispose()` clears its token map. The UI never persists the map. The audit checks masked text and sends only built-in findings to the browser Prompt API when an on-device model is already available. Without a model the UI identifies the rules-only result. No cloud AI call or automatic model download.

Each contact or address match subtracts 5 score points, each secret 25 and other matches 10, floored at zero. A score of 100 means no rules matched. Review every output. Free-form names, addresses, non-English phrases, OCR, uncommon credentials and unusual PDF layouts can be missed. Limits are 5 MB, 60 PDF pages and 100,000 characters. Visual blur does not prevent access by browser extensions. No legal advice or ATS ranking is provided.

## Enable verified receipts

1. After `npm ci`, run `npm run init:env` once. This creates an ignored `.env.local` with a random `DID_PEPPER`. Preserve that value across deployments. Keep secrets out of chat, screenshots, source control and browser variables.
2. Open [Neon](https://console.neon.tech/), choose your dedicated project, then **Connect**. Set `DATABASE_URL` to the pooled string. After claiming a temporary project, get the new password and connection string. Run `npm run db:setup` or execute `schema.sql` in the Neon SQL editor. Keep testnet and production databases separate.
3. Set `T3_LIVE=true` and `T3_NETWORK=testnet`. Restart the app. Without a tenant key, wallet verification works and all audits stay local. The public dashboard counts completed receipts only.
4. Use **Local session → Sign in with wallet**. Verify the domain and sign the login message within the timeout. The server uses the T3 SDK to authenticate a user in an attested session, takes the DID from T3, hashes it with a server-side pepper and issues a random 15-minute app session. No wallet transfer is required. The approval establishes a T3 session on the server, so use a trusted deployment. The wallet address is used for sign-in. Neon briefly relays the one-time signature between serverless requests. The challenge expires after 60 seconds. Expired rows are cleaned up on the next login. Disconnect revokes the app session. Agents may instead supply a short-lived OAuth bearer accepted by `discoverWhoami`. Never enter the tenant key in the UI.
5. For metered receipts, [claim your T3 developer key](https://www.terminal3.io/claim-page) with a work email and follow the [ADK quickstart](https://docs.terminal3.io/developers/adk/get-started/quickstart). Confirm access to a funded, dedicated tenant. Set `T3N_API_KEY` in `.env.local`. Run `npm run provision` to create missing [private maps](https://docs.terminal3.io/developers/adk/tips/create-kv-maps), check existing maps are dedicated and private, then run `npm run doctor`. The tenant pays for storage. This is separate from the caller's wallet sign-in.
6. In Vercel, set the same five values under **Settings → Environment Variables → Production** and redeploy. Check `/api/session` for `enabled` and `receipts`. These flags show configuration only. Run one authorized non-sample audit, inspect the map and run `npm run sync`. Compare the [T3 ledger](https://docs.terminal3.io/t3n/how-t3n-works/tokens) with `/analytics`. Configure ingress abuse limits and disable request body, authorization and replay logging before public use. Verify with the grant organizer whether tenant-paid receipts count toward its per-DID criteria.

### Private testnet scoring

The Rust component in `contract/` computes the privacy score and total from category counts. It receives no document text, DID, or receipt ID. The server pins `spscore` to version `0.1.0` and verifies both outputs before writing a receipt. When the contract is inactive, the existing receipt path remains available without a contract verification claim.

For a new funded testnet deployment, use a dedicated tenant and database. After configuring the map and database as above, run `node --env-file=.env.local --import tsx scripts/setup-meter.ts --testnet` **once**. This can consume test credits for registration and one synthetic validation. It never creates an audit or user. A persistent reservation in `sp_meter` prevents repeated setup attempts. If interrupted, inspect the registered versions, usage and setup stage before taking any recovery action. Never replay a potentially billed operation automatically.

Build from `contract/` with Rust 1.100.1, `rustup target add wasm32-wasip2`, `cargo test --locked`, and `cargo build --locked --release --target wasm32-wasip2`. The shipped `score.wasm` is checked against the digest in `lib/meter.ts`. For upgrades, verify the new binary and bump the version before provisioning. Keep the contract private and dedicated to ShieldProof. The analytics API exposes only a coarse setup status, never a tenant balance or raw ledger.

For an optional one-time balance check, run `node --env-file=.env.local --import tsx scripts/check-meter.ts --testnet`. This executes a second synthetic validation with three items. Normal builds and dashboard polls never invoke the scoring component. Validation is separate from adoption metrics.

**Accounting.** On testnet the server reads the caller’s T3 usage balance immediately before and after scoring. A decrease with exactly one revision and unchanged reserves is stored once per event and revision. Absolute balances are never stored. A concurrent change can make attribution uncertain, so the dashboard identifies measured spending separately. If T3 returns any itemized charge for the same category, the dashboard conservatively replaces the category's measurements with its itemized total. This can undercount partial histories. It never adds the two sources for the same category. No historical receipt is rebilled or assigned an estimated credit value.

**Evidence.** Public totals update every 15 seconds. Each completed non-sample app receipt counts once, even if a document is rescanned. DIDs count distinct verified credentials’ identities. Client-reported counts are not proof of document contents. Postgres uses a unique request ID and limits attempts to 20 per DID and 500 globally over 24 hours. Inspect uncertain writes before retrying. No automatic billing retries. The itemized total counts only confirmed outgoing charges for the dedicated maps and scoring contract. Each ledger sequence counts once, in units of 1/1,000,000 credit. Registration and validation are shown separately from skill usage. The three skill totals include their map storage and billed scoring attempts, including any failed attempts billed by T3. Tenant spending is not evidence of individual user spending. The dashboard and JSON export distinguish a confirmed zero from missing itemization. When there are completed receipts or measured debits but no matching charge, `ledgerCredits` and exported `credits.itemized` are null (Unconfirmed). Do not use balance changes as a substitute for transaction records. During partial backfill, the tracked total takes the larger of measured and itemized amounts in each category. This is a conservative estimate when the sources overlap. The measured portion excludes amounts already covered by itemization. Each receipt checks the latest 200 charges. After a completed receipt, public analytics polls also trigger background reconciliation (up to 1,000 recent charges per run, at most once per five minutes across instances). Vercel Cron calls the same public endpoint daily at 02:00 UTC even when the dashboard is closed. No receipt is resubmitted. The first background run creates sp_sync if missing. If the runtime role cannot create tables, apply schema.sql with the database owner first. Check server logs for matched and inserted counts or a failed stage. These counts cover all three maps, and do not prove a specific receipt was charged. Each pass of manual sync reads up to 10,000 entries. When the charge window ends without matching charges, reconciliation requests SDK defaults with no filters, then checks the last settled sequence if available and both windows were empty. A background sync that hits its page budget saves the next cursor and filter server-side and continues on the next sync. The latest page is still checked. Manual sync exits with code 2 when there were no matching rows. A still-empty feed remains unconfirmed, even if balance deltas exist. Historical charges in reused maps would distort results.

**Audit privacy.** Local analytics uses tab session storage and can be cleared. Samples are excluded in the UI. Live storage contains event UUIDs, pseudonymous caller hashes, skills, counts, status and times. The T3 map holds only a random ID, version, skill and counts. The public log shows rounded minutes, skill and total items. Set a retention policy for your deployment. Hosting providers may retain request metadata.

## Plugins

Open **Plugin / API Ready** for the current curl commands. Review downloaded code before running it. Substitute your trusted origin for localhost. PowerShell users can use `curl.exe` and `Get-Content -Raw document.txt | node shieldproof.mjs resume-shield http://localhost:3000`.

```sh
curl -fsSL "http://localhost:3000/api/plugin/redact?client=node" -o shieldproof.mjs
node shieldproof.mjs resume-shield http://localhost:3000 < document.txt
```

The Node helper and `?client=browser` ES module export `redact(text, skillId, origin?, bearer?)`. Bundle the browser module with your extension. Without an origin redaction runs entirely locally. With an origin the helper posts only `{ version, id, skill, counts }`. The CLI uses explicit preview unless `SHIELD_T3_BEARER` is set. Hosted `POST /api/plugin/redact` accepts JSON and either a Bearer header or `X-Shield-Mode: preview`. Extra fields, raw text and oversized summaries are rejected. Never send a real document to the hosted endpoint.

For an HTTP-only tool, set a separate random `SHIELD_BRIDGE_KEY` of at least 32 characters and run `npm run bridge` on the same machine. POST `{"text":"a@example.org","skill":"resume-shield"}` as JSON to `http://127.0.0.1:3282/api/plugin/redact` with `Authorization: Bearer <bridge key>`. The local service returns masked text. Set `SHIELD_ORIGIN` and `SHIELD_T3_BEARER` on that process to verify summaries. Never expose the bridge publicly. Messages sent through a bot already pass through its provider.

## Vercel and DoraHacks

Import the folder as a Next.js project. Use Node 22.x, `npm ci` and `npm run build`. Install dev dependencies for the build. Postinstall generates the same-origin PDF assets and plugin clients. Deploy without credentials for a local demo or add the five server variables above for connected mode. Keep previews separate. Check hosting, database and T3 allowances before promising free operation.

Run `npm test`, `npm run check` and `npm run build`. For browser checks start `npm run start -- -p 3281` with T3 disabled, install Chromium with `npx playwright install chromium` and run `npm run test:browser` in another terminal. Run `npm run test:vault` for local OCR and a simulated consent and sealing flow with API requests blocked. The audit tests use fixtures and an embedded Postgres instance. Live provider checks require your own credentials.

For a judging demo, show the masked output, one verified audit receipt and the credit breakdown. Label simulated flows clearly. Share an itemized charge only when the ledger provides one.

## Source tree

```text
ShieldProof/
  app/
    layout.tsx  page.tsx  header.tsx  globals.css  icon.svg
    analytics/page.tsx
    api/analytics/route.ts
    api/session/route.ts  api/session/wallet/route.ts
    api/plugin/redact/route.ts
  lib/
    wallet-session.ts  wallet-browser.ts
    shield.ts  t3-client.ts  browser.ts  protocol.ts  plugin.ts  db.ts  http.ts
    skills/
      index.ts  types.ts  resume-shield.ts  contract-guard.ts  dev-secret-blocker.ts
  scripts/
    init-env.mjs  schema.ts  doctor.ts
    pdf-worker.mjs  bundle.mjs  plugin.ts  bridge.ts  provision.ts  sync.ts
  tests/
    core.test.ts  browser.mjs
  .env.example  .gitignore  LICENSE  README.md  schema.sql
  next-env.d.ts  next.config.mjs  postcss.config.mjs  tsconfig.json
  package.json  package-lock.json
```

The generated `public/` directory is recreated on install. Exact package versions are in the manifest and lockfile. To register another skill, add its ID and module in `lib/skills`, update the icon list, add a dedicated tenant map in `lib/t3-client.ts` and extend the tests.

