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
