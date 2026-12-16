import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { accountForSession, cookieValue, SESSION_COOKIE, who } from "@/lib/accounts";
import { appendChained } from "@/lib/chainlog";
import { clientIp } from "@/lib/rateLimit";
import { hostingRegionProblem } from "@/lib/region";
import { readDb } from "@/lib/store";

// Locks in front of everything:
// 1. US-only: nothing runs if the host is outside the United States (region.ts).
// 2. The doctor side (every page and doctor API) needs a signed-in doctor or staff account with MFA
//    (accounts.ts). Staff accounts (founder, support) can't open patient records; only admins see the Team page
//    and the logs.
// 3. The patient API skips that sign-in, because the phone has none. Instead every patient route checks the
//    patient's own sign-in (src/lib/patientAuth.ts), so a patient only ever sees their own records.
// 4. Every page and record a doctor or staff member opens is written to the write-once access log.
const PATIENT_API = [/^\/api\/session$/, /^\/api\/patients\//, /^\/api\/cases(\/|$)/, /^\/api\/intake\//];
const OPEN_PAGES = [/^\/privacy(\/|$)/, /^\/terms(\/|$)/, /^\/login(\/|$)/, /^\/api\/staff\/(login|mfa|setup|logout)$/];
// Patient records and clinical actions: doctors only.
const CLINICAL = [/^\/$/, /^\/cases(\/|$)/, /^\/patients(\/|$)/, /^\/prescriptions(\/|$)/, /^\/labs(\/|$)/, /^\/api\/doctor\//, /^\/api\/labs\//, /^\/api\/changes$/, /^\/api\/reset$/];
const ADMIN = [/^\/team(\/|$)/, /^\/activity(\/|$)/, /^\/api\/staff\/accounts/];
// Not worth a line in the access log (the dashboard checks these every few seconds).
const QUIET = [/^\/api\/changes$/, /^\/api\/staff\/me$/];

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

// The same person opening the same page within a minute (page refreshes, live updates) is logged once.
const recent = new Map<string, number>();
function logAccess(entry: { who: string; accountId: string; method: string; path: string; ip: string }) {
  const key = `${entry.accountId} ${entry.method} ${entry.path}`;
  const now = Date.now();
  if (entry.method === "GET" && now - (recent.get(key) ?? 0) < 60_000) return;
  recent.set(key, now);
  if (recent.size > 5000) for (const [k, t] of recent) if (now - t > 60_000) recent.delete(k);
  const caseId = entry.path.match(/\/cases\/([^/]+)/)?.[1];
  const patientId = entry.path.match(/\/patients\/([^/]+)/)?.[1];
  void appendChained("access.log", {
    who: entry.who,
    what: entry.method === "GET" ? "opened a file" : `${entry.method} request`,
    path: entry.path,
    ...(caseId ? { caseId } : {}),
    ...(patientId ? { patientId } : {}),
    ip: entry.ip,
  });
}

const deny = (request: NextRequest, status: number, error: string, page: string) =>
  request.nextUrl.pathname.startsWith("/api/")
    ? NextResponse.json({ error, code: status === 401 ? "staff_sign_in_required" : "forbidden" }, { status })
    : NextResponse.redirect(new URL(page, request.url));

export async function proxy(request: NextRequest) {
  if (request.method === "OPTIONS") return withCors(new NextResponse(null, { status: 204 }), request);

  const region = hostingRegionProblem();
  if (region) return new NextResponse(region, { status: 503 });

  const path = request.nextUrl.pathname;
  if (PATIENT_API.some((r) => r.test(path)) || OPEN_PAGES.some((r) => r.test(path))) {
    return withCors(NextResponse.next(), request);
  }

  const db = await readDb();
  const account = accountForSession(db, cookieValue(request, SESSION_COOKIE));
  if (!account) {
    const next = path === "/" ? "" : `?next=${encodeURIComponent(path + request.nextUrl.search)}`;
    return deny(request, 401, "Please sign in again.", `/login${next}`);
  }
  if (account.role !== "doctor" && CLINICAL.some((r) => r.test(path))) {
    return deny(request, 403, "Patient records are for doctors only.", "/codes?denied=clinical");
  }
  if (!account.admin && ADMIN.some((r) => r.test(path))) {
    return deny(request, 403, "Only an admin can open this.", account.role === "doctor" ? "/" : "/codes");
  }
  // Pages are logged by the page itself when it really renders a patient record (logRecordView), because the
  // dashboard prefetches links in the background and the proxy can't tell a prefetch from a real visit.
  const isPage = !path.startsWith("/api/");
  if (!isPage && !QUIET.some((r) => r.test(path))) {
    logAccess({ who: who(account), accountId: account.id, method: request.method, path, ip: clientIp(request) });
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
