// Doctor and staff sign-in. Every person has their own account: a username, a password and a 6-digit code from
// an authenticator app (multi-factor sign-in, MFA). That way the audit log proves which doctor signed each
// result, and one leaked password is not enough to get in.
//
// How it works:
// - Passwords are stored only as scrypt hashes.
// - Authenticator codes are standard TOTP (RFC 6238, 30-second codes), so any authenticator app works: the
//   iPhone Passwords app, Google Authenticator, Microsoft Authenticator, 1Password...
// - After both steps, the browser gets a signed, HttpOnly session cookie that lasts SESSION_HOURS.
// - The very first account is made on /login with the setup key (the old DASHBOARD_PASSWORD on the host). After
//   that, only an admin can add accounts, on the Team page.
import { createHmac, randomBytes, scrypt as scryptCb, timingSafeEqual } from "crypto";
import { promisify } from "util";
import { CaseError } from "./cases";
import { newId, readDb } from "./store";
import type { Db, Doctor, StaffAccount } from "./types";

const scrypt = promisify(scryptCb) as (pw: string, salt: Buffer, len: number) => Promise<Buffer>;

export const SESSION_COOKIE = "sc_staff";
export const SESSION_HOURS = 12;
const TICKET_MINUTES = 10;
export const MIN_PASSWORD = 12;

// ---------- passwords ----------

export async function hashPassword(pw: string): Promise<string> {
  const salt = randomBytes(16);
  const key = await scrypt(pw, salt, 32);
  return `scrypt$${salt.toString("base64url")}$${key.toString("base64url")}`;
}

export async function checkPassword(pw: string, stored: string): Promise<boolean> {
  const [kind, salt, key] = stored.split("$");
  if (kind !== "scrypt" || !salt || !key) return false;
  const got = await scrypt(pw, Buffer.from(salt, "base64url"), 32);
  return same(got.toString("base64url"), key);
}

export function passwordProblem(pw: unknown): string | undefined {
  if (typeof pw !== "string" || pw.length < MIN_PASSWORD) return `Use at least ${MIN_PASSWORD} characters.`;
  if (pw.length > 200) return "That password is too long.";
  return undefined;
}

/** A temporary password an admin reads out to a new team member. They must change it at first sign-in. */
export function temporaryPassword(): string {
  const letters = "abcdefghjkmnpqrstuvwxyz23456789";
  const bytes = randomBytes(16);
  let out = "";
  for (let i = 0; i < 16; i++) out += letters[bytes[i] % letters.length];
  return out.match(/.{4}/g)!.join("-");
}

// ---------- authenticator codes (TOTP) ----------

const B32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

function base32(buf: Buffer): string {
  let bits = 0;
  let value = 0;
  let out = "";
  for (const b of buf) {
    value = (value << 8) | b;
    bits += 8;
    while (bits >= 5) {
      out += B32[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) out += B32[(value << (5 - bits)) & 31];
  return out;
}

function unbase32(s: string): Buffer {
  let bits = 0;
  let value = 0;
  const out: number[] = [];
  for (const ch of s.replace(/[\s=]/g, "").toUpperCase()) {
    const i = B32.indexOf(ch);
    if (i < 0) continue;
    value = (value << 5) | i;
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return Buffer.from(out);
}

export function newMfaSecret(): string {
  return base32(randomBytes(20));
}

function totp(secret: string, step: number): string {
  const msg = Buffer.alloc(8);
  msg.writeBigUInt64BE(BigInt(step));
  const h = createHmac("sha1", unbase32(secret)).update(msg).digest();
  const o = h[h.length - 1] & 15;
  const n = ((h[o] & 127) << 24) | (h[o + 1] << 16) | (h[o + 2] << 8) | h[o + 3];
  return String(n % 1_000_000).padStart(6, "0");
}

/** The time step the code matches (allowing 30 seconds of clock drift), or null. Never accepts a used step. */
export function matchMfaCode(secret: string, code: unknown, lastStep = -1, now = Date.now()): number | null {
  const given = typeof code === "string" ? code.replace(/\D/g, "") : "";
  if (given.length !== 6) return null;
  const step = Math.floor(now / 30_000);
  for (const s of [step, step - 1, step + 1]) {
    if (s > lastStep && same(totp(secret, s), given)) return s;
  }
  return null;
}

export function otpauthUri(account: Pick<StaffAccount, "username">, secret: string): string {
  const label = encodeURIComponent(`Symptom Check:${account.username}`);
  return `otpauth://totp/${label}?secret=${secret}&issuer=${encodeURIComponent("Symptom Check")}&algorithm=SHA1&digits=6&period=30`;
}

// ---------- signed tokens (session cookie and the short "password OK, now the code" ticket) ----------

function same(a: string, b: string): boolean {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

function sign(db: Db, purpose: string, a: StaffAccount, expires: number): string {
  return createHmac("sha256", db.authSecret ?? "")
    .update(`${purpose}|${a.id}|${a.sessionVersion}|${expires}`)
    .digest("base64url");
}

function issue(db: Db, purpose: string, a: StaffAccount, ms: number): string {
  const expires = Date.now() + ms;
  return `${a.id}.${a.sessionVersion}.${expires}.${sign(db, purpose, a, expires)}`;
}

function verify(db: Db, purpose: string, token: string | undefined | null): StaffAccount | null {
  if (!token) return null;
  const [id, ver, exp, sig] = token.split(".");
  const expires = Number(exp);
  if (!id || !sig || !Number.isFinite(expires) || expires < Date.now()) return null;
  const a = db.accounts?.find((x) => x.id === id);
  if (!a || a.disabledAt || String(a.sessionVersion) !== ver) return null;
  return same(sig, sign(db, purpose, a, expires)) ? a : null;
}

export const issueSession = (db: Db, a: StaffAccount) => issue(db, "session", a, SESSION_HOURS * 3600_000);
export const issueTicket = (db: Db, a: StaffAccount) => issue(db, "mfa-ticket", a, TICKET_MINUTES * 60_000);
export const accountForTicket = (db: Db, t: unknown) => verify(db, "mfa-ticket", typeof t === "string" ? t : null);
export function accountForSession(db: Db, token: string | undefined | null): StaffAccount | null {
  const a = verify(db, "session", token);
  return a && a.mfaEnabledAt && !a.mustChangePassword ? a : null;
}

export function cookieValue(req: Request, name = SESSION_COOKIE): string | undefined {
  const raw = req.headers.get("cookie") ?? "";
  for (const part of raw.split(";")) {
    const [k, ...v] = part.trim().split("=");
    if (k === name) return decodeURIComponent(v.join("="));
  }
  return undefined;
}

export function sessionCookie(req: Request, token: string | null): string {
  const https = new URL(req.url).protocol === "https:" || req.headers.get("x-forwarded-proto") === "https";
  const parts = [
    `${SESSION_COOKIE}=${token ? encodeURIComponent(token) : ""}`,
    "Path=/",
    "HttpOnly",
    "SameSite=Lax",
    `Max-Age=${token ? SESSION_HOURS * 3600 : 0}`,
  ];
  if (https) parts.push("Secure");
  return parts.join("; ");
}

// ---------- who is signed in ----------

export interface Staff {
  db: Db;
  account: StaffAccount;
  doctor?: Doctor; // set for doctor accounts
}

/** One line naming the person, for logs: `doctor "Dr. Lee" (dlee)`. */
export const who = (a: StaffAccount) => `${a.role}${a.admin ? " (admin)" : ""} "${a.name}" (${a.username})`;

/**
 * The signed-in doctor or staff member. Throws 401 if nobody is signed in, 403 if their role can't do this.
 * Clinical actions need a doctor account; account changes and the access log need an admin.
 */
export async function requireStaff(req: Request, need: { doctor?: boolean; admin?: boolean } = {}): Promise<Staff> {
  const db = await readDb();
  const account = accountForSession(db, cookieValue(req));
  if (!account) throw new CaseError("Please sign in again.", 401, "staff_sign_in_required");
  return checkRole(db, account, need);
}

export function checkRole(db: Db, account: StaffAccount, need: { doctor?: boolean; admin?: boolean }): Staff {
  const doctor = account.role === "doctor" ? db.doctors.find((d) => d.id === account.doctorId) : undefined;
  if (need.doctor && !doctor) throw new CaseError("Only a doctor account can do this.", 403, "doctor_only");
  if (need.admin && !account.admin) throw new CaseError("Only an admin can do this.", 403, "admin_only");
  return { db, account, doctor };
}

// ---------- making accounts ----------

export const normalUsername = (u: unknown) => (typeof u === "string" ? u.trim().toLowerCase() : "");

export function usernameProblem(db: Db, username: string): string | undefined {
  if (!/^[a-z0-9._-]{3,40}$/.test(username)) return "Usernames are 3 to 40 letters, numbers, dots, dashes or underscores.";
  if (db.accounts?.some((a) => a.username === username)) return "That username is taken.";
  return undefined;
}

/** Adds an account (and, for a doctor, the doctor record their signed results carry). Call inside updateDb. */
export function addAccount(
  db: Db,
  input: { username: string; name: string; role: StaffAccount["role"]; admin: boolean; credentials?: string; passwordHash: string; mustChangePassword: boolean; createdBy?: string },
): StaffAccount {
  const id = newId("acct");
  let doctorId: string | undefined;
  if (input.role === "doctor") {
    doctorId = `doc-${id.slice(5)}`;
    db.doctors.push({
      id: doctorId,
      name: input.name,
      credentials: input.credentials?.trim() || "MD (Texas license)",
      specialty: "general",
      licensedStates: ["TX"],
    });
  }
  const account: StaffAccount = {
    id,
    username: input.username,
    name: input.name,
    role: input.role,
    admin: input.admin,
    doctorId,
    passwordHash: input.passwordHash,
    mustChangePassword: input.mustChangePassword || undefined,
    sessionVersion: 1,
    createdAt: new Date().toISOString(),
    createdBy: input.createdBy,
  };
  db.accounts = [...(db.accounts ?? []), account];
  return account;
}
