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
  let db: Db;
  try {
    db = JSON.parse(await fs.readFile(DB_PATH, "utf8")) as Db;
  } catch {
    db = seedDb();
    ensureSecrets(db);
    await writeDb(db);
    return db;
  }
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

async function writeDb(db: Db): Promise<void> {
  await fs.mkdir(path.dirname(DB_PATH), { recursive: true });
  await fs.writeFile(DB_PATH, JSON.stringify(db, null, 2));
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
    Object.assign(db, seedDb());
    db.authSecret = secret;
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
