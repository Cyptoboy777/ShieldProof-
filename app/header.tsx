import Link from "next/link";
import { Mark } from "./logo";
import { ChartNoAxesColumn, ScanLine } from "lucide-react";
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
          <Mark />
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
