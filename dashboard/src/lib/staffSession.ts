// The signed-in doctor or staff member, for pages (server components). API routes use requireStaff(req).
import { cookies, headers } from "next/headers";
import { accountForSession, checkRole, SESSION_COOKIE, who, type Staff } from "./accounts";
import { appendChained } from "./chainlog";
import { readDb } from "./store";

export async function currentStaff(): Promise<Staff | null> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  const db = await readDb();
  const account = accountForSession(db, token);
  return account ? checkRole(db, account, {}) : null;
}

/** Access log line for a patient record someone actually opened (not a background prefetch). */
export async function logRecordView(what: string, ids: { caseId?: string; patientId?: string }): Promise<void> {
  const staff = await currentStaff();
  if (!staff) return;
  const h = await headers();
  const ip = h.get("x-real-ip")?.trim() || h.get("x-forwarded-for")?.split(",").at(-1)?.trim() || "unknown";
  await appendChained("access.log", { who: who(staff.account), what, ...ids, ip });
}
