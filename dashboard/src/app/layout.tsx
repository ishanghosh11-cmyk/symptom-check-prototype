import type { Metadata } from "next";
import Link from "next/link";
import { LiveUpdates } from "@/components/LiveUpdates";
import "./globals.css";

export const metadata: Metadata = {
  title: "Doctor dashboard (prototype)",
  description: "Review AI-drafted cases and send approved results. Test data only.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en">
      <body>
        <header className="topbar">
          <Link href="/" className="brand">
            Doctor dashboard
          </Link>
          <Link href="/prescriptions" style={{ fontWeight: 600 }}>
            Prescriptions
          </Link>
          <Link href="/codes" style={{ fontWeight: 600 }}>
            Patient codes
          </Link>
          <Link href="/activity" style={{ fontWeight: 600 }}>
            Activity
          </Link>
          <span style={{ display: "flex", gap: 12, alignItems: "center", marginLeft: "auto" }}>
            <LiveUpdates />
            <span className="badge warn">Prototype: made-up patients only</span>
          </span>
        </header>
        <main className="page">{children}</main>
        <footer className="page muted" style={{ fontSize: 13 }}>
          <Link href="/privacy">Privacy Policy</Link> · <Link href="/terms">Terms, telehealth consent and AI notice</Link>
        </footer>
      </body>
    </html>
  );
}
