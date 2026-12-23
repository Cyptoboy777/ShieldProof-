"use client";
import { useId, useState } from "react";
import {
  ArrowRight,
  Check,
  Fingerprint,
  LockKeyhole,
  ScanLine,
  ShieldCheck,
} from "lucide-react";

export function Logo({ className = "logo" }: { className?: string }) {
  const id = useId();
  return (
    <svg className={className} viewBox="0 0 48 48" aria-hidden="true">
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="1" y2="1">
          <stop stopColor="#e5ffbe" />
          <stop offset="1" stopColor="#56e5bd" />
        </linearGradient>
      </defs>
      <path
        d="M24 2 44 13v14L24 46 4 27V13Z"
        fill="#142a26"
        stroke={`url(#${id})`}
        strokeWidth="1.7"
      />
      <path d="M14 16h20v5H14zm0 8h12v5H14z" fill={`url(#${id})`} />
      <path
        d="m28 28 3 3 5-6"
        stroke="#e5ffbe"
        strokeWidth="2.2"
        fill="none"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function Backdrop() {
  return (
    <div className="backdrop" aria-hidden="true">
      <i />
      <i />
    </div>
  );
}

const rows = [
  ["maya@example.com", "[EMAIL]"],
  ["+91 98765 43210", "[PHONE]"],
  ["sk_demo_123456", "[API_KEY]"],
];

/** Interactive illustration using only fictional, hard-coded data. */
export function LiveDemo() {
  const [masked, setMasked] = useState(true);
  return (
    <div
      className="demo"
      onPointerMove={(e) => {
        if (e.pointerType !== "mouse") return;
        const rect = e.currentTarget.getBoundingClientRect();
        e.currentTarget.style.setProperty(
          "--rx",
          `${(0.5 - (e.clientY - rect.top) / rect.height) * 8}deg`,
        );
        e.currentTarget.style.setProperty(
          "--ry",
          `${((e.clientX - rect.left) / rect.width - 0.5) * 8}deg`,
        );
      }}
      onPointerLeave={(e) => {
        e.currentTarget.style.setProperty("--rx", "0deg");
        e.currentTarget.style.setProperty("--ry", "0deg");
      }}
    >
      <div className="radar-scene" aria-hidden="true">
        <div className="radar-ring ring-1" />
        <div className="radar-ring ring-2" />
        <div className="radar-ring ring-3" />
        <div className="radar-sweep" />
        <div className="radar-cross" />
        <div className="radar-orbit">
          <i />
        </div>
        <div className="radar-core">
          <Logo className="radar-logo" />
        </div>
        <span className="radar-label radar-top">01 / INPUT</span>
        <span className="radar-label radar-bottom">02 / FILTER</span>
        <span className="radar-ping" />
      </div>
      <div className="demo-console">
        <div className="demo-top">
          <span className="demo-status">
            <span className="dot" /> SANDBOX MODE
          </span>
          <span>FICTIONAL DATA</span>
        </div>
        <div className="demo-tabs" role="group" aria-label="Illustration view">
          <button
            type="button"
            aria-pressed={!masked}
            onClick={() => setMasked(false)}
          >
            Before
          </button>
          <button
            type="button"
            aria-pressed={masked}
            onClick={() => setMasked(true)}
          >
            <ScanLine /> After masking
          </button>
        </div>
        <div className="demo-rows" aria-live="polite">
          {rows.map(([raw, safe], i) => (
            <div className="demo-row" key={safe}>
              <span className="index">0{i + 1}</span>
              <span
                key={masked ? safe : raw}
                className={masked ? "safe" : "raw"}
              >
                {masked ? safe : raw}
              </span>
              {masked ? <Check /> : <ArrowRight />}
            </div>
          ))}
        </div>
        <div className="demo-foot">
          <ShieldCheck />{" "}
          <span>
            {masked ? "3 sensitive fields hidden" : "3 example fields exposed"}
          </span>
          <span className="demo-live">PREVIEW</span>
        </div>
      </div>
    </div>
  );
}

export function Marquee() {
  return (
    <div className="trust-rail" aria-label="Privacy features">
      <span>
        <LockKeyhole /> On-device scanning
      </span>
      <span>
        <ScanLine /> Live redaction
      </span>
      <span>
        <Fingerprint /> Optional T3 identity
      </span>
      <span>
        <ShieldCheck /> No sign-in for samples
      </span>
    </div>
  );
}
