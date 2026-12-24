"use client";
import { useState, useEffect } from "react";
import {
  Copy,
  Download,
  Users,
  Coins,
  FileCheck2,
  ShieldCheck,
  ChartNoAxesColumn,
  Clock3,
} from "lucide-react";
import {
  blankVault,
  clearVault,
  vaultActivity,
  units,
} from "@/lib/vault/credits";
import { Header } from "../header";
import { empty, type Stats } from "@/lib/protocol";
import { skills } from "@/lib/skills";
import { auditCredits, snapshot, itemizedCredits } from "@/lib/review";
import { copy, tabStats, clearLocal, saveLocal } from "@/lib/browser";
import type { Kind } from "@/lib/shield";
const categories: [string, Kind[]][] = [
  ["Email", ["EMAIL"]],
  ["Phone", ["PHONE"]],
  ["API keys & secrets", ["API_KEY", "JWT", "SECRET", "SEED"]],
  ["Financial", ["BANK", "CARD", "SALARY"]],
  ["Personal & legal", ["NAME", "ADDRESS", "LEGAL", "AADHAAR", "PAN", "SSN"]],
];
const fmt = (n: number) =>
  n.toLocaleString("en-US", { maximumFractionDigits: 6 });
export default function Analytics() {
  const [vault, setVault] = useState(blankVault);
  const [live, setLive] = useState<Stats>();
  const [local, setLocal] = useState(empty());
  const [privateView, toggle] = useState(false);
  const [filter, setFilter] = useState("");
  const [percent, setPercent] = useState(false);
  const [receivedAt, setReceivedAt] = useState("");
  const [failed, fail] = useState(false);
  const [copied, msg] = useState("Copy public link");
  useEffect(() => {
    if (location.hash === "#vault") toggle(true);
    let closed = false,
      checking = false;
    async function refresh() {
      if (closed || checking || document.hidden) return;
      checking = true;
      setVault(vaultActivity());
      setLocal(tabStats());
      try {
        const r = await fetch("/api/analytics", {
          cache: "no-store",
          signal: AbortSignal.timeout(10000),
        });
        if (!r.ok) throw Error();
        const data: Stats = await r.json();
        if (!closed) {
          setLive(data);
          setReceivedAt(new Date().toISOString());
          fail(false);
        }
      } catch {
        if (!closed) fail(true);
      } finally {
        checking = false;
      }
    }
    document.addEventListener("visibilitychange", refresh);
    void refresh();
    const timer = setInterval(refresh, 15000);
    return () => {
      closed = true;
      document.removeEventListener("visibilitychange", refresh);
      clearInterval(timer);
    };
  }, []);
  const data = privateView ? local : live || empty();
  const itemized = itemizedCredits(data);
  const total = Object.values(data.counts).reduce((sum, n) => sum + n, 0);
  const recent = filter
    ? data.recent.filter((row) => row.skill === filter)
    : data.recent;
  const loading = !privateView && !live;
  const unavailable = !privateView && (loading || data.network === "local");
  const incomplete =
    data.meter === "unavailable" || data.measurementUnavailable;
  const canExport =
    !privateView &&
    !unavailable &&
    !failed &&
    !incomplete &&
    Boolean(receivedAt);
  return (
    <>
      <Header analytics>
        <button
          className="small"
          onClick={async () => {
            msg(
              (await copy(location.origin + "/analytics"))
                ? "Link copied"
                : "Copy URL manually",
            );
            setTimeout(() => msg("Copy public link"), 2500);
          }}
        >
          <Copy />
          {copied}
        </button>
      </Header>
      <main className="frame dashboard">
        <div className="hero">
          <div>
            <div className="eyebrow">
              <ChartNoAxesColumn />
              SHIELDPROOF
            </div>
            <h1>
              Analytics<span>.</span>
            </h1>
          </div>
          {!privateView && (
            <button
              className="small export-usage"
              disabled={!canExport}
              aria-label="Download public usage totals as JSON"
              onClick={() => {
                if (canExport)
                  saveLocal(
                    "shieldproof-usage.json",
                    JSON.stringify(
                      snapshot(data, location.origin, receivedAt),
                      null,
                      2,
                    ),
                    "application/json",
                  );
              }}
            >
              <Download /> Export JSON
            </button>
          )}
        </div>
        <div className="flex items-center justify-between gap-3 flex-wrap mb-5">
          <div className="flex gap-2">
            <button
              className="small"
              aria-pressed={!privateView}
              onClick={() => toggle(false)}
            >
              Public T3
            </button>
            <button
              className="small"
              aria-pressed={privateView}
              onClick={() => toggle(true)}
            >
              This tab ({local.docs})
            </button>
          </div>
          <small>
            {privateView
              ? "Private preview · Not shared"
              : failed
                ? "Refresh failed · Data may be stale"
                : !live
                  ? "Checking connection…"
                  : data.network === "local"
                    ? "Terminal 3 offline · Showing local mode"
                    : data.network + " · Updates every 15s"}
          </small>
        </div>
        {!privateView && !failed && data.ledgerSync?.state === "failed" && (
          <p role="status" className="ledger-note">
            Credit sync delayed. Showing saved totals.
          </p>
        )}
        {!privateView && incomplete && (
          <p className="ledger-note" role="status">
            Some credit records are unavailable. Showing partial totals.
          </p>
        )}
        <div className="metrics">
          {[Users, Coins, FileCheck2, ShieldCheck].map((Icon, i) => (
            <section key={i} className="panel box">
              <h2>
                <Icon />
                {
                  [
                    "Unique DIDs",
                    privateView ? "T3 credits" : "T3 audit credits",
                    privateView ? "Local audits" : "Audit receipts",
                    "Items masked",
                  ][i]
                }
              </h2>
              <strong>
                {unavailable || (privateView && i === 0)
                  ? "—"
                  : fmt([data.unique, auditCredits(data), data.docs, total][i])}
              </strong>
            </section>
          ))}
        </div>
        <section
          id="vault"
          className="meter-detail panel"
          aria-label="Personal Vault analytics"
        >
          <div>
            <b>Private Document Vault</b>
            <p>
              {privateView
                ? "This tab only · Personal T3 testnet · Excludes setup and verification."
                : "Personal seals are separate from public tenant totals. Choose This tab to view your activity."}
            </p>
          </div>
          {privateView && (
            <dl>
              <div>
                <dt>Verified seals</dt>
                <dd>{vault.confirmed}</dd>
              </div>
              <div>
                <dt>Unconfirmed</dt>
                <dd>{vault.unconfirmed}</dd>
              </div>
              <div>
                <dt>Measured seal debits</dt>
                <dd>
                  {vault.measured ? units(vault.units) : "—"} ({vault.measured}/
                  {vault.confirmed})
                </dd>
              </div>
            </dl>
          )}
          <a className="link" href="/?skill=vault#workspace">
            Open Vault
          </a>
        </section>
        {!privateView && !unavailable && (
          <section
            className="meter-detail panel"
            aria-label="T3 credit breakdown"
          >
            <div>
              <b>
                {data.meter === "ready"
                  ? "T3 scoring contract verified"
                  : "T3 credit sources"}
              </b>
              <p>
                {data.measuredCredits
                  ? fmt(data.measuredCredits) + " measured from balance changes"
                  : itemized === null
                    ? "Waiting for itemized charges"
                    : "Itemized charges"}
              </p>
            </div>
            <dl>
              <div>
                <dt>Total tracked</dt>
                <dd>{fmt(data.credits)}</dd>
              </div>
              <div>
                <dt>Ledger confirmed</dt>
                <dd>{itemized === null ? "Unconfirmed" : fmt(itemized)}</dd>
              </div>
              <div>
                <dt>Validation</dt>
                <dd>{fmt(data.charges.validation ?? 0)}</dd>
              </div>
              {data.charges.registration ? (
                <div>
                  <dt>Registration</dt>
                  <dd>{fmt(data.charges.registration)}</dd>
                </div>
              ) : null}
            </dl>
            <p className="credit-context">
              {data.ledgerSync?.diagnostic?.history === "more"
                ? "Checking earlier T3 history. "
                : data.ledgerSync?.diagnostic?.history === "stalled"
                  ? "T3 pagination stopped. History is incomplete. "
                  : data.ledgerSync?.reason === "no_activity"
                    ? "T3 returned no itemized entries. Measured credits come from balance changes. "
                    : itemized === null && data.ledgerSync?.state === "empty"
                      ? "No matching outgoing ShieldProof charges found. "
                      : null}
              {data.ledgerSync?.receiptCheck &&
                "Latest audit receipt check: " +
                  data.ledgerSync.receiptCheck +
                  ". "}
              Audit credits exclude setup and tests. Billed attempts can include
              unconfirmed receipts.
              {data.ledgerSync?.at && (
                <time dateTime={data.ledgerSync.at}>
                  {" "}
                  Ledger check{" "}
                  {data.ledgerSync.at.slice(0, 16).replace("T", " ")} UTC
                </time>
              )}
            </p>
          </section>
        )}
        <div className="split">
          <section className="panel box">
            <div className="analytics-tools">
              <h2>
                <ShieldCheck />
                Masked items
              </h2>
              <div role="group" aria-label="Show masked items as">
                <button
                  aria-pressed={!percent}
                  onClick={() => setPercent(false)}
                >
                  Count
                </button>
                <button aria-pressed={percent} onClick={() => setPercent(true)}>
                  Percent
                </button>
              </div>
            </div>
            {categories.map(([label, keys]) => {
              const n = keys.reduce((s, k) => s + (data.counts[k] || 0), 0);
              const share = total ? (100 * n) / total : 0;
              return (
                <div className="category" key={label}>
                  <div className="flex justify-between">
                    <span>{label}</span>
                    <b>
                      {unavailable
                        ? "—"
                        : percent
                          ? share.toLocaleString("en-US", {
                              maximumFractionDigits: 1,
                            }) + "%"
                          : fmt(n)}
                    </b>
                  </div>
                  <div className="track">
                    <div style={{ width: share + "%" }} />
                  </div>
                </div>
              );
            })}
          </section>
          <section className="panel box">
            <h2>
              <ChartNoAxesColumn />
              Skill usage
            </h2>
            <table>
              <thead>
                <tr>
                  <th>Skill</th>
                  <th>Audits</th>
                  <th>Credits</th>
                </tr>
              </thead>
              <tbody>
                {skills.map((s) => (
                  <tr key={s.id}>
                    <td>{s.name}</td>
                    <td>{unavailable ? "—" : data.bySkill[s.id] || 0}</td>
                    <td>{unavailable ? "—" : fmt(data.charges[s.id] || 0)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        </div>
        <section className="panel box">
          <div className="analytics-tools">
            <h2>
              <Clock3 />
              Recent audits
            </h2>
            <select
              aria-label="Filter recent audits by skill"
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
            >
              <option value="">All skills</option>
              {skills.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
            {privateView && (
              <button
                className="link"
                onClick={() => {
                  clearLocal();
                  clearVault();
                  setVault(blankVault());
                  setLocal(tabStats());
                }}
              >
                Clear tab history
              </button>
            )}
          </div>
          <table>
            <thead>
              <tr>
                <th>Time (UTC)</th>
                <th>Skill</th>
                <th>Masked</th>
              </tr>
            </thead>
            <tbody>
              {recent.map((row, i) => (
                <tr key={i}>
                  <td>
                    {new Date(row.at)
                      .toISOString()
                      .slice(0, 16)
                      .replace("T", " ")}
                  </td>
                  <td>{skills.find((s) => s.id === row.skill)?.name}</td>
                  <td>{row.total}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {!recent.length && (
            <p className="text-center">
              {loading
                ? failed
                  ? "Data unavailable"
                  : "Loading…"
                : filter && data.recent.length
                  ? "No recent audits for this skill."
                  : privateView
                    ? "Run an audit on your own document to see activity here."
                    : unavailable
                      ? "Public activity is unavailable."
                      : "No verified receipts yet."}
            </p>
          )}
        </section>
        <p className="legend">
          {privateView
            ? "Tab history excludes samples. Local checks use no T3 credits."
            : "Public totals exclude built-in samples. DIDs identify callers. The scanner reports mask counts."}
        </p>
      </main>
    </>
  );
}
