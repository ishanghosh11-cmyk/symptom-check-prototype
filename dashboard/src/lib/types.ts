// Shared data shapes for the prototype. Mirrors the data model in the design doc.
// Every patient and case in this prototype is made up. Never put real health data here.

export type CaseStatus =
  | "submitted" // waiting in the doctor queue
  | "in_review" // a doctor has it open
  | "needs_info" // doctor asked the patient a question or for a photo
  | "video_requested" // doctor wants a live video visit
  | "awaiting_labs" // doctor ordered lab work; comes back to the top when results arrive
  | "approved" // doctor signed and sent a result
  | "referred"; // sent to in-person care

export type Sex = "female" | "male" | "intersex";
export const SEXES: Sex[] = ["female", "male", "intersex"];

// neuro: video or refer now. red_flag: urgent, could be dangerous today. watch: needs a closer look but not
// an emergency. routine: everything else.
export type Urgency = "neuro" | "red_flag" | "watch" | "routine";

export type Specialty = "general" | "allergy_immunology" | "pediatrics" | "cardiology";

export interface PatientProfile {
  id: string;
  name: string;
  dateOfBirth: string; // YYYY-MM-DD
  // Biological sex at birth (Texas SB 1188, Health & Safety Code § 183.007). Kept apart from gender identity and
  // used by the AI draft and the red-flag rules. Every patient must add it before their first visit.
  sex?: Sex;
  genderIdentity?: string; // optional, the patient's own words; never used for medical rules
  // Never add credit score, voter registration or any other field that SB 1188 § 183.004 keeps out of a
  // health record. store.ts refuses to save data that has one (see FORBIDDEN_FIELD).
  state: string; // two-letter code; Texas only at launch
  allergies: string[];
  noKnownAllergies?: boolean; // patient confirmed they have no drug allergies (different from "not asked")
  medications: string[];
  conditions: string[];
  pastHistory: string; // full medical history, required before prescribing
  prescriptionHistory: string; // required before prescribing
  familyHistory: string; // required for every patient (heart disease, clots, cancer, asthma, diabetes...)
  pcpName?: string;
  pcpShareConsent: boolean; // consent to send their primary care doctor a report
  freeVisitsUsed: number;
  pushTokens?: string[]; // Expo push tokens for this patient's phones
  preferredPharmacyId?: string; // the patient's usual pharmacy; new prescriptions go here unless they pick another
  testScenario?: string; // prototype only: which queue category this test patient demonstrates
  accessCode?: string; // private sign-in code for the phone app; making a new one signs the old phones out
  // Terms, telehealth consent, AI disclosure and complaint notice (legal.ts). A new version asks again.
  legalAcceptance?: { version: string; acceptedAt: string };
  // The separate AI disclosure screen (SB 1188 § 183.005, Bus. & Com. Code § 552.051). A new version asks again.
  aiDisclosure?: { version: string; acceptedAt: string };
}

export interface Doctor {
  id: string;
  name: string;
  credentials: string;
  specialty: Specialty;
  licensedStates: string[];
  // Caseload controls (legal plan: the doctor controls their own caseload and can pause the queue).
  paused?: { at: string }; // not taking new visits right now
  dailyCap?: number; // most visits this doctor finishes in a day; default DOCTOR_DAILY_CAP
}

/**
 * A person who signs in to the dashboard. Each doctor and staff member has their own account, password and
 * authenticator app code (MFA), so every action shows who did it.
 */
export interface StaffAccount {
  id: string;
  username: string; // lower case
  name: string;
  role: "doctor" | "staff"; // staff (founder, support) can't open patient records or act on visits
  admin: boolean; // can add and remove accounts and read the access log
  doctorId?: string; // the Doctor record a doctor account signs as
  passwordHash: string; // scrypt
  mustChangePassword?: boolean; // made by an admin with a temporary password
  mfaSecret?: string; // base32 authenticator key; set up on first sign-in
  mfaEnabledAt?: string;
  lastMfaStep?: number; // a code can't be used twice
  sessionVersion: number; // bumped to sign the account out everywhere
  createdAt: string;
  createdBy?: string;
  disabledAt?: string;
  lastSignInAt?: string;
}

export interface Answer {
  question: string;
  answer: string;
  askedBy: "intake" | "doctor";
  at: string; // ISO time
}

export interface MedSuggestion {
  name: string;
  dose: string;
  note?: string;
  alternative?: string; // what to use instead if the patient is allergic
}

export interface DifferentialItem {
  condition: string;
  likelihood: "high" | "medium" | "low";
  reasoning: string;
  medications?: MedSuggestion[]; // suggestions for the doctor; checked against allergies on screen
}

export interface EvidenceArticle {
  pmid: string;
  title: string;
  journal: string;
  year: string;
  url: string;
}

export interface EvidenceGroup {
  condition: string;
  articles: EvidenceArticle[];
}

export interface AiDraft {
  source: "claude" | "mock";
  model: string;
  promptVersion: string;
  summary: string;
  redFlags: string[];
  differential: DifferentialItem[];
  suggestedPlan: string;
  patientMessage: string;
  suggestedSpecialty: Specialty;
  evidence?: EvidenceGroup[]; // PubMed guidelines and reviews for the top conditions
  createdAt: string;
}

export interface LabResult {
  test: string; // component, e.g. "Hemoglobin"
  value: string;
  unit: string;
  range: string; // reference range
  flag: "normal" | "high" | "low" | "abnormal" | "critical"; // critical: a panic value, the doctor acts within the hour
}

export interface LabOrder {
  id: string;
  lab: string; // "Quest Diagnostics"
  tests: string[];
  instructions?: string; // e.g. fasting
  source: "ordered" | "outside"; // ordered here, or results the patient already had
  status: "ordered" | "resulted";
  orderedBy?: string;
  orderedAt: string;
  results?: LabResult[];
  resultedAt?: string;
  dueBy?: string; // results expected by this time; past it, the order shows as overdue
  reviewedAt?: string; // the doctor read the results and acted on them
  reviewedBy?: string;
  attestation?: { text: string; at: string; by: string }; // the ordering doctor's statement (LAB_ATTESTATION)
}

export interface FollowUp {
  from: "patient" | "doctor";
  urgent?: boolean; // the message tripped an urgent or neurological rule
  text: string;
  at: string;
  doctorName?: string;
}

export interface Pharmacy {
  id: string;
  name: string;
  kind: "pickup" | "mail";
  address: string; // street and city, or how mail order delivers
  phone: string;
  hours: string;
}

/** Where the patient asked for one prescription to be sent. */
export interface PharmacyChoice {
  pharmacyId: string;
  name: string;
  kind: Pharmacy["kind"];
  address: string;
  phone: string;
  chosenAt: string;
  how: "patient_chose" | "usual_pharmacy" | "patient_entered"; // picked, their saved usual one, or typed in by the patient
  previous?: string; // name of the pharmacy it was moved from, if the patient changed it
}

export interface DoctorResult {
  doctorId: string;
  doctorName: string;
  action: "approved" | "edited" | "referred";
  assessment: string;
  plan: string;
  prescription?: string;
  patientMessage: string;
  signedAt: string;
  pcpReportDue?: string; // Texas: report to the primary care doctor within 72 hours, with consent
  pcpReportSentAt?: string;
  pcpReportMethod?: "fax" | "direct" | "portal" | "mail"; // how the report went (only through a vendor under a BAA)
  aiDraftUsed?: boolean; // an AI draft was on the case when the doctor signed (SB 1188 / TRAIGA record)
  attestation?: { text: string; at: string }; // the doctor's independent-review statement
}

/** A photo or video the patient added to a visit (e.g. a rash). The file itself lives in DATA_DIR/uploads. */
export interface Attachment {
  id: string;
  kind: "photo" | "video";
  mime: string; // worked out from the file's own bytes, not from what the phone said
  size: number; // bytes
  at: string;
}

export interface Case {
  id: string;
  patientId: string;
  chiefComplaint: string;
  bodyArea?: string;
  status: CaseStatus;
  urgency: Urgency;
  specialty: Specialty;
  visitType: "text" | "video";
  fee: number; // 0 for the first 5 visits, then $15
  answers: Answer[];
  attachments?: Attachment[]; // photos and videos from the patient
  aiDraft?: AiDraft;
  pendingQuestion?: string;
  returnedToTopAt?: string; // set when the patient answers a doctor's question
  referralReason?: string;
  videoStartedAt?: string; // neurological cases need a live video visit before a result is sent
  result?: DoctorResult;
  pharmacy?: PharmacyChoice; // where this visit's prescription goes (only when result.prescription is set)
  // The doctor's end-of-day sign-off on this visit's prescription. It goes to the pharmacy only after this.
  // urgent: the doctor sent it right away when signing the result instead of waiting for the end-of-day batch.
  rxSignoff?: { doctorName: string; at: string; urgent?: boolean; attestation?: string };
  labs?: LabOrder[];
  // After a result, the visit stays open for follow-up questions until the patient closes it.
  followUps?: FollowUp[];
  patientClosedAt?: string;
  // Set when a later answer, follow-up or lab result moved the case to a more urgent level.
  escalation?: { from: Urgency; to: Urgency; reason: string; at: string };
  // Set when a doctor moves the case up or down by hand. Rules can still move it up again later.
  priorityChange?: { from: Urgency; to: Urgency; reason: string; by: string; at: string };
  // Receipt for the last phone notification sent to the patient about this case.
  lastNotice?: { title: string; at: string; result: "sent" | "no_phone" | "failed"; phones: number };
  // The patient confirmed they were physically in Texas when they started this visit.
  locationConfirmed?: { state: string; at: string };
  // Version of the patient agreements in force when the visit was sent.
  legalVersion?: string;
  createdAt: string;
  updatedAt: string;
}

/** Append-only record of who did what. Never edited or deleted. */
export interface AuditEntry {
  id: string;
  at: string;
  actor: { kind: "patient" | "doctor" | "system"; id: string; name?: string };
  caseId?: string;
  patientId?: string;
  action: string; // e.g. "case.created", "doctor.approve", "patient.accepted_terms"
  detail?: string;
}

export interface Db {
  patients: PatientProfile[];
  doctors: Doctor[];
  cases: Case[];
  authSecret?: string; // random key that signs patient sign-ins; made on first start, never sent anywhere
  audit?: AuditEntry[]; // per-visit trail; every entry is also written to the write-once audit.log
  accounts?: StaffAccount[];
}
