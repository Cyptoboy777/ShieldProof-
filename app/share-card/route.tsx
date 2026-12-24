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
        background: "#090d11",
        color: "#edf2f6",
        padding: "66px 76px",
        justifyContent: "space-between",
      }}
    >
      <div style={{ display: "flex", fontSize: 42 }}>
        Shield<span style={{ color: "#dcff50" }}>Proof</span>
      </div>
      <div style={{ fontSize: 82, letterSpacing: -4 }}>
        Check before you paste.
      </div>
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          border: "2px solid #253039",
          borderRadius: 24,
          background: "#10191e",
          padding: "32px 44px",
          fontSize: 45,
        }}
      >
        <span>maya@example.com</span>
        <span style={{ color: "#95a4b0" }}>→</span>
        <span style={{ color: "#dcff50" }}>[EMAIL]</span>
      </div>
      <div style={{ fontSize: 32, color: "#b9c8d0" }}>
        Mask sensitive details in résumés, contracts and code locally.
      </div>
    </div>,
    { width: 1200, height: 630 },
  );
}
