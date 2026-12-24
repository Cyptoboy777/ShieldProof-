// ShieldProof marks. The shield is built from redaction bars; one bar is the
// highlighter strip that the scanner leaves behind.
export function Mark({ size = 34 }: { size?: number }) {
  return (
    <svg
      className="mark-logo"
      width={size}
      height={size}
      viewBox="0 0 40 40"
      aria-hidden="true"
    >
      <clipPath id="sp-shield">
        <path d="M20 1 37 7v13c0 9.500-7 16-17 19C10 36 3 29.500 3 20V7Z" />
      </clipPath>
      <g clipPath="url(#sp-shield)">
        <rect width="40" height="40" fill="#7c5cff" />
        <rect
          className="b1"
          x="8"
          y="9"
          width="24"
          height="5"
          rx="1"
          fill="#f1efff"
        />
        <rect
          className="b2"
          x="0"
          y="17"
          width="31"
          height="7"
          fill="#d9ff3f"
        />
        <rect
          className="b3"
          x="12"
          y="27"
          width="20"
          height="5"
          rx="1"
          fill="#f1efff"
        />
      </g>
    </svg>
  );
}
type P = { className?: string };
const base = {
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.6,
  strokeLinejoin: "round" as const,
  "aria-hidden": true,
};
export const ResumeGlyph = (p: P) => (
  <svg {...base} {...p}>
    <path d="M5 2.500h10l4 4v15H5z" />
    <circle cx="10" cy="9" r="2.200" />
    <path d="M8 14h8" />
    <path d="M8 17.500h8" strokeWidth="3" />
  </svg>
);
export const ContractGlyph = (p: P) => (
  <svg {...base} {...p}>
    <path d="M4 3h13v12M4 3v18h9" />
    <path d="M7.500 7.500h6M7.500 11h4" />
    <path d="m13 20 1-3.500 6-6 2.500 2.500-6 6z" />
  </svg>
);
export const SecretGlyph = (p: P) => (
  <svg {...base} {...p}>
    <path d="M7 4 2.500 12 7 20M17 4l4.500 8L17 20" />
    <circle cx="12" cy="10" r="2.500" />
    <path d="M12 12.500V18m0-2h2" />
  </svg>
);
