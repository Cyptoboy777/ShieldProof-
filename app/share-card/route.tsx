import { ImageResponse } from "next/og";
export const dynamic = "force-static";
export function GET() {
  return new ImageResponse(
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        width: "100%",
        height: "100%",
        background: "linear-gradient(130deg, #090711 25%, #281e53)",
        color: "#f4f1ff",
        padding: "62px 78px",
        justifyContent: "space-between",
      }}
    >
      <div
        style={{
          display: "flex",
          alignItems: "center",
          fontWeight: 700,
          fontSize: 44,
          letterSpacing: -2,
        }}
      >
        <svg
          viewBox="0 0 40 40"
          width="55"
          height="55"
          style={{ marginRight: 14 }}
        >
          <path
            d="M20 1 37 7v13c0 9.5-7 16-17 19C10 36 3 29.5 3 20V7Z"
            fill="#7c5cff"
          />
          <path d="M8 9h24v5H8zM12 27h20v5H12z" fill="#f1efff" />
          <path d="M3 17h28v7H3z" fill="#d9ff3f" />
        </svg>
        Shield<span style={{ color: "#deff5e" }}>Proof</span>
      </div>
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          fontSize: 92,
          letterSpacing: -5,
          fontWeight: 700,
          lineHeight: 1.06,
        }}
      >
        <span>Share with AI.</span>
        <span style={{ color: "#deff5e" }}>Keep it private.</span>
      </div>
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          border: "2px solid #4c416e",
          borderRadius: 24,
          background: "#130f22",
          padding: "25px 36px",
          fontSize: 42,
        }}
      >
        <span>maya@example.com</span>
        <span style={{ color: "#ae9aff" }}>→</span>
        <span style={{ color: "#deff5e" }}>[SP:EMAIL:2]</span>
      </div>
      <div style={{ fontSize: 31, color: "#cbc4e5" }}>
        Mask sensitive details in your browser. Try a sample without signing in.
      </div>
    </div>,
    { width: 1200, height: 630 },
  );
}
