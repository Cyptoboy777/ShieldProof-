"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  Vault,
  Eye,
  EyeOff,
  Download,
  Upload,
  Copy,
  ChevronDown,
  ArrowRight,
  ShieldCheck,
  LockKeyhole,
  Trash2,
  FileText,
  Plug,
  Check,
  ScanLine,
  Sparkles,
  X,
  ArrowUpRight,
  RotateCcw,
} from "lucide-react";
import VaultScanner from "./vault/scanner";
import "./vault/vault.css";
import { WalletNotice } from "./wallet-notice";
import { signIn } from "@/lib/wallet-browser";
import { isExample, skills } from "@/lib/skills";
import { limit, shield, type Kind } from "@/lib/shield";
import { review } from "@/lib/review";
import { audit, extract, copy, logLocal, saveLocal } from "@/lib/browser";
import { Header } from "./header";
import { LiveDemo } from "./fx";
import { Lens } from "./lens";
import { Story } from "./story";
import { ResumeGlyph, ContractGlyph, SecretGlyph } from "./glyphs";
const icons = [ResumeGlyph, ContractGlyph, SecretGlyph];

export default function Home() {
  const [vaultMode,showVault]=useState(false);
  const [vaultLocked,lockVault]=useState(false);
  const [selected, select] = useState(0);
  const skill = skills[selected];
  const [text, setText] = useState(skill.sample);
  const sample = useMemo(() => isExample(text), [text]);
  const [blur, setBlur] = useState(false);
  const [terms, setTerms] = useState<string[]>([]);
  const [hasSelection, setHasSelection] = useState(false);
  const [busy, setBusy] = useState("");
  const [note, setNote] = useState("");
  const [report, setReport] = useState<
    Awaited<ReturnType<typeof audit>> & { status: string }
  >();
  const [origin, setOrigin] = useState("");
  const [connected, connect] = useState(false);
  const [config, configure] = useState<{
    enabled: boolean;
    receipts?: boolean;
    network: string;
  }>();
  const token = useRef("");
  const modal = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const upload = useRef<HTMLInputElement>(null);
  const result = useRef<HTMLDivElement>(null);
  const [sessionError, setError] = useState("");
  const [waiting, setWaiting] = useState(false);
  const [secret, setSecret] = useState("");
  const [api, showApi] = useState(false);
  const [highlight, setHighlight] = useState<Kind | undefined>();
  const output = useRef<HTMLDivElement>(null);
  const scan = useMemo(() => shield(text), [text]);
  const ready = !!text.trim();
  const reviewed = useMemo(() => review(scan, terms), [scan, terms]);
  function coverSelection() {
    const el = input.current;
    if (!el || busy) return;
    const term = text.slice(el.selectionStart, el.selectionEnd).trim();
    if (
      !term ||
      !reviewed.parts.some((p) => !p.kind && !p.manual && p.text.includes(term))
    ) {
      setNote("Select unmasked words in the original.");
      return;
    }
    if (terms.length >= 20) {
      setNote("Up to 20 manual selections per document.");
      return;
    }
    setTerms([...terms, term]);
    setHasSelection(false);
    setNote("Hidden in the output. Manual edits stay on this device.");
  }
  function openResult() {
    result.current?.scrollIntoView({
      block: "center",
      behavior: matchMedia("(prefers-reduced-motion: reduce)").matches
        ? "instant"
        : "smooth",
    });
    result.current?.focus({ preventScroll: true });
  }
  useEffect(() => {
    setOrigin(location.origin);
    const id = new URLSearchParams(location.search).get("skill");
    if(id==="vault") showVault(true);
    const index = skills.findIndex((s) => s.id === id);
    if (index > 0) {
      select(index);
      setText(skills[index].sample);
    }
    fetch("/api/session", { cache: "no-store" })
      .then((r) => r.json())
      .then(configure)
      .catch(() => configure({ enabled: false, network: "" }));
  }, []);
  useEffect(() => {
    if (note) {
      const timer = setTimeout(() => setNote(""), 4200);
      return () => clearTimeout(timer);
    }
  }, [note]);
  useEffect(() => {
    if (!connected || !token.current.startsWith("sp1.")) return;
    const timer = setTimeout(
      () => {
        token.current = "";
        connect(false);
        setNote("Wallet session expired. Sign in again to verify your DID.");
      },
      15 * 60 * 1000,
    );
    return () => clearTimeout(timer);
  }, [connected]);
  function edit(value: string, replace = false) {
    if (value.length > limit) {
      setNote("Limit exceeded. Paste up to 100,000 characters.");
      return;
    }
    if (sample || replace || !value.trim()) setTerms([]);
    if (sample && value !== text && !replace) setBlur(true);
    setHasSelection(false);
    setText(value);
    setHighlight(undefined);
    setReport(undefined);
    setNote("");
  }
  function clear() {
    edit("");
    setBlur(true);
    input.current?.focus();
  }
  async function openFile(file?: File) {
    if (!file) return;
    setBusy("Reading locally…");
    try {
      edit(await extract(file), true);
      document.getElementById("workspace")?.scrollIntoView();
      setBlur(true);
    } catch (e) {
      setNote(
        e instanceof Error && /^(Choose|No text|The document)/.test(e.message)
          ? e.message
          : "Could not read this file. Try an unlocked text PDF.",
      );
    } finally {
      setBusy("");
    }
  }
  async function copyValue(value: string, label: string) {
    setNote(
      (await copy(value))
        ? label
        : "Clipboard access blocked. Select the text to copy.",
    );
  }
  async function walletLogin() {
    if (waiting) return;
    setWaiting(true);
    setError("");
    try {
      token.current = await signIn();
      connect(true);
      setSecret("");
      setReport(undefined);
      modal.current?.close();
    } catch (e) {
      setError(
        e instanceof Error && e.message === "WALLET"
          ? "Open in a browser with an Ethereum wallet, or use an agent bearer."
          : "T3 sign-in was cancelled or timed out. Verify the network and database setup.",
      );
    } finally {
      setWaiting(false);
    }
  }
  async function verify() {
    if (/^(?:0x)?[a-f0-9]{64}$/i.test(secret.trim())) {
      setError("Use a short-lived OAuth bearer. Never paste a private key.");
      setSecret("");
      return;
    }
    if (waiting) return;
    setWaiting(true);
    setError("");
    try {
      const r = await fetch("/api/session", {
        method: "POST",
        headers: { Authorization: "Bearer " + secret.trim() },
        redirect: "error",
      });
      if (!r.ok || !(await r.json()).verified) throw Error();
      token.current = secret.trim();
      setReport(undefined);
      connect(true);
      setSecret("");
      modal.current?.close();
    } catch {
      setError("Verification failed. Check the OAuth token and T3 network.");
    } finally {
      setWaiting(false);
    }
  }
  async function run() {
    if (!ready || busy || report) return;
    if (metered && scan.total > 2000) {
      setNote(
        "T3 accepts up to 2,000 matches. Split the document or disconnect to run locally.",
      );
      return;
    }
    setBusy("Auditing…");
    try {
      const feedback = await audit(skill, scan);
      const body = {
        version: 1 as const,
        skill: skill.id,
        id: crypto.randomUUID(),
        counts: scan.counts,
      };
      let status = "";
      if (sample) status = "Sample only · Excluded from analytics";
      else if (!connected || !config?.receipts)
        status = logLocal(body)
          ? "Local session · Recorded in this tab only"
          : "Local session · Storage unavailable";
      else {
        try {
          const r = await fetch("/api/plugin/redact", {
            method: "POST",
            headers: {
              Authorization: "Bearer " + token.current,
              "Content-Type": "application/json",
            },
            body: JSON.stringify(body),
            redirect: "error",
            signal: AbortSignal.timeout(60000),
          });
          const receipt = await r.json();
          if (r.status === 401) {
            token.current = "";
            connect(false);
          }
          status =
            r.ok && receipt.recorded
              ? "T3 receipt saved · " +
                (receipt.replay
                  ? "Already recorded"
                  : receipt.balanceMeasured
                    ? `${receipt.measuredCredits} T3 credits measured`
                    : !receipt.synced
                      ? "Ledger sync pending"
                      : receipt.contractVerified
                        ? "Score verified"
                        : "Ledger checked")
              : receipt.error || "T3 receipt unconfirmed";
        } catch {
          status = "T3 receipt unconfirmed. Check analytics before retrying.";
        }
      }
      setReport({ ...feedback, status });
      requestAnimationFrame(openResult);
    } catch {
      setNote("Audit interrupted. Check Analytics before retrying a T3 audit.");
    } finally {
      setBusy("");
    }
  }
  const curl = `curl -fsSL "${origin}/api/plugin/redact?client=node" -o shieldproof.mjs
node shieldproof.mjs ${skill.id} "${origin}" < document.txt`;
  const skillLink = origin + "/?skill=" + skill.id;
  function focusCategory(kind: Kind) {
    if (kind === highlight) {
      setHighlight(undefined);
      return;
    }
    setHighlight(kind);
    const target = output.current?.querySelector<HTMLElement>(
      'mark[data-kind="' + kind + '"]',
    );
    if (target && output.current) {
      const box = output.current;
      const top =
        target.getBoundingClientRect().top -
        box.getBoundingClientRect().top +
        box.scrollTop -
        box.clientHeight / 3;
      box.scrollTo({
        top: Math.max(0, top),
        behavior: matchMedia("(prefers-reduced-motion: reduce)").matches
          ? "instant"
          : "smooth",
      });
    }
  }
  const metered = connected && config?.receipts && !sample;
  function openSession() {
    setError("");
    modal.current?.showModal();
  }
  function downloadCard() {
    if (!ready) return;
    const canvas = document.createElement("canvas");
    canvas.width = 1200;
    canvas.height = 630;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const mint = "#62efca";
    ctx.fillStyle = "#101021";
    ctx.fillRect(0, 0, 1200, 630);
    ctx.fillStyle = mint;
    ctx.fillRect(68, 63, 12, 36);
    ctx.fillStyle = "#ab9aff";
    ctx.fillRect(86, 63, 6, 26);
    function label(value: string, x: number, y: number, size: number, color = "#fafaff") {
      if (!ctx) return;
      ctx.font = "bold " + size + "px sans-serif";
      ctx.fillStyle = color;
      ctx.fillText(value, x, y);
    }
    label("ShieldProof", 110, 96, 38);
    label(sample ? "SAMPLE SCAN" : "LOCAL SCAN", 920, 92, 24, mint);
    label(skill.name, 68, 205, 60);
    label(scan.score + "/100", 68, 370, 99, mint);
    label(String(scan.total + reviewed.extra), 666, 370, 99, "#b9aaff");
    label("Privacy score before masking", 68, 430, 30);
    label("Items masked", 666, 430, 30);
    ctx.fillStyle = "#37374c";
    ctx.fillRect(68, 510, 1064, 2);
    label("Review the masked text before sharing.", 68, 573, 28, "#c2c2da");
    canvas.toBlob((png) => {
      if (!png) {
        window.alert("Could not create the card. Try again.");
        return;
      }
      const url = URL.createObjectURL(png);
      const link = document.createElement("a");
      link.download = "shieldproof-result.png";
      link.href = url;
      document.body.appendChild(link);
      try {
        link.click();
      } finally {
        link.remove();
        setTimeout(() => URL.revokeObjectURL(url), 60000);
      }
    }, "image/png");
  }

  const share =
    "https://twitter.com/intent/tweet?text=" +
    encodeURIComponent(
      `My ${sample ? "sample " : ""}privacy score before masking was ${scan.score}/100. Try ShieldProof’s ${skill.name} in your browser. @terminal3io #BuildAndScale ${skillLink}`,
    );
  return (
    <>
      <Header>
        {vaultMode ? <a className="session" href="#workspace">T3 Vault</a> : <button className="session" disabled={!!busy} onClick={openSession}>
          <span className="dot" />
          {connected
            ? "T3 verified"
            : config?.enabled && config.receipts
              ? "Connect T3"
              : "Local session"}
          <ChevronDown />
        </button>}
      </Header>
      <main className="frame">
        <section className="intro" aria-labelledby="intro-title">
          <div className="hero">
            <div className="intro-copy">
              <div className="eyebrow">
                <LockKeyhole /> On-device privacy
              </div>
              <h1 id="intro-title">
                Share with AI.
                <br />
                <span className="shine">Keep it private.</span>
              </h1>
              <p>
                Mask personal details in résumés, contracts and code before you
                paste them into AI.
              </p>
              <div className="hero-cta">
                <a className="primary" href="#workspace">
                  Open scanner <ArrowRight />
                </a>
                {vaultMode ? null : sample ? (
                  <button
                    className="hero-upload"
                    disabled={!!busy}
                    onClick={() => (report ? openResult() : void run())}
                  >
                    <Sparkles />{" "}
                    {report
                      ? "View sample"
                      : busy
                        ? "Checking…"
                        : "Audit sample"}
                  </button>
                ) : (
                  <button
                    className="hero-upload"
                    disabled={!!busy}
                    onClick={() => upload.current?.click()}
                  >
                    <Upload /> Upload file
                  </button>
                )}
              </div>
              <span className="hero-caption">
                <span className="dot" /> No sign-in needed
              </span>
            </div>
            <LiveDemo selected={selected} />
          </div>
        </section>
        <section className="lens-section" aria-labelledby="lens-title">
          <div>
            <h2 id="lens-title">See what gets hidden</h2>
            <p>
              Move the lens over this sample letter. Names, contacts, pay and
              keys turn into redaction bars.
            </p>
          </div>
          <Lens />
        </section>
        <section
          id="workspace"
          className="workspace-heading"
          aria-label="Scanner workspace"
        >
          <h2>Privacy scanner</h2>
          <button
            className="plugin"
            aria-expanded={api}
            onClick={() => showApi(!api)}
          >
            <Plug /> Plugin / API{" "}
            <ChevronDown className={api ? "rotate-180" : ""} />
          </button>
        </section>
        {api && (
          <section className="panel box mb-4">
            <div className="flex justify-between items-center gap-2">
              <strong>Local plugin · Node.js 22+</strong>
              <button
                className="small"
                onClick={() => copyValue(curl, "Commands copied")}
              >
                <Copy />
                Copy curl
              </button>
            </div>
            <pre>{curl}</pre>
            <p>
              Review the downloaded helper before use. It masks stdin on your
              device and posts category counts to{" "}
              <code>/api/plugin/redact</code>. Set SHIELD_T3_BEARER only for
              connected audits. Preview requests are excluded from public
              metrics.
            </p>
          </section>
        )}
        <div className="skillset" role="group" aria-label="Agent skill">
          {skills.map((s, i) => {
            const Icon = icons[i];
            return (
              <button
                key={s.id}
                aria-pressed={!vaultMode && i === selected}
                disabled={!!busy || vaultLocked}
                onClick={() => {
                  if (i === selected && !vaultMode) return;
                  showVault(false);
                  select(i);
                  history.replaceState(null, "", "/?skill=" + s.id);
                  if (sample) edit(s.sample, true);
                  setReport(undefined);
                }}
              >
                <span className="icon">
                  <Icon />
                </span>
                <span className="skillname">
                  <b>{s.name}</b>
                  <small>{s.description}</small>
                </span>
                <span className="radio">{!vaultMode && i === selected && <Check />}</span>
              </button>
            );
          })}
          <button
            type="button"
            className="vault-launch"
            disabled={!!busy}
            onClick={() => {
              if(vaultMode) return;
              showVault(true);
              history.replaceState(null,"","/?skill=vault#workspace");
            }}
            aria-label="Private Document Vault" aria-pressed={vaultMode}
          >
            <span className="icon">
              <Vault />
            </span>
            <span className="skillname">
              <b>Private Document Vault</b>
              <small>Camera &amp; image OCR</small>
            </span>
            <span className="radio">{vaultMode && <Check />}</span>
          </button>
        </div>
        {vaultMode && <section className="vault v-inline" aria-label="Personal document vault">
          <div className="v-kicker"><ShieldCheck size={18}/> ON-DEVICE OCR <i/> T3 TESTNET</div>
          <p className="v-sub">Review fields locally. Connect your personal T3 account to see its balance and seal selected fields.</p>
          <VaultScanner lock={lockVault}/>
        </section>}
        <div hidden={vaultMode}>
        <div className="toolbar flex items-center justify-between gap-2 flex-wrap">
          <div className="flex gap-3 items-center">
            <button
              className="small"
              disabled={!!busy}
              onClick={() => upload.current?.click()}
            >
              <Upload />
              Upload file
            </button>
            <input
              ref={upload}
              type="file"
              hidden
              accept=".txt,.md,.pdf"
              onChange={(e) => {
                void openFile(e.target.files?.[0]);
                e.target.value = "";
              }}
            />
            <small>TXT, MD, PDF · 5 MB</small>
          </div>
          <div className="flex gap-4 items-center">
            {sample ? (
              <button disabled={!!busy} className="link" onClick={clear}>
                <FileText />
                New document
              </button>
            ) : (
              <button
                className="link"
                disabled={!!busy}
                onClick={() => {
                  if (
                    !ready ||
                    confirm("Replace your current document with a sample?")
                  ) {
                    edit(skill.sample, true);
                    setBlur(false);
                  }
                }}
              >
                <RotateCcw />
                Try sample
              </button>
            )}
            {ready && !sample && (
              <button disabled={!!busy} className="link" onClick={clear}>
                <Trash2 />
                Clear
              </button>
            )}
          </div>
        </div>
        <div className="editors" data-busy={busy === "Auditing…"}>
          <section className="panel editor">
            <div className="bar">
              <h2>
                <FileText />
                Original{sample && <span className="tag">Sample</span>}
              </h2>
              <button
                className="link"
                aria-label={blur ? "Reveal original" : "Blur original"}
                onClick={() => setBlur(!blur)}
                aria-pressed={blur}
              >
                {blur ? (
                  <>
                    <EyeOff />
                    Blurred
                  </>
                ) : (
                  <>
                    <Eye />
                    Visible
                  </>
                )}
              </button>
            </div>
            <textarea
              ref={input}
              className={blur && ready ? "blurred" : ""}
              value={text}
              readOnly={!!busy}
              onSelect={(e) =>
                setHasSelection(
                  e.currentTarget.selectionEnd > e.currentTarget.selectionStart,
                )
              }
              onChange={(e) => edit(e.target.value)}
              onPaste={(e) => {
                if (sample && !busy) {
                  e.preventDefault();
                  edit(e.clipboardData.getData("text/plain"));
                }
              }}
              onFocus={(e) => {
                if (sample) e.target.select();
              }}
              aria-label="Original document"
              autoComplete="off"
              spellCheck={false}
              autoCapitalize="off"
              autoCorrect="off"
              data-gramm="false"
              placeholder="Paste your text here…"
            />
            <div className="bar foot">
              {hasSelection && !blur ? (
                <button
                  className="link"
                  disabled={!!busy}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={coverSelection}
                >
                  <EyeOff /> Mask selection
                </button>
              ) : (
                <span title="Your original stays on this device">
                  <LockKeyhole />{" "}
                  {ready && !blur ? "Select text to mask" : "On device"}
                </span>
              )}
              <span>{text.length.toLocaleString("en-US")} characters</span>
            </div>
          </section>
          <span className="forward">
            <ArrowRight />
          </span>
          <section className="panel editor output">
            <div className="bar">
              <h2>
                <ShieldCheck />
                Masked output
              </h2>
              <div className="review-controls">
                <button
                  className="link"
                  aria-label="Download masked text"
                  title="Download masked text"
                  disabled={!ready}
                  onClick={() =>
                    saveLocal("shieldproof-masked.txt", reviewed.redacted)
                  }
                >
                  <Download />
                </button>
                <button
                  className="link"
                  disabled={!ready}
                  onClick={() =>
                    copyValue(reviewed.redacted, "Redacted text copied")
                  }
                >
                  <Copy />
                  Copy
                </button>
              </div>
            </div>
            <div
              className="document"
              ref={output}
              tabIndex={0}
              aria-label="Redacted output"
              data-highlight={highlight || ""}
            >
              {ready ? (
                reviewed.parts.map((p, i) =>
                  p.manual ? (
                    <mark className="manual" key={i}>
                      {p.text}
                    </mark>
                  ) : p.kind ? (
                    <mark
                      key={i}
                      title={p.kind}
                      data-kind={p.kind}
                      data-selected={p.kind === highlight}
                    >
                      {p.text}
                    </mark>
                  ) : (
                    p.text
                  ),
                )
              ) : (
                <small>Redacted text will appear here as you type.</small>
              )}
            </div>
            <div className="bar foot">
              <span>
                <ScanLine />
                {scan.total + reviewed.extra}{" "}
                {scan.total + reviewed.extra === 1 ? "item" : "items"} masked
              </span>
              {terms.length ? (
                <button
                  className="link"
                  onClick={() => setTerms((ts) => ts.slice(0, -1))}
                  aria-label="Undo last manual mask"
                >
                  <RotateCcw />
                  Undo mask
                </button>
              ) : (
                <span>Review before sharing</span>
              )}
            </div>
          </section>
        </div>
        <div className="scan-widgets" aria-label="Current scan overview">
          <div className="scan-widget">
            <span>
              <ScanLine /> Sensitive matches
            </span>
            <strong>{ready ? scan.total : "–"}</strong>
            <small>Detected in this document</small>
          </div>
          <div className="scan-widget">
            <span>
              <ShieldCheck /> Categories
            </span>
            <strong>{ready ? Object.keys(scan.counts).length : "–"}</strong>
            <small>Types of detected data</small>
          </div>
          <div className="scan-widget scan-category">
            <span>
              <LockKeyhole /> Current detections
            </span>
            <div className="widget-chips">
              {Object.entries(scan.counts)
                .filter(([, n]) => n > 0)
                .map(([key, n]) => (
                  <button
                    key={key}
                    type="button"
                    aria-pressed={highlight === key}
                    onClick={() => focusCategory(key as Kind)}
                    title={"Highlight " + key + " in masked output"}
                  >
                    {key} <b>{n}</b>
                  </button>
                ))}
              {!scan.total && (
                <small>
                  {ready
                    ? "No matches found. Review manually."
                    : "Add a document to begin."}
                </small>
              )}
            </div>
          </div>
        </div>
        {metered && ready && !report && (
          <p className="meter-notice">
            <LockKeyhole />
            T3 {config?.network} receives the skill, receipt ID and automatic
            counts. Credits may apply.
          </p>
        )}
        <div className="actions panel">
          <div className="score">
            <svg viewBox="0 0 52 52" aria-hidden="true">
              <circle cx="26" cy="26" r="22" />
              <circle
                cx="26"
                cy="26"
                r="22"
                pathLength="100"
                strokeDasharray={`${ready ? scan.score : 0} 100`}
              />
            </svg>
            <b>{ready ? scan.score : "–"}</b>
          </div>
          <div className="grow">
            <b>Privacy score</b>
            <small>Before masking · out of 100</small>
          </div>
          <a
            className="small"
            aria-disabled={!ready}
            href={ready ? share : undefined}
            target="_blank"
            rel="noopener noreferrer"
            aria-label="Share privacy score on X"
          >
            <svg viewBox="0 0 24 24" fill="currentColor">
              <path d="M2 2h6.3l5.1 7.1L19.6 2H22l-7.5 8.6L22.7 22h-6.4l-5.5-7.7L4 22H1.5l8.2-9.2L2 2Zm3.4 1.7 11.8 16.6h2L7.4 3.7Z" />
            </svg>
            Share score
          </a>
          <button className="small" disabled={!ready} onClick={downloadCard}>
            <Download /> Download card
          </button>
          <button
            className="primary"
            disabled={!ready || !!busy || !!report}
            onClick={run}
          >
            {report ? <Check /> : <Sparkles />}
            {busy ||
              (report
                ? "Audit complete"
                : metered
                  ? "Run T3 audit"
                  : "Run audit")}
          </button>
        </div>
        {report && (
          <section
            className="panel box audit-result mt-4"
            ref={result}
            tabIndex={-1}
            aria-label="Audit results"
            aria-live="polite"
          >
            <div className="flex items-center justify-between flex-wrap gap-2">
              <h2>
                <ShieldCheck />
                {skill.name} audit
              </h2>
              <small>
                {report.extra ? "On-device AI + checks" : "Local checks"}
              </small>
            </div>
            <div className="chips">
              {Object.entries(scan.counts).map(([k, n]) => (
                <span key={k}>
                  {k} × {n}
                </span>
              ))}
            </div>
            <ul>
              {report.findings.map((f) => (
                <li key={f}>{f}</li>
              ))}
            </ul>
            {report.extra && <p className="advice">{report.extra}</p>}
            <small>{report.status}</small>
            <div className="flex flex-wrap gap-4 mt-4 items-center">
              {sample ? (
                <button
                  className="primary"
                  onClick={() => {
                    clear();
                    input.current?.scrollIntoView({ block: "center" });
                  }}
                >
                  Try your own {["résumé", "contract", "code"][selected]}{" "}
                  <ArrowUpRight />
                </button>
              ) : !connected && config?.enabled && config.receipts ? (
                <button className="primary" onClick={openSession}>
                  Connect for a T3 receipt <ArrowUpRight />
                </button>
              ) : null}
              <a className="link" href="#workspace">
                <ScanLine />
                Review text
              </a>
              <button
                className="link"
                onClick={() =>
                  copyValue(
                    skillLink + "#workspace",
                    "Sample link copied · No document included",
                  )
                }
              >
                <Copy />
                Copy sample link
              </button>
            </div>
          </section>
        )}
        </div>
        <Story />
        <footer>
          <LockKeyhole />
          {vaultMode ? "Only approved fields are sealed in your personal T3 vault." : connected && config?.receipts && !sample
            ? "T3 receives only counts, skill and receipt ID. Credits may apply."
            : "Your document stays in this browser."}{" "}
          Detection can miss sensitive text.
        </footer>
        {note && (
          <div className="toast" role="status">
            {note}
          </div>
        )}
      </main>
      <dialog
        aria-label="Privacy session"
        onCancel={(e) => {
          if (waiting) e.preventDefault();
        }}
        ref={modal}
        className="panel box"
        onClose={() => setSecret("")}
      >
        <div className="flex justify-between items-center">
          <h2>
            <LockKeyhole />
            Privacy session
          </h2>
          <button
            className="link"
            aria-label="Close"
            disabled={waiting}
            onClick={() => modal.current?.close()}
          >
            <X />
          </button>
        </div>
        <p>
          Local scans stay in this tab. Connecting verifies your DID through
          Terminal 3.{" "}
          {config?.receipts
            ? "Choose Run T3 audit to send counts, skill and receipt ID. Credits may apply. Your document stays on this device."
            : config?.enabled
              ? "Identity verification only. This deployment does not yet issue tenant receipts. Audits stay in this tab."
              : ""}
        </p>
        {connected ? (
          <button
            className="small"
            onClick={() => {
              if (token.current.startsWith("sp1."))
                void fetch("/api/session/wallet", {
                  method: "DELETE",
                  headers: { Authorization: "Bearer " + token.current },
                  redirect: "error",
                }).catch(() => {});
              connect(false);
              token.current = "";
              modal.current?.close();
            }}
          >
            Disconnect Terminal 3
          </button>
        ) : config?.enabled ? (
          <>
            <WalletNotice />
            <button
              className="primary"
              disabled={waiting}
              onClick={walletLogin}
            >
              {waiting ? "Verifying…" : "Sign in with wallet"} <ArrowUpRight />
            </button>
            <p>
              T3 {config.network} · 15-minute session. No funds are transferred
              and no token approvals are requested.
            </p>
            {sessionError && <p role="alert">{sessionError}</p>}
            <details>
              <summary>Agent access with OAuth</summary>
              <label>
                Short-lived T3 OAuth bearer · {config.network}
                <input
                  type="password"
                  autoComplete="off"
                  maxLength={8192}
                  value={secret}
                  disabled={waiting}
                  onChange={(e) => setSecret(e.target.value)}
                />
              </label>
              <small>
                Never enter a wallet key or tenant API key. This token goes to
                this server and T3 for verification.
              </small>
              <button
                className="primary mt-4"
                disabled={!secret.trim() || waiting}
                onClick={verify}
              >
                {waiting ? "Verifying…" : "Verify DID"}
                <ArrowUpRight />
              </button>
            </details>
          </>
        ) : (
          <small>Local mode · T3 receipts unavailable.</small>
        )}
      </dialog>
    </>
  );
}
