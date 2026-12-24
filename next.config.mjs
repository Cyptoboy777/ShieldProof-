const dev = process.env.NODE_ENV === "development";
const csp = [
  "default-src 'self'",
  "base-uri 'none'",
  "object-src 'none'",
  "frame-ancestors 'none'",
  "form-action 'none'",
  "img-src 'self' data: blob:",
  "font-src 'self'",
  "script-src 'self' 'unsafe-inline'" + (dev ? " 'unsafe-eval'" : ""),
  "style-src 'self' 'unsafe-inline'",
  "worker-src 'self' blob:",
  "connect-src 'self'" + (dev ? " ws:" : ""),
].join("; ");
export default {
  poweredByHeader: false,
  devIndicators: false,
  serverExternalPackages: ["@terminal3/t3n-sdk", "@terminal3/t3n-client"],
  outputFileTracingIncludes: {
    "/api/**": ["./node_modules/@terminal3/t3n-sdk/dist/wasm/**/*"],
  },
  async redirects() {
    return [
      {
        source: "/",
        has: [{ type: "query", key: "skill", value: "private-document-vault" }],
        destination: "/?skill=vault#workspace",
        permanent: false,
      },
    ];
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "Content-Security-Policy", value: csp },
          { key: "Referrer-Policy", value: "no-referrer" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          {
            key: "Permissions-Policy",
            value: "camera=(), microphone=(), geolocation=()",
          },
        ],
      },
      ...["/", "/vault"].map((source) => ({
        source,
        headers: [
          {
            key: "Permissions-Policy",
            value: "camera=(self), microphone=(), geolocation=()",
          },
          {
            key: "Content-Security-Policy",
            value: csp.replace(
              "script-src 'self'",
              "script-src 'self' 'wasm-unsafe-eval'",
            ),
          },
          { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
        ],
      })),
      {
        source: "/vault-assets/:path*",
        headers: [
          {
            key: "Content-Security-Policy",
            value:
              "default-src 'none'; script-src 'self' 'wasm-unsafe-eval'; connect-src 'self'",
          },
        ],
      },
    ];
  },
};
