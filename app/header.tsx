import { ChartNoAxesColumn, ScanLine } from "lucide-react";
import { Mark } from "./logo";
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
        <a className="brand flex items-center gap-2" href="/">
          <Mark />
          <span>
            Shield<span>Proof</span>
          </span>
        </a>
        <nav className="flex gap-6">
          <a
            aria-current={analytics ? undefined : "page"}
            href={analytics ? "/#workspace" : "#workspace"}
          >
            <ScanLine />
            Scanner
          </a>
          <a aria-current={analytics ? "page" : undefined} href="/analytics">
            <ChartNoAxesColumn />
            Analytics
          </a>
        </nav>
        {children}
      </div>
    </header>
  );
}
