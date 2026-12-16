// Fixed safety and business rules. These are plain code on purpose: no AI can talk them out of firing.
import type { Answer, Case, PatientProfile, Specialty, Urgency } from "./types";

export const LAUNCH_STATES = ["TX"];
export const FREE_VISITS = 5;
export const VISIT_FEE_USD = 15;
// Up to 50 visits a day (ishan, Dec 2026). Neurological cases are never turned away.
// Set DAILY_CASE_LIMIT on the host to change it.
export const DAILY_CASE_LIMIT = Number(process.env.DAILY_CASE_LIMIT) > 0 ? Number(process.env.DAILY_CASE_LIMIT) : 50;

/**
 * Visits that use up one of today's slots: sent today from the app, not referred out. The built-in sample visits
 * (fixed ids like "case-1001", re-dated to "today" on every reset) don't count, or testing would always be full.
 */
export function countsTowardDailyLimit(c: Case, startOfToday: Date): boolean {
  return !/^case-\d{4}$/.test(c.id) && new Date(c.createdAt) >= startOfToday && c.status !== "referred";
}

const NEURO_TERMS = [
  "numb",
  "tingling",
  "weakness",
  "weak on one side",
  "seizure",
  "confus",
  "worst headache",
  "severe headache",
  "vision",
  "double vision",
  "dizzy",
  "vertigo",
  "faint",
  "passed out",
  "slurred",
  "memory",
  "tremor",
];

const ORTHO_TERMS = [
  "fell",
  "a fall",
  "slipped",
  "tripped",
  "fracture",
  "broken",
  "broke my",
  "sprain",
  "twisted",
  "rolled my",
  "injur",
  "dislocat",
  "knee pain",
  "my knee",
  "my wrist",
  "my shoulder",
  "joint pain",
  "back pain",
];

// Urgent: could be dangerous today. Keep this list short so "Urgent" still means something.
const RED_FLAG_TERMS = [
  "fever of 103",
  "fever of 104",
  "fever of 105",
  "short of breath",
  "can't breathe",
  "cant breathe",
  "can't catch my breath",
  "can't speak",
  "can't keep",
  "cant keep",
  "dehydrat",
  "lips",
  "tongue",
  "throat swelling",
  "throat is closing",
  "coughing up blood",
  "vomiting blood",
  "blood in",
  "bloody stool",
  "chest pain",
  "chest tight",
  "chest pressure",
  "heart racing",
  "palpitation",
  "sores in my mouth",
  "mouth sores",
  "skin is peeling",
];

// Watch: worth a closer look and a sooner review, but not an emergency on its own.
const WATCH_TERMS = [
  "wheez",
  "nosebleed",
  "nose bleed",
  "night sweat",
  "sweaty at night",
  "weight loss",
  "lost weight",
  "103",
  "102",
  "3 weeks",
  "4 weeks",
  "for weeks",
  "several weeks",
  "a month",
  "getting worse",
  "ankles are swollen",
  "swollen ankles",
  "puffy",
  "out of breath",
  "few words",
  "racing",
  "skipping",
  "vomit",
  "threw up",
  "spreading",
  "blister",
  "contacts",
  "light hurts",
  "without eating",
  "haven't had a period",
  "no period",
];

/** True if `term` appears in `text` and isn't negated just before it ("no chest pain", "denies fever"). */
export function mentions(text: string, term: string): boolean {
  let from = 0;
  for (;;) {
    const i = text.indexOf(term, from);
    if (i < 0) return false;
    const before = text.slice(Math.max(0, i - 14), i);
    if (!/\b(no|not|denies|without|never|nor)\b[^.,;]*$/.test(before)) return true;
    from = i + term.length;
  }
}

function haystack(complaint: string, answers: Answer[]): string {
  return [complaint, ...answers.map((a) => a.answer)].join(" ").toLowerCase();
}

export function isNeurological(complaint: string, answers: Answer[]): boolean {
  const text = haystack(complaint, answers);
  return NEURO_TERMS.some((t) => mentions(text, t));
}

export function isOrthopedicOrFall(complaint: string, bodyArea: string | undefined, answers: Answer[]): boolean {
  if (bodyArea === "bones_joints") return true;
  const text = haystack(complaint, answers);
  return ORTHO_TERMS.some((t) => mentions(text, t));
}

export function urgencyFor(complaint: string, answers: Answer[]): Urgency {
  if (isNeurological(complaint, answers)) return "neuro";
  const text = haystack(complaint, answers);
  if (RED_FLAG_TERMS.some((t) => mentions(text, t))) return "red_flag";
  if (WATCH_TERMS.some((t) => mentions(text, t))) return "watch";
  return "routine";
}

export function specialtyFor(complaint: string, patient: PatientProfile): Specialty {
  const text = complaint.toLowerCase();
  const age = ageOf(patient);
  if (age < 18) return "pediatrics";
  if (/(heart|palpitat|chest|racing|irregular)/.test(text)) return "cardiology";
  if (/(allerg|hives|asthma|inhaler|nebuli|immun)/.test(text)) return "allergy_immunology";
  return "general";
}

export function ageOf(patient: PatientProfile, now = new Date()): number {
  const dob = new Date(patient.dateOfBirth);
  let age = now.getFullYear() - dob.getFullYear();
  const m = now.getMonth() - dob.getMonth();
  if (m < 0 || (m === 0 && now.getDate() < dob.getDate())) age--;
  return age;
}

/** Texas store-and-forward care needs the patient's relevant records before a doctor prescribes. */
export function historyCompleteForPrescribing(patient: PatientProfile): boolean {
  return missingHistory(patient).length === 0;
}

/** What the patient still has to add before a doctor can prescribe. */
export function missingHistory(patient: PatientProfile): string[] {
  const missing: string[] = [];
  if (patient.allergies.length === 0 && !patient.noKnownAllergies) missing.push("allergies (or confirm none)");
  if (!patient.pastHistory.trim()) missing.push("past medical history");
  if (!patient.prescriptionHistory.trim()) missing.push("prescription history");
  if (!patient.familyHistory?.trim()) missing.push("family history");
  return missing;
}

export function feeForNextVisit(patient: PatientProfile): number {
  return patient.freeVisitsUsed >= FREE_VISITS ? VISIT_FEE_USD : 0;
}

const URGENCY_RANK: Record<Urgency, number> = { neuro: 0, red_flag: 1, watch: 2, routine: 3 };

/** Checks one new message (an answer or follow-up) and says which rule it trips, if any. */
export function screenMessage(text: string): { urgency: Urgency; term?: string } {
  const t = text.toLowerCase();
  const neuro = NEURO_TERMS.find((x) => mentions(t, x));
  if (neuro) return { urgency: "neuro", term: neuro };
  const red = RED_FLAG_TERMS.find((x) => mentions(t, x));
  if (red) return { urgency: "red_flag", term: red };
  const watch = WATCH_TERMS.find((x) => mentions(t, x));
  if (watch) return { urgency: "watch", term: watch };
  return { urgency: "routine" };
}

/** True if `next` is more urgent than `current`. Escalation only goes up; a doctor lowers it by hand. */
export function isMoreUrgent(next: Urgency, current: Urgency): boolean {
  return URGENCY_RANK[next] < URGENCY_RANK[current];
}

/**
 * Queue order from the design doc:
 * 1. Neurological cases first, then urgent, then watch, then routine.
 * 2. Cases where the patient just answered a doctor's question go back to the top, not the back of the line.
 * 3. Then by wait time, oldest first.
 */
export function sortQueue(cases: Case[]): Case[] {
  return [...cases].sort((a, b) => {
    const u = URGENCY_RANK[a.urgency] - URGENCY_RANK[b.urgency];
    if (u !== 0) return u;
    const ar = a.returnedToTopAt ? 0 : 1;
    const br = b.returnedToTopAt ? 0 : 1;
    if (ar !== br) return ar - br;
    if (a.returnedToTopAt && b.returnedToTopAt) return a.returnedToTopAt.localeCompare(b.returnedToTopAt);
    return a.createdAt.localeCompare(b.createdAt);
  });
}

export const OPEN_STATUSES = ["submitted", "in_review", "video_requested"] as const;

export function isOpen(c: Case): boolean {
  return (OPEN_STATUSES as readonly string[]).includes(c.status);
}

// Controlled substances (DEA schedules II to V) are never prescribed through this service, by any doctor.
// Matched on generic and common brand names. The list errs on the side of blocking.
const CONTROLLED_TERMS = [
  "codeine", "hydrocodone", "oxycodone", "oxycontin", "percocet", "vicodin", "norco", "morphine", "hydromorphone",
  "dilaudid", "fentanyl", "tramadol", "ultram", "tapentadol", "methadone", "buprenorphine", "suboxone", "meperidine",
  "promethazine with codeine", "tussionex",
  "alprazolam", "xanax", "lorazepam", "ativan", "diazepam", "valium", "clonazepam", "klonopin", "temazepam",
  "zolpidem", "ambien", "eszopiclone", "lunesta", "zaleplon",
  "amphetamine", "adderall", "methylphenidate", "ritalin", "concerta", "lisdexamfetamine", "vyvanse", "modafinil",
  "phentermine", "carisoprodol", "soma", "pregabalin", "lyrica", "testosterone", "ketamine", "phenobarbital",
  "butalbital", "fioricet", "lomotil", "diphenoxylate",
];

/** The controlled substance named in a prescription, if any. */
export function controlledSubstanceIn(prescription: string): string | undefined {
  const text = prescription.toLowerCase();
  return CONTROLLED_TERMS.find((t) => new RegExp(`\\b${t.replace(/[-]/g, "\\W?")}\\b`).test(text));
}


/** What the doctor confirms with every signed result. Texas SB 1188 requires review of all AI-generated records. */
export const ATTESTATION =
  "I personally reviewed this patient's answers, history and any labs or photos, and I independently checked the AI draft. This assessment, plan and any prescription are my own medical judgment.";
