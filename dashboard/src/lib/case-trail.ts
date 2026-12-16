// Per-visit trail (stored with the case data; the server-wide audit.log is in audit.ts): every consent, visit and doctor action, with who and when.
// Prototype: stored in the JSON file. Real launch: a write-once table the app cannot update or delete.
import { newId } from "./store";
import type { AuditEntry, Db } from "./types";

export function record(db: Db, entry: Omit<AuditEntry, "id" | "at"> & { at?: string }): void {
  db.audit ??= [];
  db.audit.push({ id: newId("aud"), at: entry.at ?? new Date().toISOString(), ...entry });
}

export function trailFor(db: Db, caseId: string): AuditEntry[] {
  return (db.audit ?? []).filter((e) => e.caseId === caseId);
}
