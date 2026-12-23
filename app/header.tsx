import Link from "next/link";
import { ChartNoAxesColumn, ScanLine, ShieldCheck } from "lucide-react";
export function Header({
  analytics = false,
  children,
}: {
  analytics?: boolean;
  children?: React.ReactNode;
}) {
  return (
    <header>
      <div className="frame flex items-center justify-between">
        <Link className="brand flex items-center gap-2" href="/">
          <ShieldCheck size={30} strokeWidth={2.3} />
          <span>
            Shield<span>Proof</span>
          </span>
        </Link>
        <nav className="flex gap-6">
          <Link aria-current={analytics ? undefined : "page"} href="/">
            <ScanLine />
            Scanner
          </Link>
          <Link aria-current={analytics ? "page" : undefined} href="/analytics">
            <ChartNoAxesColumn />
            Analytics
          </Link>
        </nav>
        {children}
      </div>
    </header>
  );
}
export function Seal() {
  return (
    <svg className="seal" viewBox="0 0 340 132" fill="none" aria-hidden="true">
      <defs>
        <pattern id="dot" width="11" height="11" patternUnits="userSpaceOnUse">
          <circle cx="1" cy="1" r=".75" fill="#63ebcb" opacity=".42" />
        </pattern>
        <linearGradient id="h" x2="0" y2="1">
          <stop stopColor="#62ffdc" stopOpacity=".4" />
          <stop offset="1" stopColor="#0a382f" stopOpacity=".15" />
        </linearGradient>
        <radialGradient id="b">
          <stop stopColor="white" />
          <stop offset="1" stopColor="black" />
        </radialGradient>
        <mask id="m">
          <ellipse cx="170" cy="66" rx="170" ry="95" fill="url(#b)" />
        </mask>
      </defs>
      <rect width="340" height="132" fill="url(#dot)" mask="url(#m)" />
      <g stroke="#59efcc" strokeWidth=".7">
        <circle cx="170" cy="66" r="57" opacity=".34" strokeDasharray="2 5" />
        <circle cx="170" cy="66" r="46" opacity=".23" />
        {[0, 1].map((i) => (
          <g key={i} transform={i ? "translate(340 0) scale(-1 1)" : ""}>
            <path
              opacity=".5"
              d="M40 65H130M65 38h28l13 13h33M58 95h30l16-16h31M101 18l12 12h14"
            />
            <g fill="#67fada">
              {[
                [40, 65],
                [65, 38],
                [58, 95],
                [101, 18],
                [113, 65],
              ].map(([x, y]) => (
                <circle key={x} cx={x} cy={y} r="1.6" />
              ))}
            </g>
          </g>
        ))}
        <path
          strokeWidth="1.4"
          fill="url(#h)"
          d="M170 27q12 9 32 11v26q-1 23-32 40-31-17-32-40V38q20-2 32-11Z"
        />
        <path
          opacity=".7"
          d="M170 34q11 7 26 9v21q-1 20-26 33-25-13-26-33V43q15-2 26-9Z"
        />
        <path
          d="m158 63 8 8 17-18"
          strokeWidth="4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </g>
    </svg>
  );
}
