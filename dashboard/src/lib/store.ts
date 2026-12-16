// Tiny JSON-file store for the prototype. Swap for a HIPAA-eligible database (with a BAA) before any real patient data.
import { randomBytes, randomInt } from "crypto";
import { promises as fs } from "fs";
import path from "path";
import { seedDb } from "./seed";
import type { Db } from "./types";

// DATA_DIR lets the online host keep the data on a disk that survives restarts and redeploys.
const DB_PATH = path.join(process.env.DATA_DIR || path.join(process.cwd(), ".data"), "db.json");

let writeChain: Promise<unknown> = Promise.resolve();

export async function readDb(): Promise<Db> {
  let raw: string;
  try {
    raw = await fs.readFile(DB_PATH, "utf8");
  } catch (err) {
    // Only a missing file means "first start". Any other problem must never replace real data with test data.
    if ((err as NodeJS.ErrnoException).code !== "ENOENT") throw err;
    const db = seedDb();
    ensureSecrets(db);
    await writeDb(db);
    return db;
  }
  const db = JSON.parse(raw) as Db;
  // Data saved before patient codes existed gets them the first time it's read.
  if (ensureSecrets(db)) await writeDb(db);
  return db;
}

// No 0/O or 1/I/L, so codes are easy to read out loud and type.
const CODE_LETTERS = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";

/** A new private patient code, like "K7QX-3MPA". About a trillion possibilities, picked at random. */
export function newAccessCode(): string {
  let out = "";
  for (let i = 0; i < 8; i++) out += CODE_LETTERS[randomInt(CODE_LETTERS.length)];
  return `${out.slice(0, 4)}-${out.slice(4)}`;
}

/** Gives every patient a code and the data a signing key, if missing. Returns true if anything changed. */
function ensureSecrets(db: Db): boolean {
  let changed = false;
  if (!db.authSecret) {
    db.authSecret = randomBytes(32).toString("hex");
    changed = true;
  }
  for (const p of db.patients) {
    if (!p.accessCode) {
      p.accessCode = newAccessCode();
      changed = true;
    }
  }
  return changed;
}

// Texas SB 1188 (Health & Safety Code § 183.004) keeps credit scores and voter registration information out of a
// patient's health record. No screen asks for them, and this check refuses to save data that has such a field,
// wherever it came from (an import, a new form, a future integration).
export const FORBIDDEN_FIELD = /credit|voter|voting|ballot/i;

function forbiddenFieldIn(value: unknown, at = "data"): string | undefined {
  if (Array.isArray(value)) {
    for (let i = 0; i < value.length; i++) {
      const hit = forbiddenFieldIn(value[i], `${at}[${i}]`);
      if (hit) return hit;
    }
  } else if (value && typeof value === "object") {
    for (const [k, v] of Object.entries(value)) {
      if (FORBIDDEN_FIELD.test(k)) return `${at}.${k}`;
      const hit = forbiddenFieldIn(v, `${at}.${k}`);
      if (hit) return hit;
    }
  }
  return undefined;
}

async function writeDb(db: Db): Promise<void> {
  const bad = forbiddenFieldIn({ patients: db.patients, cases: db.cases });
  if (bad) throw new Error(`Refusing to save: ${bad.replace(/\[\d+\]/g, "[]")} is a field a Texas health record must not hold (SB 1188 § 183.004).`);
  await fs.mkdir(path.dirname(DB_PATH), { recursive: true });
  // Write a new file, then swap it in, so a reader never sees a half-written file.
  const tmp = `${DB_PATH}.${process.pid}.${randomBytes(4).toString("hex")}.tmp`;
  await fs.writeFile(tmp, JSON.stringify(db, null, 2));
  await fs.rename(tmp, DB_PATH);
}

/** Serialize read-modify-write so two requests can't overwrite each other. */
export function updateDb<T>(fn: (db: Db) => T | Promise<T>): Promise<T> {
  const run = writeChain.then(async () => {
    const db = await readDb();
    const out = await fn(db);
    await writeDb(db);
    return out;
  });
  writeChain = run.catch(() => undefined);
  return run;
}

export async function resetDb(): Promise<void> {
  await updateDb((db) => {
    // Keep the phones that signed up for notifications, so a reset doesn't silence the test phone.
    // Also keep each patient's code and phones, so testers stay signed in.
    const kept = new Map(db.patients.map((p) => [p.id, { code: p.accessCode, phones: p.pushTokens }]));
    const secret = db.authSecret;
    // Never wiped: doctor and staff accounts (and the doctors they sign as, with their pause and caseload
    // settings), and the audit trail, which is write-once.
    const accounts = db.accounts;
    const audit = db.audit;
    const accountDoctors = db.doctors.filter((d) => accounts?.some((a) => a.doctorId === d.id));
    Object.assign(db, seedDb());
    db.authSecret = secret;
    db.accounts = accounts;
    db.audit = audit;
    db.doctors = [...db.doctors.filter((d) => !accountDoctors.some((x) => x.id === d.id)), ...accountDoctors];
    for (const p of db.patients) {
      p.accessCode = kept.get(p.id)?.code;
      p.pushTokens = kept.get(p.id)?.phones;
    }
    ensureSecrets(db);
  });
}

export function newId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
}
