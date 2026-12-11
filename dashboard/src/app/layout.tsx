import type { Metadata } from "next";
import Link from "next/link";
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
          <span className="badge warn">Prototype: made-up patients only</span>
        </header>
        <main className="page">{children}</main>
      </body>
    </html>
  );
}
