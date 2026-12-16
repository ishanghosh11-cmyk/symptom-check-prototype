// Caseload controls. The legal plan: each doctor finishes at most 5 to 10 visits a day and can pause the queue
// at any time, because a tired reviewer is the biggest negligence risk. These are code rules, so a busy day
// can't push past them.
// - Pause: the doctor stops taking new visits. Visits they already started (questions, labs, follow-ups) stay open.
// - Daily cap: once a doctor has finished this many visits today, they stop taking new ones until tomorrow.
// - When no doctor is taking new visits, the phone app tells patients before they start one.
import type { Case, Db, Doctor } from "./types";

export const DOCTOR_DAILY_CAP = Number(process.env.DOCTOR_DAILY_CAP) > 0 ? Number(process.env.DOCTOR_DAILY_CAP) : 10;
export const MAX_DAILY_CAP = 50;

export function startOfToday(): Date {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d;
}

export const capFor = (d: Doctor) => d.dailyCap ?? DOCTOR_DAILY_CAP;

/** Visits this doctor finished (signed a result or a referral) today. */
export function finishedToday(db: Db, doctorId: string, today = startOfToday()): number {
  return db.cases.filter((c) => c.result?.doctorId === doctorId && new Date(c.result.signedAt) >= today).length;
}

export interface DoctorLoad {
  paused: boolean;
  done: number;
  cap: number;
  full: boolean;
  takingNew: boolean;
}

export function loadOf(db: Db, d: Doctor): DoctorLoad {
  const done = finishedToday(db, d.id);
  const cap = capFor(d);
  const paused = Boolean(d.paused);
  return { paused, done, cap, full: done >= cap, takingNew: !paused && done < cap };
}

/** A visit nobody has started yet. Paused or capped doctors can read it but can't take it. */
export const isNewVisit = (c: Case) => c.status === "submitted" && !c.returnedToTopAt;

/** Whether patients can start a new visit right now. Before any doctor account exists (prototype), always open. */
export function intakeStatus(db: Db): { open: boolean; reason?: "paused" | "full"; message?: string } {
  const doctors = db.doctors.filter((d) => db.accounts?.some((a) => a.doctorId === d.id && a.role === "doctor" && !a.disabledAt));
  if (doctors.length === 0) return { open: true };
  const loads = doctors.map((d) => loadOf(db, d));
  if (loads.some((l) => l.takingNew)) return { open: true };
  if (loads.every((l) => l.paused)) {
    return {
      open: false,
      reason: "paused",
      message: "Our doctors aren't taking new visits right now. Please try again later. If you might be having an emergency, call 911.",
    };
  }
  return {
    open: false,
    reason: "full",
    message: "Today's visits are full. The next opening is tomorrow morning. If you might be having an emergency, call 911.",
  };
}
