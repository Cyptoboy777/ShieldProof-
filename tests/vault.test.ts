import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { extractFields, selectedFields, submission } from "../lib/vault/fields";
import { inspect, seal, setup, type Account } from "../lib/vault/tee";
import manifest from "../vendor/t3/manifest.json";

const selected = () =>
  extractFields("Name: Sample Person\nNet salary: 4200.00").map((row, i) => ({
    ...row,
    selected: i === 1,
  }));
const payload = () => submission(selected(), "payslip", true, false);
test("OCR starts unselected, and only the chosen field reaches the submission", () => {
  assert.throws(() => selectedFields(extractFields("Employee: Sample Person")));
  const body = payload();
  assert.deepEqual(Object.keys(body.documents[0].fields), ["net_pay"]);
  assert.equal(body.documents[0].fields.net_pay.validated, false);
  assert.doesNotMatch(JSON.stringify(body), /Sample Person/);
  assert.notEqual(body.request_id, payload().request_id);
});
test("sample and missing consent cannot produce a submission", () => {
  assert.throws(() => submission(selected(), "generic", false, false));
  assert.throws(() => submission(selected(), "generic", true, true));
});
test("blank, ambiguous, oversized and reserved fields fail closed", () => {
  const row = selected()[1];
  for (const patch of [
    { value: " " },
    { value: "文".repeat(171) },
    { label: "constructor" },
    { label: ".." },
  ])
    assert.throws(() => selectedFields([{ ...row, ...patch }]));
  assert.throws(() => selectedFields([row, { ...row, label: "Net pay" }]));
});
test("distributed doc-intake binary matches its pinned version", async () => {
  const data = await readFile(
    new URL("../vendor/t3/doc-intake.wasm", import.meta.url),
  );
  assert.equal(
    createHash("sha256").update(data).digest("hex"),
    manifest.sha256,
  );
});
function mock() {
  const did = "did:t3n:" + "a".repeat(40),
    name = "z:" + "a".repeat(40) + ":doc-intake";
  const state = {
    did,
    hash: manifest.sha256,
    exists: true,
    status: "active",
    writes: 0,
    match: true,
  };
  const v = {
    did,
    name,
    client: {
      isAuthenticated: () => true,
      getDid: () => ({ value: state.did }),
      executeAndDecode: async (args: {
        input: ReturnType<typeof payload>;
        contract_id: string;
        function_name: string;
      }) => {
        assert.equal(args.contract_id, name);
        assert.equal(args.function_name, "ingest");
        state.writes++;
        return {
          reference: state.match ? args.input.request_id : "wrong",
          received_at: 100,
        };
      },
    },
    tenant: {
      canonicalName: () => name,
      contracts: {
        list: async () => (state.exists ? [name] : []),
        versions: async () => [
          {
            name,
            status: "active",
            version: manifest.version,
            wasm_sha256: state.hash,
          },
        ],
      },
      maps: { getStatus: async () => state.status },
    },
  } as unknown as Account;
  return { state, v };
}
test("setup requires separate consent and refuses an existing vault", async () => {
  const { v } = mock();
  await assert.rejects(setup(v, false), /permission/);
  await assert.rejects(setup(v, true), /already exists/);
});
test("partial, inaccessible and conflicting deployments never trigger setup", async () => {
  const { v, state } = mock();
  state.hash = "00";
  await assert.rejects(inspect(v), /mismatch/);
  state.exists = false;
  await assert.rejects(inspect(v), /conflict/);
  state.status = "absent";
  assert.equal(await inspect(v), "missing");
  v.tenant.contracts.list = async () => {
    throw Error("offline");
  };
  await assert.rejects(inspect(v), /offline/);
});
test("account or contract change blocks sealing before execution", async () => {
  const { v, state } = mock();
  state.did = "did:t3n:" + "c".repeat(40);
  await assert.rejects(seal(v, payload()), /changed/);
  state.did = v.did;
  state.hash = "00";
  await assert.rejects(seal(v, payload()), /mismatch/);
  assert.equal(state.writes, 0);
});
test("receipt must match the request and a failed match is never retried", async () => {
  const { v, state } = mock(),
    body = payload();
  assert.equal((await seal(v, body)).reference, body.request_id);
  state.match = false;
  await assert.rejects(seal(v, payload()), /Unconfirmed/);
  assert.equal(state.writes, 2);
});

test("SDK registration preserves the multipart boundary and only T3 transport headers", async (t) => {
  const { NextRequest } = await import("next/server");
  const { POST } = await import("../app/api/vault/tee/[...path]/route");
  const { HttpTransport } = await import("@terminal3/t3n-sdk");
  const endpoint = "https://shieldproof.test/api/vault/tee";
  const f = t.mock.method(
    globalThis,
    "fetch",
    async (url: string, init: RequestInit) => {
      assert.equal(url, "https://cn-api.sg.testnet.t3n.terminal3.io/api/rpc");
      const req = new Request(url, init);
      assert.equal(req.headers.get("authorization"), null);
      assert.equal(req.headers.get("cookie"), null);
      assert.equal(req.headers.get("session-id"), "test-transport");
      const form = await req.formData();
      assert.equal(await (form.get("blob") as Blob).text(), "synthetic-binary");
      return Response.json({ jsonrpc: "2.0", id: 1, result: "ack" });
    },
  );
  const http = new HttpTransport(endpoint, 10000, async (url, init) => {
    const req = new NextRequest(new Request(String(url), init as RequestInit));
    const body = await req.clone().arrayBuffer();
    req.headers.set("content-length", String(body.byteLength));
    req.headers.set("sec-fetch-site", "same-origin");
    req.headers.set("authorization", "test-only");
    req.headers.set("cookie", "unrelated=test");
    return POST(req);
  });
  const result = await http.sendMultipart(
    { jsonrpc: "2.0", method: "fixture", params: {}, id: 1 },
    { "session-id": "test-transport" },
    new Blob(["synthetic-binary"]),
  );
  assert.equal(f.mock.callCount(), 1);
  assert.equal(result.result, "ack");
});

for (const token of ['"test-route-16"', "test-route-16"]) {
  test(
    "T3 routing survives the handshake and next RPC with " +
      (token.startsWith('"') ? "quoted" : "plain") +
      " GCLB",
    async (t) => {
      const { NextRequest } = await import("next/server");
      const { POST } = await import("../app/api/vault/tee/[...path]/route");
      const url = "https://shieldproof.test/api/vault/tee/api/rpc";
      const call = (cookie: string) =>
        POST(
          new NextRequest(url, {
            method: "POST",
            headers: {
              "sec-fetch-site": "same-origin",
              "content-type": "application/json",
              "content-length": "2",
              cookie,
            },
            body: "{}",
          }),
        );
      const forwarded: (string | null)[] = [];
      t.mock.method(
        globalThis,
        "fetch",
        async (_url: string, init: RequestInit) => {
          forwarded.push(new Headers(init.headers).get("cookie"));
          const headers = new Headers();
          headers.append("set-cookie", "GCLB=" + token + "; Path=/; HttpOnly");
          headers.append("set-cookie", "other=unused; Path=/");
          return Response.json({}, { headers });
        },
      );
      const response = await call("irrelevant=test");
      const set = response.headers.getSetCookie();
      assert.equal(set.length, 1);
      assert.match(
        set[0],
        /^sp_t3_node=.+; Path=\/api\/vault\/tee; Max-Age=900; Secure; HttpOnly; SameSite=Strict$/,
      );
      await call("irrelevant=test; " + set[0].split(";")[0]);
      assert.deepEqual(forwarded, [null, "GCLB=" + token]);
    },
  );
}

test("vault login can resolve the SDK tenant contract and only that version lookup", async (t) => {
  const { NextRequest } = await import("next/server");
  const { GET } = await import("../app/api/vault/tee/[...path]/route");
  const { getContractVersion } = await import("@terminal3/t3n-sdk");
  const base = "https://shieldproof.test/api/vault/tee";
  const requests: string[] = [];
  t.mock.method(globalThis, "fetch", async (url: string) => {
    requests.push(url);
    return Response.json({
      name: "tee:tenant/contracts",
      current_version: "1.24.0",
    });
  });
  const version = await getContractVersion(
    base,
    "tee:tenant/contracts",
    async (url) => GET(new NextRequest(String(url))),
  );
  assert.equal(version, "1.24.0");
  for (const suffix of [
    "?name=other",
    "?name=tee%3Atenant%2Fcontracts&name=other",
    "",
  ]) {
    const res = await GET(
      new NextRequest(base + "/api/contracts/current" + suffix),
    );
    assert.equal(res.status, 404);
  }
  assert.deepEqual(requests, [
    "https://cn-api.sg.testnet.t3n.terminal3.io/api/contracts/current?name=tee%3Atenant%2Fcontracts",
  ]);
});

import { balance, verifyReceipt } from "../lib/vault/credits";
test("sealed balance fallback rejects unsafe units and never invents zero", async () => {
  const { v } = mock();
  Object.assign(v.client, {
    getBalance: async () => {
      throw Error();
    },
    getUsage: async () => ({
      balance: { available: 5, reserved: 0, version: 1 },
    }),
  });
  assert.deepEqual(await balance(v), { available: 5, reserved: 0, version: 1 });
  Object.assign(v.client, {
    getUsage: async () => ({
      balance: { available: -1, reserved: 0, version: 1 },
    }),
  });
  assert.equal(await balance(v), undefined);
});
test("status proves reference, timestamp, document type and exact field set without a second ingest", async () => {
  const { v } = mock(),
    body = payload();
  const receipt = { reference: body.request_id, received_at: 12 };
  const doc = body.documents[0];
  const status = {
    received: true,
    request_id: receipt.reference,
    received_at: 12,
    documents: [
      { doc_type: doc.doc_type, fields_present: Object.keys(doc.fields) },
    ],
  };
  Object.assign(v.client, {
    executeAndDecode: async (args: {
      function_name: string;
      input: unknown;
    }) => {
      assert.equal(args.function_name, "status");
      assert.deepEqual(args.input, { request_id: receipt.reference });
      return status;
    },
  });
  assert.equal(await verifyReceipt(v, body, receipt), true);
  status.received_at++;
  assert.equal(await verifyReceipt(v, body, receipt), false);
  status.received_at--;
  status.documents[0].fields_present = ["unexpected"];
  assert.equal(await verifyReceipt(v, body, receipt), false);
  status.documents[0].fields_present = Object.keys(doc.fields);
  status.request_id = "other";
  assert.equal(await verifyReceipt(v, body, receipt), false);
});
