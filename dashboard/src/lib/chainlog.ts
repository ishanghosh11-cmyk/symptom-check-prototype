// Write-once logs. Each line carries the hash of the line before it, so editing, deleting or reordering any
// past line breaks the chain from that point on, and the Activity page says so. The app only ever opens these
// files to append. Nothing in the app can edit or delete a line, and "Reset test data" leaves them alone.
//
// Files (next to db.json, in DATA_DIR):
//   audit.log   every consent, visit, AI draft, doctor action, sign-in and admin change
//   access.log  every page and record a doctor or staff member opened (who looked at what, and when)
//
// Real launch: also ship each line to storage that enforces write-once itself (for example an S3 bucket with
// Object Lock in compliance mode, in a US region), so even someone with server access can't rewrite history.
import { createHash } from "crypto";
import { promises as fs } from "fs";
import path from "path";
import { logError } from "./log";

export type LogName = "audit.log" | "access.log";

const DIR = () => process.env.DATA_DIR || path.join(process.cwd(), ".data");
const GENESIS = "genesis";

interface Head {
  seq: number;
  hash: string;
}

const heads = new Map<string, Promise<Head>>();

const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");

async function readHead(file: string): Promise<Head> {
  try {
    const lines = (await fs.readFile(file, "utf8")).trim().split("\n").filter(Boolean);
    for (let i = lines.length - 1; i >= 0; i--) {
      const x = JSON.parse(lines[i]) as { seq?: number; hash?: string };
      if (typeof x.seq === "number" && typeof x.hash === "string") return { seq: x.seq, hash: x.hash };
    }
  } catch {
    // no file yet
  }
  return { seq: 0, hash: GENESIS };
}

/** Appends one entry to a write-once log. Never throws: a failed log line must not lose a patient's visit. */
export function appendChained(name: LogName, entry: Record<string, unknown>): Promise<void> {
  const file = path.join(DIR(), name);
  const prev = heads.get(file) ?? readHead(file);
  const next = prev.then(async (head) => {
    try {
      const body = { seq: head.seq + 1, at: new Date().toISOString(), ...entry, prev: head.hash };
      const hash = sha256(JSON.stringify(body));
      await fs.mkdir(DIR(), { recursive: true });
      const fh = await fs.open(file, "a"); // append-only
      try {
        await fh.appendFile(JSON.stringify({ ...body, hash }) + "\n");
      } finally {
        await fh.close();
      }
      return { seq: body.seq, hash };
    } catch (err) {
      logError(`chainlog ${name}`, err);
      return head;
    }
  });
  heads.set(file, next);
  return next.then(() => undefined);
}

export type ChainLine = { seq?: number; at: string; who?: string; what?: string; [k: string]: unknown };

export interface ChainCheck {
  ok: boolean;
  entries: number;
  legacy: number; // lines written before the log was chained (Dec 16, 2026); kept, but not covered by the check
  brokenAt?: number; // line number (1-based) where the chain first fails
}

/** Re-computes every hash. Any edited, removed or inserted line shows up as a break. */
export async function verifyChain(name: LogName): Promise<ChainCheck> {
  let lines: string[];
  try {
    lines = (await fs.readFile(path.join(DIR(), name), "utf8")).split("\n").filter(Boolean);
  } catch {
    return { ok: true, entries: 0, legacy: 0 };
  }
  let prev = GENESIS;
  let seq = 0;
  let legacy = 0;
  let started = false;
  for (let i = 0; i < lines.length; i++) {
    let x: Record<string, unknown>;
    try {
      x = JSON.parse(lines[i]);
    } catch {
      return { ok: false, entries: seq, legacy, brokenAt: i + 1 };
    }
    if (typeof x.hash !== "string") {
      if (started) return { ok: false, entries: seq, legacy, brokenAt: i + 1 };
      legacy++;
      continue;
    }
    started = true;
    const { hash, ...body } = x;
    if (body.prev !== prev || body.seq !== seq + 1 || sha256(JSON.stringify(body)) !== hash) {
      return { ok: false, entries: seq, legacy, brokenAt: i + 1 };
    }
    prev = hash as string;
    seq++;
  }
  return { ok: true, entries: seq, legacy };
}

/** Newest first. */
export async function readChain(name: LogName, limit = 300): Promise<ChainLine[]> {
  try {
    const lines = (await fs.readFile(path.join(DIR(), name), "utf8")).trim().split("\n").filter(Boolean);
    return lines
      .slice(-limit)
      .reverse()
      .map((l) => {
        try {
          return JSON.parse(l) as ChainLine;
        } catch {
          return { at: "", what: "unreadable line" };
        }
      });
  } catch {
    return [];
  }
}
