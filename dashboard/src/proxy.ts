import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

// Password-protects the doctor side when the dashboard is online. Set DASHBOARD_PASSWORD on the host;
// on your own computer (no password set) nothing changes. The patient app's API routes stay open,
// because the phone has no doctor password. Prototype only: swap for real doctor accounts later.
const PATIENT_API = [/^\/api\/patients(\/|$)/, /^\/api\/cases(\/|$)/, /^\/api\/intake\//];
const OPEN_PAGES = [/^\/privacy(\/|$)/];

function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export function proxy(request: NextRequest) {
  const password = process.env.DASHBOARD_PASSWORD;
  if (!password) return NextResponse.next();

  const path = request.nextUrl.pathname;
  if (request.method === "OPTIONS") return NextResponse.next();
  if (PATIENT_API.some((r) => r.test(path)) || OPEN_PAGES.some((r) => r.test(path))) return NextResponse.next();

  const header = request.headers.get("authorization") ?? "";
  if (header.startsWith("Basic ")) {
    try {
      const decoded = atob(header.slice(6));
      const given = decoded.slice(decoded.indexOf(":") + 1);
      if (timingSafeEqual(given, password)) return NextResponse.next();
    } catch {
      // fall through to the login prompt
    }
  }
  return new NextResponse("Doctor sign-in required", {
    status: 401,
    headers: { "WWW-Authenticate": 'Basic realm="Symptom Check doctor dashboard", charset="UTF-8"' },
  });
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
