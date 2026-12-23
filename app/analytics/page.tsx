"use client";
import { useState, useEffect } from "react";
import {
  Copy,
  Users,
  Coins,
  FileCheck2,
  ShieldCheck,
  ChartNoAxesColumn,
  Clock3,
} from "lucide-react";
import { Header } from "../header";
import { empty, type Stats } from "@/lib/protocol";
import { skills } from "@/lib/skills";
import { copy, tabStats, clearLocal } from "@/lib/browser";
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
  const [live, setLive] = useState<Stats>();
  const [local, setLocal] = useState(empty());
  const [privateView, toggle] = useState(false);
  const [failed, fail] = useState(false);
  const [copied, msg] = useState("Copy public link");
  useEffect(() => {
    let closed = false;
    async function refresh() {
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
          fail(false);
        }
      } catch {
        if (!closed) fail(true);
      }
    }
    void refresh();
    const timer = setInterval(refresh, 15000);
    return () => {
      closed = true;
      clearInterval(timer);
    };
  }, []);
  const data = privateView ? local : live || empty();
  const total = Object.values(data.counts).reduce((sum, n) => sum + n, 0);
  const loading = !privateView && !live;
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
              TRACTION DASHBOARD
            </div>
            <h1>
              Analytics<span>.</span>
            </h1>
            <p>Usage across all three agent skills.</p>
          </div>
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
                    ? "Terminal 3 offline · No verified activity"
                    : data.network + " · Updates every 15s"}
          </small>
        </div>
        {!privateView && !failed && data.ledgerSync && (
          <p role="status" className="ledger-note">
            Ledger ·{" "}
            {
              {
                updated: "New charges saved",
                current: "Matched charges already synced",
                empty: data.ledgerSync.reason
                  ? {
                      no_activity:
                        data.ledgerSync.receiptCheck === "verified"
                          ? "Receipt verified. T3 returned no itemized charges."
                          : data.ledgerSync.receiptCheck === "missing"
                            ? "No usage entries. Check the configured tenant and network for the missing receipt."
                            : "No usage entries returned by T3",
                      no_charges: "T3 returned usage but no charges",
                      no_outbound: "No outgoing charges in T3 usage",
                      zero_fee: "T3 recorded zero cost for matching storage",
                      invalid_units:
                        "Storage amount or sequence needs verification",
                      different_map:
                        "Storage charges did not match the dedicated maps",
                      map_invocation:
                        "Map calls found without itemized storage charges",
                      invocation:
                        "No matching ShieldProof contract or storage charges",
                      other_fees:
                        "No attributable ShieldProof fees in T3 charges",
                    }[data.ledgerSync.reason]
                  : "No matching charges found",
                failed: "Sync failed, automatic retry scheduled",
              }[data.ledgerSync.state]
            }
            {" · "}
            {data.ledgerSync.at.slice(0, 16).replace("T", " ")} UTC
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
                    "T3 credits tracked",
                    "Documents protected",
                    "PII items blocked",
                  ][i]
                }
              </h2>
              <strong>
                {loading
                  ? "—"
                  : fmt([data.unique, data.credits, data.docs, total][i])}
              </strong>
            </section>
          ))}
        </div>
        {!privateView && !failed && data.meter && data.meter !== "inactive" && (
          <section
            className="meter-detail panel"
            aria-label="T3 credit breakdown"
          >
            <div>
              <b>
                {data.meter === "ready"
                  ? "T3 scoring contract verified"
                  : "T3 scoring contract inactive"}
              </b>
              <p>
                {data.measuredCredits
                  ? "Includes " +
                    fmt(data.measuredCredits) +
                    " measured from balance changes."
                  : "Itemized T3 charges only."}
              </p>
            </div>
            <dl>
              <div>
                <dt>Audits</dt>
                <dd>
                  {fmt(
                    skills.reduce(
                      (sum, s) => sum + (data.charges[s.id] ?? 0),
                      0,
                    ),
                  )}
                </dd>
              </div>
              <div>
                <dt>Test calls</dt>
                <dd>{fmt(data.charges.validation ?? 0)}</dd>
              </div>
              <div>
                <dt>Registration</dt>
                <dd>
                  {data.charges.registration
                    ? fmt(data.charges.registration)
                    : "Unreported"}
                </dd>
              </div>
            </dl>
          </section>
        )}
        <div className="split">
          <section className="panel box">
            <h2>
              <ShieldCheck />
              Masked items
            </h2>
            {categories.map(([label, keys]) => {
              const n = keys.reduce((s, k) => s + (data.counts[k] || 0), 0);
              return (
                <div className="category" key={label}>
                  <div className="flex justify-between">
                    <span>{label}</span>
                    <b>{fmt(n)}</b>
                  </div>
                  <div className="track">
                    <div
                      style={{ width: (total ? (100 * n) / total : 0) + "%" }}
                    />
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
                    <td>{data.bySkill[s.id] || 0}</td>
                    <td>{fmt(data.charges[s.id] || 0)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        </div>
        <section className="panel box">
          <div className="flex justify-between items-center">
            <h2>
              <Clock3 />
              Recent sessions
            </h2>
            {privateView && (
              <button
                className="link"
                onClick={() => {
                  clearLocal();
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
              {data.recent.map((row, i) => (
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
          {!data.recent.length && (
            <p className="text-center">
              {loading
                ? failed
                  ? "Data unavailable"
                  : "Loading…"
                : privateView
                  ? "Run an audit on your own document to see activity here."
                  : "No verified receipts yet."}
            </p>
          )}
        </section>
        <p className="legend">
          {privateView
            ? "Only audits from this tab are visible. Samples are excluded and local audits use zero T3 credits."
            : "One completed receipt counts as one protected document. Unique DIDs are verified callers, not a count of individuals. Mask counts are client-reported. T3 spending includes itemized charges for dedicated maps and the scoring contract. Where a category has no itemized charges, it uses observed testnet balance decreases during scoring with a single balance revision and unchanged reserves. These measurements are not itemized fees. Registration and tests are separate from audit usage. Test calls do not add documents or DIDs. The server checks for new charges about every 5 minutes while this page is open and daily on Vercel."}
        </p>
      </main>
    </>
  );
}
