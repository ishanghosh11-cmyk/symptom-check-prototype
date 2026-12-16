import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { StaffNav } from "@/components/StaffNav";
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
          <Suspense fallback={null}>
            <StaffNav />
          </Suspense>
          <span className="badge warn">Prototype: made-up patients only</span>
        </header>
        <main className="page">{children}</main>
        <footer className="page muted" style={{ fontSize: 13 }}>
          <Link href="/privacy">Privacy Policy</Link> · <Link href="/terms">Terms, telehealth consent and AI notice</Link>
        </footer>
      </body>
    </html>
  );
}
