// Who did what, and when. Every doctor action, data reset, code change and patient sign-in is written as one
// line to audit.log next to the data file. Health privacy rules expect a record like this; the real app keeps it
// in a database that nobody can edit.
import { promises as fs } from "fs";
import path from "path";

const LOG_PATH = path.join(process.env.DATA_DIR || path.join(process.cwd(), ".data"), "audit.log");

export function doctorName(req: Request): string {
  const header = req.headers.get("authorization") ?? "";
  if (!header.startsWith("Basic ")) return "doctor (no password set)";
  try {
    const user = atob(header.slice(6)).split(":")[0].trim();
    return user ? `doctor "${user.slice(0, 60)}"` : "doctor";
  } catch {
    return "doctor";
  }
}

export async function audit(who: string, what: string, details: Record<string, unknown> = {}): Promise<void> {
  const line = JSON.stringify({ at: new Date().toISOString(), who, what, ...details });
  try {
    await fs.mkdir(path.dirname(LOG_PATH), { recursive: true });
    await fs.appendFile(LOG_PATH, line + "\n");
  } catch (err) {
    console.error("audit log failed", err);
  }
}

export async function readAudit(limit = 200): Promise<{ at: string; who: string; what: string; [k: string]: unknown }[]> {
  try {
    const lines = (await fs.readFile(LOG_PATH, "utf8")).trim().split("\n").filter(Boolean);
    return lines.slice(-limit).reverse().map((l) => JSON.parse(l));
  } catch {
    return [];
  }
}
