import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { allow, clientIp, count } from "@/lib/rateLimit";

// Two locks in front of everything:
// 1. The doctor side (every page and doctor API) needs DASHBOARD_PASSWORD when it's set on the host. On your
//    own computer (no password set) nothing changes. Too many wrong passwords from one address get blocked.
// 2. The patient API skips the doctor password, because the phone has none. Instead every patient route
//    checks the patient's own sign-in (src/lib/patientAuth.ts), so a patient only ever sees their own records.
// Prototype only: swap the shared doctor password for real doctor accounts later.
const PATIENT_API = [/^\/api\/session$/, /^\/api\/patients\//, /^\/api\/cases(\/|$)/, /^\/api\/intake\//];
const OPEN_PAGES = [/^\/privacy(\/|$)/, /^\/terms(\/|$)/];

const WRONG_PASSWORD_LIMIT = 10;
const WRONG_PASSWORD_WINDOW = 15 * 60_000;

// Websites allowed to call the patient API from a browser (the phone app itself isn't a website and doesn't
// need this). Local addresses are for running the app in a browser on your own computer. Add others, comma
// separated, in ALLOWED_ORIGINS on the host. On your own computer (no DASHBOARD_PASSWORD) any address is allowed,
// so the iPad on your Wi-Fi keeps working; patient records still need the patient's sign-in either way.
const ALLOWED_ORIGINS = new Set([
  "http://localhost:8081",
  "http://localhost:19006",
  ...(process.env.ALLOWED_ORIGINS ?? "").split(",").map((s) => s.trim()).filter(Boolean),
]);

function corsHeaders(request: NextRequest): Record<string, string> {
  const origin = request.headers.get("origin");
  const allowed = !process.env.DASHBOARD_PASSWORD || ALLOWED_ORIGINS.has(origin ?? "");
  if (!origin || !allowed || !request.nextUrl.pathname.startsWith("/api/")) return {};
  return {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Methods": "GET,POST,PUT,DELETE,OPTIONS",
    "Access-Control-Allow-Headers": "content-type, authorization",
    Vary: "Origin",
  };
}

function withCors(res: NextResponse, request: NextRequest): NextResponse {
  for (const [k, v] of Object.entries(corsHeaders(request))) res.headers.set(k, v);
  return res;
}

function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export function proxy(request: NextRequest) {
  if (request.method === "OPTIONS") return withCors(new NextResponse(null, { status: 204 }), request);

  const path = request.nextUrl.pathname;
  const password = process.env.DASHBOARD_PASSWORD;
  if (!password || PATIENT_API.some((r) => r.test(path)) || OPEN_PAGES.some((r) => r.test(path))) {
    return withCors(NextResponse.next(), request);
  }

  const ip = clientIp(request);
  const key = `doctor-password:${ip}`;
  if (count(key, WRONG_PASSWORD_WINDOW) >= WRONG_PASSWORD_LIMIT) {
    return new NextResponse("Too many wrong passwords. Wait 15 minutes and try again.", { status: 429 });
  }

  const header = request.headers.get("authorization") ?? "";
  if (header.startsWith("Basic ")) {
    try {
      const decoded = atob(header.slice(6));
      const given = decoded.slice(decoded.indexOf(":") + 1);
      if (timingSafeEqual(given, password)) return NextResponse.next();
      allow(key, Infinity, WRONG_PASSWORD_WINDOW); // count the wrong password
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
