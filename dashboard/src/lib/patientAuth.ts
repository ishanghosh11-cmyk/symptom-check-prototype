// Patient sign-in for the phone app. Each test patient has a private code (shown to the doctor on the
// dashboard's Patient codes page). The phone trades the code for a sign-in pass once, then sends the pass
// with every request. The server only ever shows a patient their own records.
//
// Prototype only: a real launch replaces codes with proper patient accounts (email or phone verification).
import { createHmac, timingSafeEqual } from "crypto";
import { CaseError } from "./cases";
import { AI_DISCLOSURE_VERSION, LEGAL_VERSION } from "./legal";
import { ageOf, FREE_VISITS, historyCompleteForPrescribing, MIN_AGE } from "./rules";
import { readDb } from "./store";
import type { Case, Db, PatientProfile } from "./types";

const PASS_DAYS = 30;

const normalize = (code: string) => code.toUpperCase().replace(/[^A-Z0-9]/g, "");

function sign(db: Db, p: PatientProfile, expires: number): string {
  // The pass is tied to the patient's current code, so making a new code signs every old phone out.
  return createHmac("sha256", db.authSecret ?? "")
    .update(`${p.id}.${expires}.${p.accessCode ?? ""}`)
    .digest("base64url");
}

function same(a: string, b: string): boolean {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

/** The patient whose code this is, or null. */
export function patientForCode(db: Db, code: string): PatientProfile | null {
  const given = normalize(code);
  if (given.length < 8) return null;
  return db.patients.find((p) => p.accessCode && same(normalize(p.accessCode), given)) ?? null;
}

export function issuePass(db: Db, p: PatientProfile): string {
  const expires = Date.now() + PASS_DAYS * 86_400_000;
  return `${p.id}.${expires}.${sign(db, p, expires)}`;
}

const SIGN_IN = () => new CaseError("Please sign in again with your patient code.", 401, "sign_in_required");

/** Checks the request's sign-in pass and returns that patient. Throws a 401 if it's missing, wrong or expired. */
export function patientFromRequest(db: Db, req: Request): PatientProfile {
  const header = req.headers.get("authorization") ?? "";
  const pass = header.startsWith("Bearer ") ? header.slice(7).trim() : "";
  const [id, exp, sig] = pass.split(".");
  const expires = Number(exp);
  if (!id || !sig || !Number.isFinite(expires) || expires < Date.now()) throw SIGN_IN();
  const p = db.patients.find((x) => x.id === id);
  if (!p || !same(sig, sign(db, p, expires))) throw SIGN_IN();
  return p;
}

/** Signed-in patient, checked against the patient in the address. Someone else's id looks like "not found". */
export async function requirePatient(req: Request, patientId?: string): Promise<{ db: Db; patient: PatientProfile }> {
  const db = await readDb();
  const patient = patientFromRequest(db, req);
  if (patientId !== undefined && patientId !== patient.id) throw new CaseError("Unknown patient", 404, "unknown_patient");
  return { db, patient };
}

/** Signed-in patient and one of their own visits. Someone else's visit looks like "not found". */
export async function requireOwnCase(req: Request, caseId: string): Promise<{ db: Db; patient: PatientProfile; case: Case }> {
  const { db, patient } = await requirePatient(req);
  const c = db.cases.find((x) => x.id === caseId);
  if (!c || c.patientId !== patient.id) throw new CaseError("Case not found", 404, "not_found");
  return { db, patient, case: c };
}

/** What the phone app shows about the signed-in patient. */
export function patientSummary(p: PatientProfile) {
  return {
    id: p.id,
    name: p.name,
    state: p.state,
    sex: p.sex ?? null, // biological sex at birth
    genderIdentity: p.genderIdentity ?? null,
    adult: ageOf(p) >= MIN_AGE, // the app is 18+ only; checked again on the server when a visit is sent
    testScenario: p.testScenario ?? null,
    freeVisitsLeft: Math.max(0, FREE_VISITS - p.freeVisitsUsed),
    historyComplete: historyCompleteForPrescribing(p),
    termsAccepted: p.legalAcceptance?.version === LEGAL_VERSION, // current terms, telehealth consent and AI notice
    aiDisclosureAccepted: p.aiDisclosure?.version === AI_DISCLOSURE_VERSION, // the separate AI screen
  };
}
