// Tiny JSON-file store for the prototype. Swap for a HIPAA-eligible database (with a BAA) before any real patient data.
import { promises as fs } from "fs";
import path from "path";
import { seedDb } from "./seed";
import type { Db } from "./types";

// DATA_DIR lets the online host keep the data on a disk that survives restarts and redeploys.
const DB_PATH = path.join(process.env.DATA_DIR || path.join(process.cwd(), ".data"), "db.json");

let writeChain: Promise<unknown> = Promise.resolve();

export async function readDb(): Promise<Db> {
  try {
    return JSON.parse(await fs.readFile(DB_PATH, "utf8")) as Db;
  } catch {
    const db = seedDb();
    await writeDb(db);
    return db;
  }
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
    const phones = [...new Set(db.patients.flatMap((p) => p.pushTokens ?? []))];
    Object.assign(db, seedDb());
    if (phones.length) for (const p of db.patients) p.pushTokens = phones.slice(-5);
  });
}

export function newId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
}
