import { Mark } from "../logo";
import { ArrowLeft, ShieldCheck } from "lucide-react";
import Scanner from "./scanner";
import "./vault.css";
export const metadata = {
  title: "Private Document Vault • ShieldProof",
  description:
    "Scan a photo on this device. Review individual fields before sealing them in your own Terminal 3 testnet vault.",
};
export default function VaultPage() {
  return (
    <>
      <header>
        <div className="frame flex items-center justify-between">
          <a href="/" className="brand flex items-center gap-2">
            <Mark />
            <span>
              Shield<span>Proof</span>
            </span>
          </a>
          <a href="/#workspace" className="small">
            <ArrowLeft /> Scanner
          </a>
        </div>
      </header>
      <main className="frame vault">
        <div className="v-kicker">
          <ShieldCheck size={18} /> ON-DEVICE OCR <i /> T3 TESTNET
        </div>
        <h1>
          Private Document <span>Vault</span>
        </h1>
        <p className="v-sub">
          Scan a photo here. Choose which fields to seal in your own Terminal 3
          vault.
        </p>
        <Scanner />
      </main>
    </>
  );
}
