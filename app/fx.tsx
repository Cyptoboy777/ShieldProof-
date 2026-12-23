"use client";
import { useId, useState } from "react";
import { ShieldScene } from "./shield-scene";
import {
  ArrowRight,
  Check,
  Fingerprint,
  LockKeyhole,
  Pause,
  Play,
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
        d="M24 3 43 12v13q0 11-19 20Q5 36 5 25V12Z"
        fill="#112b25"
        stroke={`url(#${id})`}
        strokeWidth="2"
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
  const [paused, setPaused] = useState(false);
  return (
    <div className="demo" data-masked={masked}>
      <div className="scene-label">
        <span>
          <span className="dot" /> Interactive preview
        </span>
        <span>Sample data</span>
      </div>
      <ShieldScene masked={masked} paused={paused} />
      <div className="scene-controls">
        <span>Scroll to rotate</span>
        <div className="scene-progress" aria-hidden="true">
          <i />
        </div>
        <button
          className="motion-toggle"
          type="button"
          aria-pressed={paused}
          aria-label={paused ? "Resume 3D motion" : "Pause 3D motion"}
          onClick={() => setPaused((v) => !v)}
        >
          {paused ? <Play /> : <Pause />}
        </button>
      </div>
      <div className="demo-console">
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
          {rows.map(([raw, safe]) => (
            <div className="demo-row" key={safe}>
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
