// Per-visit trail: every consent, visit and doctor action, with who and when, shown at the bottom of each case.
// Each entry is also written to the write-once audit.log (chainlog.ts), which is the record that counts: the
// copy kept with the case data is for showing it on screen.
import { appendChained } from "./chainlog";
import { newId } from "./store";
import type { AuditEntry, Db } from "./types";

export function record(db: Db, entry: Omit<AuditEntry, "id" | "at"> & { at?: string }): void {
  db.audit ??= [];
  const e: AuditEntry = { id: newId("aud"), at: entry.at ?? new Date().toISOString(), ...entry };
  db.audit.push(e);
  const who = `${e.actor.kind} ${e.actor.name ?? e.actor.id}`;
  void appendChained("audit.log", {
    who,
    what: e.action,
    ...(e.caseId ? { caseId: e.caseId } : {}),
    ...(e.patientId ? { patientId: e.patientId } : {}),
    ...(e.detail ? { detail: e.detail } : {}),
    trailId: e.id,
  });
}

export function trailFor(db: Db, caseId: string): AuditEntry[] {
  return (db.audit ?? []).filter((e) => e.caseId === caseId);
}
