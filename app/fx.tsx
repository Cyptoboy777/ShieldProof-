"use client";
import { useEffect } from "react";

export function Logo() {
  return (
    <svg className="logo" viewBox="0 0 40 44" aria-hidden="true">
      <defs>
        <linearGradient id="logo-fill" x2="1" y2="1">
          <stop stopColor="#8affd9" />
          <stop offset="1" stopColor="#4bb8ff" />
        </linearGradient>
      </defs>
      <path className="shell" fill="none" stroke="url(#logo-fill)" strokeWidth="2.5"
        d="M20 2 37 9v12q-1 13-17 21Q4 34 3 21V9Z" />
      <rect x="11" y="15" width="18" height="4" rx="2" fill="url(#logo-fill)" />
      <rect x="11" y="23" width="12" height="4" rx="2" fill="url(#logo-fill)" />
      <circle cx="27" cy="25" r="2" fill="#8affd9" />
    </svg>
  );
}

export function Backdrop() {
  useEffect(() => {
    const move = (e: PointerEvent) => {
      const card = (e.target as Element).closest?.<HTMLElement>(".panel");
      if (!card) return;
      const box = card.getBoundingClientRect();
      card.style.setProperty("--x", e.clientX - box.left + "px");
      card.style.setProperty("--y", e.clientY - box.top + "px");
    };
    addEventListener("pointermove", move, { passive: true });
    return () => removeEventListener("pointermove", move);
  }, []);
  return (
    <div className="backdrop" aria-hidden="true">
      <i />
      <i />
      <i />
    </div>
  );
}

const rows = [
  ["maya@example.com", "[EMAIL]"],
  ["+91 98765 43210", "[PHONE]"],
  ["sk_live_9f3aQ2", "[API_KEY]"],
];

/** Decorative preview. All values are made up. */
export function LiveDemo() {
  return (
    <div className="demo" aria-hidden="true">
      <div className="demo-top">
        <span />
        <span />
        <span />
        <em>live mask preview</em>
      </div>
      {rows.map(([raw, safe], i) => (
        <div className="demo-row" key={safe} style={{ "--i": i } as React.CSSProperties}>
          <span className="raw">{raw}</span>
          <span className="safe">{safe}</span>
        </div>
      ))}
      <div className="beam" />
    </div>
  );
}

const kinds = [
  "Emails", "Phone numbers", "API keys", "JWTs", "Seed phrases", "Bank details",
  "Cards", "Aadhaar", "PAN", "SSN", "Salaries", "Addresses",
];

export function Marquee() {
  return (
    <div className="marquee" aria-hidden="true">
      <div>
        {[...kinds, ...kinds].map((kind, i) => (
          <span key={i}>{kind}</span>
        ))}
      </div>
    </div>
  );
}
