"use client";
import {
  balance,
  units,
  recordVault,
  verifyReceipt,
  type Balance,
  type Receipt,
} from "@/lib/vault/credits";
import { difference } from "@/lib/meter";
import { WalletNotice } from "../wallet-notice";
import { useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  CheckCircle2,
  LockKeyhole,
  ShieldCheck,
} from "lucide-react";
import {
  selectedFields,
  submission,
  documents,
  type DocumentType,
  type Field,
} from "@/lib/vault/fields";
import {
  connect,
  inspect,
  seal,
  setup,
  VaultCreditRequired,
  type Account,
  type Login,
} from "@/lib/vault/tee";

type Stage =
  "review" | "email" | "otp" | "missing" | "ready" | "done" | "stopped";
type Props = {
  lock?: (value: boolean) => void;
  type: DocumentType;
  rows: Field[];
  sample: boolean;
  back: () => void;
  reset: () => void;
};
export default function SealPanel({
  lock,
  type,
  rows,
  sample,
  back,
  reset,
}: Props) {
  const [stage, setStage] = useState<Stage>("review");
  const [permission, permit] = useState(false),
    [busy, setBusy] = useState(""),
    [error, setError] = useState("");
  const [reference, setReference] = useState("");
  const [available, setAvailable] = useState<Balance>();
  const [measure, setMeasure] = useState<{
    before?: Balance;
    after?: Balance;
  }>();
  const [received, setReceived] = useState<Receipt>();
  const [checking, setChecking] = useState(false);
  const refreshing = useRef(false);
  const delta = difference(measure?.before, measure?.after);
  const login = useRef<Login | null>(null),
    account = useRef<Account | null>(null);
  const otp = useRef<{
    resolve: (s: string) => void;
    reject: () => void;
  } | null>(null);
  const pending = useRef(false),
    closed = useRef(false);
  const fields = Object.entries(selectedFields(rows));
  useEffect(() => {
    closed.current = false;
    return () => {
      closed.current = true;
      otp.current?.reject();
      otp.current = null;
      login.current = null;
      account.current = null;
    };
  }, []);
  useEffect(() => {
    if (!busy || (stage !== "ready" && stage !== "missing")) return;
    lock?.(true);
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = true;
    };
    window.addEventListener("beforeunload", warn);
    return () => {
      lock?.(false);
      window.removeEventListener("beforeunload", warn);
    };
  }, [busy, stage, lock]);
  async function run(
    message: string,
    failure: string,
    action: () => Promise<Stage>,
  ) {
    if (pending.current || refreshing.current || closed.current || sample)
      return;
    pending.current = true;
    permit(false);
    setBusy(message);
    setError("");
    try {
      const next = await action();
      if (!closed.current) setStage(next);
    } catch (error) {
      if (!closed.current) {
        setError(
          error instanceof VaultCreditRequired
            ? "Signed in to T3. This account needs more test credits to open the vault. Use the email linked to your T3 developer account. No document was sent."
            : failure,
        );
        setStage("stopped");
      }
    } finally {
      if (!closed.current) setBusy("");
      pending.current = false;
    }
  }
  async function refresh() {
    if (pending.current || refreshing.current || !account.current) return;
    refreshing.current = true;
    setChecking(true);
    try {
      setAvailable(await balance(account.current));
    } finally {
      refreshing.current = false;
      setChecking(false);
    }
  }
  function handshake() {
    void run(
      "Verifying T3 enclave…",
      "Could not verify the T3 testnet enclave. Nothing was sealed.",
      async () => {
        const session = await connect();
        if (!closed.current) login.current = session;
        return "email";
      },
    );
  }
  function signIn(email?: string) {
    void run(
      email
        ? "Requesting your code…"
        : "Confirm the sign-in message in your wallet…",
      "Sign-in or vault check failed. Use your active T3 developer account and check the vault configuration. No document was sent.",
      async () => {
        const v = await login.current!(
          !email
            ? { kind: "wallet" }
            : {
                kind: "email",
                email,
                getOtpCode: () =>
                  new Promise<string>((resolve, reject) => {
                    if (closed.current) return reject();
                    otp.current = { resolve, reject };
                    setBusy("");
                    setStage("otp");
                  }),
              },
        );
        if (closed.current) throw Error();
        login.current = null;
        account.current = v;
        const state = await inspect(v);
        setAvailable(await balance(v));
        return state;
      },
    );
  }
  function create() {
    if (!permission || stage !== "missing") return;
    void run(
      "Setting up your vault…",
      "Setup unconfirmed. Check your T3 account before trying again. Setup may have used credits. No document fields were sent.",
      async () => {
        await setup(account.current!, permission);
        setAvailable(await balance(account.current!));
        return "ready";
      },
    );
  }
  function send() {
    if (!permission || stage !== "ready") return;
    const body = submission(rows, type, permission, sample);
    void run(
      "Sealing selected fields…",
      "Storage not verified. If a reference appears below, check it in T3 before retrying. A charge may have occurred.",
      async () => {
        const v = account.current!;
        let before: Balance | undefined, after: Balance | undefined;
        let readAfter = false,
          attempted = false,
          verified = false;
        try {
          const receipt = await seal(v, body, async () => {
            before = await balance(v);
            if (closed.current) throw Error("Closed");
            setReference(body.request_id);
            setMeasure({ before });
            attempted = true;
          });
          setReceived(receipt);
          readAfter = true;
          after = await balance(v);
          setMeasure({ before, after });
          setBusy("Verifying the stored record…");
          verified = await verifyReceipt(v, body, receipt);
          if (!verified) throw Error("Receipt mismatch");
          return "done";
        } finally {
          if (attempted) {
            if (!readAfter && !closed.current) {
              // A lost response can still be billed. Never retry ingest.
              after = await balance(v);
              setMeasure({ before, after });
            }
            recordVault(verified, before, after);
          }
          account.current = null;
        }
      },
    );
  }
  const signing = stage === "email" || stage === "otp";
  const canExit =
    !busy || (!reference && stage !== "missing" && stage !== "ready");
  return (
    <section className="panel v-pane v-send">
      <div className="v-row">
        <h2>
          <span>03</span> {stage === "done" ? "Vault receipt" : "Seal to T3"}
        </h2>
        {canExit && !reference && stage !== "done" && (
          <button className="link" onClick={back}>
            <ArrowLeft />
            Review
          </button>
        )}
      </div>
      {stage === "done" ? (
        <>
          <div className="v-success">
            <CheckCircle2 size={40} />
            <h3>Stored in your vault</h3>
            <p>
              {fields.length} {fields.length === 1 ? "field" : "fields"} ·{" "}
              {documents[type]} · T3 testnet
            </p>
          </div>
          <p>
            Verified by T3 status · Reference, time, document type and field
            names match.
          </p>
          <p>Save this reference to check the receipt from your T3 account.</p>
        </>
      ) : (
        <>
          <p>
            {documents[type]} · {fields.length} selected
          </p>
          <dl>
            {fields.map(([k, f]) => (
              <div key={k}>
                <dt>{k}</dt>
                <dd>{f.value}</dd>
              </div>
            ))}
          </dl>
          <p>
            Only these fields, the document type, edit flags, time and a random
            reference are sealed. The photo and full OCR text stay here.
          </p>
          {stage === "review" && (
            <>
              <button className="primary" disabled={!!busy} onClick={handshake}>
                <ShieldCheck />
                Connect T3
              </button>
              <p>
                Checks the enclave first. Use the wallet or email linked to your
                T3 developer account. Account checks may use test credits. Setup
                and storage each require approval.
              </p>
            </>
          )}
          {signing && (
            <div className="v-auth">
              <p>
                <ShieldCheck size={18} /> T3 testnet enclave verified
              </p>
              {stage === "email" && (
                <>
                  <WalletNotice />
                  <button
                    className="primary"
                    disabled={!!busy}
                    onClick={() => signIn()}
                  >
                    Sign in with wallet
                  </button>
                  <a
                    target="_blank"
                    rel="noreferrer"
                    href="https://terminal3.io/products/agent-developer-kit"
                  >
                    Get a Terminal 3 developer account ↗
                  </a>
                </>
              )}
              <form
                key={stage}
                onSubmit={(e) => {
                  e.preventDefault();
                  const input = e.currentTarget.querySelector("input")!;
                  const value = input.value.trim();
                  if (!value || busy) return;
                  input.value = "";
                  if (stage === "email") signIn(value);
                  else if (otp.current) {
                    setBusy("Checking account and vault…");
                    otp.current.resolve(value);
                    otp.current = null;
                  }
                }}
              >
                <label>
                  {stage === "email"
                    ? "Developer email"
                    : "Code from Terminal 3"}
                  <input
                    required
                    disabled={!!busy}
                    type={stage === "email" ? "email" : "text"}
                    autoComplete={stage === "email" ? "email" : "one-time-code"}
                    maxLength={stage === "email" ? 254 : 16}
                  />
                </label>
                <button type="submit" className="primary" disabled={!!busy}>
                  {stage === "email" ? "Send sign-in code" : "Verify code"}
                </button>
              </form>
            </div>
          )}
          {(stage === "missing" || stage === "ready") && account.current && (
            <>
              <p>Personal testnet vault</p>
              <code>{account.current.name}</code>
              {!reference && (
                <div className="v-credit">
                  <span>Available test credits</span>
                  <strong aria-live="polite">
                    {checking
                      ? "Checking…"
                      : available
                        ? units(available.available)
                        : "Unavailable"}
                  </strong>
                  <button
                    className="link"
                    disabled={!!busy || checking}
                    onClick={refresh}
                  >
                    Refresh balance
                  </button>
                </div>
              )}
              {stage === "missing" ? (
                <div key="setup">
                  <label className="v-consent">
                    <input
                      type="checkbox"
                      checked={permission}
                      disabled={!!busy}
                      onChange={(e) => permit(e.target.checked)}
                    />
                    I agree to register the doc-intake contract and its private
                    maps under this DID. Setup costs about 1,100 T3 test
                    credits. No document is sent during setup.
                  </label>
                  <button
                    disabled={!permission || !!busy || checking}
                    className="primary"
                    onClick={create}
                  >
                    Set up my vault
                  </button>
                </div>
              ) : (
                <div key="seal">
                  <label className="v-consent">
                    <input
                      type="checkbox"
                      checked={permission}
                      disabled={!!busy}
                      onChange={(e) => permit(e.target.checked)}
                    />
                    I reviewed these fields and consent to storing them in this
                    vault. The account owner can read them. Storage and the
                    status check may use T3 test credits.
                  </label>
                  <button
                    disabled={!permission || !!busy || checking}
                    className="primary"
                    onClick={send}
                  >
                    <LockKeyhole />
                    Seal selected fields
                  </button>
                </div>
              )}
            </>
          )}
        </>
      )}
      {busy && <p role="status">{busy}</p>}
      {error && <p role="alert">{error}</p>}
      {measure && (
        <div className="v-credit">
          <span>Seal · test credits</span>
          <dl>
            <div>
              <dt>Before</dt>
              <dd>
                {measure.before
                  ? units(measure.before.available)
                  : "Unavailable"}
              </dd>
            </div>
            <div>
              <dt>After</dt>
              <dd>
                {measure.after
                  ? units(measure.after.available)
                  : busy && !received
                    ? "Checking…"
                    : "Unavailable"}
              </dd>
            </div>
            <div>
              <dt>Measured debit</dt>
              <dd>
                {delta.state === "measured"
                  ? units(delta.amount)
                  : delta.state === "unchanged"
                    ? "No change observed"
                    : "Unconfirmed"}
              </dd>
            </div>
          </dl>
          <p>
            Balance change during ingest only. Setup and the later status check
            are separate. Concurrent activity can affect this estimate.
          </p>
        </div>
      )}
      {received && (
        <p>
          Receipt time · {new Date(received.received_at * 1000).toUTCString()}
        </p>
      )}
      {reference && <code>{reference}</code>}
      {reference && !busy && (
        <a className="link" href="/analytics#vault">
          View this tab’s Vault analytics
        </a>
      )}
      {canExit && (stage === "done" || stage === "stopped") && (
        <button className="small" onClick={reset}>
          Clear &amp; finish
        </button>
      )}
    </section>
  );
}
