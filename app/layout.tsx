import type { Metadata } from "next";
import "@fontsource-variable/geist";
import "@fontsource-variable/geist-mono";
import "@fontsource-variable/bricolage-grotesque";
import "./globals.css";
import "./motion.css";
import { Backdrop } from "./fx";
export const metadata: Metadata = {
  metadataBase: new URL("https://shieldproof-five.vercel.app"),
  title: "ShieldProof • Mask sensitive details before sharing with AI",
  openGraph: {
    title: "ShieldProof • Check before you paste",
    description:
      "Try a résumé, contract or code sample in your browser. No sign-in needed.",
    images: [
      {
        url: "/share-card",
        width: 1200,
        height: 630,
        alt: "ShieldProof masks an email address locally.",
      },
    ],
  },
  twitter: { card: "summary_large_image", images: ["/share-card"] },
  description:
    "Local document redaction, private audits and Terminal 3 usage receipts.",
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <Backdrop />
        {children}
      </body>
    </html>
  );
}
