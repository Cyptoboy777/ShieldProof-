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
        background: "#100d26",
        color: "#f1efff",
        padding: "66px 76px",
        justifyContent: "space-between",
      }}
    >
      <div style={{ display: "flex", fontSize: 42 }}>
        Shield<span style={{ color: "#d9ff3f" }}>Proof</span>
      </div>
      <div style={{ fontSize: 82, letterSpacing: -4 }}>
        Check before you paste.
      </div>
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          border: "2px solid #3a3270",
          borderRadius: 24,
          background: "#191539",
          padding: "32px 44px",
          fontSize: 45,
        }}
      >
        <span>maya@example.com</span>
        <span style={{ color: "#a9a3d1" }}>→</span>
        <span style={{ color: "#d9ff3f" }}>[EMAIL]</span>
      </div>
      <div style={{ fontSize: 32, color: "#c9c5e8" }}>
        Mask sensitive details in résumés, contracts and code locally.
      </div>
    </div>,
    { width: 1200, height: 630 },
  );
}
