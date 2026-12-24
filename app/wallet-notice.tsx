import { LockKeyhole } from "lucide-react";

export function WalletNotice() {
  return (
    <div className="wallet-notice">
      <LockKeyhole size={18} aria-hidden="true" />
      <div>
        <strong>Your private key stays in your wallet.</strong>
        <span>
          ShieldProof never asks for it or has access to it. Only sign the login
          message. Never share your recovery phrase.
        </span>
      </div>
    </div>
  );
}
