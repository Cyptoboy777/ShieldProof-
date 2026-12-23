"use client";
import { useId, useState } from "react";
import { ShieldScene } from "./shield-scene";
import { skills } from "@/lib/skills";
import { shield } from "@/lib/shield";
import {
  Mail,
  Phone,
  Wallet,
  Building2,
  Hash,
  KeyRound,
  Database,
  Fingerprint,
  ScanLine,
  Pause,
  Play,
} from "lucide-react";

export function Logo({ className = "logo" }: { className?: string }) {
  const id = useId();
  return (
    <svg className={className} viewBox="0 0 48 48" aria-hidden="true">
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="1" y2="1">
          <stop stopColor="#b8ffde" />
          <stop offset="1" stopColor="#2cdeac" />
        </linearGradient>
      </defs>
      <path
        d="M24 2C19 5 12 8 5 9v13q0 14 19 24 19-10 19-24V9C36 8 29 5 24 2Z"
        fill={`url(#${id})`}
      />
      <path
        d="M14 23 21 30 34 16"
        stroke="#06241c"
        strokeWidth="4.4"
        fill="none"
      />
    </svg>
  );
}

export function Backdrop() {
  return <div className="backdrop" aria-hidden="true" />;
}

// The illustration receives a skill index only. No editor values enter the scene.
const glyphs = [
  [Mail, Phone, Wallet],
  [Building2, Hash, Wallet],
  [KeyRound, Database, Fingerprint],
];
const samples = skills.map((s, i) => {
  const scan = shield(s.sample);
  const fields = scan.parts
    .filter((p) => p.kind)
    .slice(i === 0 ? 1 : 0, i === 0 ? 4 : 3)
    .map((p, j) => ({
      label: p.text,
      value: scan.rehydrate(p.text),
      Icon: glyphs[i][j],
    }));
  scan.dispose();
  return fields;
});
export function LiveDemo({ selected }: { selected: number }) {
  const [masked, setMasked] = useState(true);
  const [paused, setPaused] = useState(false);
  return (
    <div className="demo" data-masked={masked} data-paused={paused}>
      <div className="stage">
        <ShieldScene masked={masked} paused={paused} />
        <div
          className="demo-rows"
          aria-live="polite"
          aria-label={skills[selected].name + " sample"}
        >
          {samples[selected].map(({ label, value, Icon }) => (
            <div key={label} className="demo-row">
              <Icon />
              <span key={masked ? label : value}>{masked ? label : value}</span>
            </div>
          ))}
        </div>
      </div>
      <div className="scene-controls">
        <div className="demo-tabs" role="group" aria-label="Sample preview">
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
            <ScanLine />
            After masking
          </button>
        </div>
        <button
          className="motion-toggle"
          type="button"
          aria-pressed={paused}
          aria-label={paused ? "Resume 3D motion" : "Pause 3D motion"}
          onClick={() => setPaused((p) => !p)}
        >
          {paused ? <Play /> : <Pause />}
        </button>
      </div>
    </div>
  );
}
