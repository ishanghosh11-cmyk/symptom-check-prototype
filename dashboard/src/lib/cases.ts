// Case lifecycle: create, doctor actions, patient answers. All fixed rules live in rules.ts.
import { draftCase, PROMPT_VERSION } from "./ai";
import { evidenceFor } from "./evidence";
import {
  DAILY_CASE_LIMIT,
  countsTowardDailyLimit,
  LAUNCH_STATES,
  feeForNextVisit,
  historyCompleteForPrescribing,
  isOrthopedicOrFall,
  specialtyFor,
  urgencyFor,
  screenMessage,
  isMoreUrgent,
  controlledSubstanceIn,
  ATTESTATION,
} from "./rules";
import { newId, readDb, updateDb } from "./store";
import { prescriptionConflicts } from "./allergies";
import { record as audit } from "./case-trail";
import { LEGAL_VERSION } from "./legal";
import { LAB_NAME } from "./labs";
import { PUSH_MESSAGES, sendPush } from "./push";
import { choiceFor, pharmacyById } from "./pharmacies";
import { SEXES, type Answer, type Case, type LabResult, type Sex, type Urgency } from "./types";

export class CaseError extends Error {
  constructor(
    message: string,
    public status: number,
    public code: string,
  ) {
    super(message);
  }
}

export interface NewCaseInput {
  patientId: string;
  chiefComplaint: string;
  bodyArea?: string;
  answers: { question: string; answer: string }[];
  sex?: Sex; // sent when the patient adds it on this visit
  inTexas?: boolean; // patient confirms they are physically in Texas right now
}

function startOfToday(): Date {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d;
}

export async function createCase(input: NewCaseInput): Promise<Case> {
  const now = new Date().toISOString();
  const answers: Answer[] = input.answers.map((a) => ({ ...a, askedBy: "intake", at: now }));

  const c = await updateDb((db) => {
    const patient = db.patients.find((p) => p.id === input.patientId);
    if (!patient) throw new CaseError("Unknown patient", 404, "unknown_patient");
    if (input.sex && SEXES.includes(input.sex)) patient.sex = input.sex;
    if (!patient.sex) {
      throw new CaseError("Please add your sex assigned at birth before sending your visit.", 400, "sex_required");
    }
    if (!LAUNCH_STATES.includes(patient.state)) {
      throw new CaseError("We can only see patients in Texas right now.", 400, "state_not_supported");
    }
    if (patient.legalAcceptance?.version !== LEGAL_VERSION) {
      throw new CaseError("Please review and accept the updated terms, telehealth consent and AI notice first.", 409, "terms_required");
    }
    // The doctor's Texas license only covers patients who are physically in Texas during the visit.
    if (input.inTexas !== true) {
      throw new CaseError("Please confirm you are in Texas right now. Our doctors can only see patients located in Texas.", 400, "location_required");
    }

    const urgency = urgencyFor(input.chiefComplaint, answers);
    const orthopedic = isOrthopedicOrFall(input.chiefComplaint, input.bodyArea, answers);

    // Daily limit for the one launch doctor. Neurological cases are never turned away.
    const today = startOfToday();
    const todaysCases = db.cases.filter((x) => countsTowardDailyLimit(x, today)).length;
    if (!orthopedic && urgency !== "neuro" && todaysCases >= DAILY_CASE_LIMIT) {
      throw new CaseError("Today's visits are full. The next opening is tomorrow morning.", 429, "daily_limit");
    }

    const fee = orthopedic ? 0 : feeForNextVisit(patient);
    const created: Case = {
      id: newId("case"),
      patientId: patient.id,
      chiefComplaint: input.chiefComplaint,
      bodyArea: input.bodyArea,
      status: orthopedic ? "referred" : "submitted",
      urgency,
      specialty: specialtyFor(input.chiefComplaint, patient),
      visitType: urgency === "neuro" ? "video" : "text",
      fee,
      answers,
      referralReason: orthopedic
        ? "Falls and bone, joint or muscle problems need an in-person exam. Please visit urgent care or your doctor today. If you can't move or bear weight, or the pain is severe, go to the ER."
        : undefined,
      locationConfirmed: { state: "TX", at: now },
      legalVersion: LEGAL_VERSION,
      createdAt: now,
      updatedAt: now,
    };
    if (!orthopedic) patient.freeVisitsUsed += 1;
    db.cases.push(created);
    const actor = { kind: "patient" as const, id: patient.id, name: patient.name };
    audit(db, { actor, caseId: created.id, patientId: patient.id, action: "case.created", detail: `Confirmed in Texas. Terms version ${LEGAL_VERSION}.`, at: now });
    if (orthopedic) audit(db, { actor: { kind: "system", id: "rules" }, caseId: created.id, patientId: patient.id, action: "case.auto_referred", detail: "Falls and orthopedic rule", at: now });
    return created;
  });

  if (c.status === "referred") return c;

  // Draft for the doctor. Done after the case is saved so a slow AI call never loses a case.
  const db = await readDb();
  const patient = db.patients.find((p) => p.id === c.patientId)!;
  const draft = await draftCase(c, patient);
  return updateDb((db2) => {
    const saved = db2.cases.find((x) => x.id === c.id)!;
    saved.aiDraft = draft;
    saved.updatedAt = new Date().toISOString();
    audit(db2, { actor: { kind: "system", id: "ai" }, caseId: saved.id, patientId: saved.patientId, action: "ai.drafted", detail: `${draft.source} ${draft.model}, prompt ${draft.promptVersion}` });
    return saved;
  });
}

/** Move a case up if new information is more worrying. Never moves it down. */
function escalate(c: Case, to: Urgency, reason: string, now: string): boolean {
  if (!isMoreUrgent(to, c.urgency)) return false;
  c.escalation = { from: c.escalation?.from ?? c.urgency, to, reason, at: now };
  c.urgency = to;
  if (to === "neuro") c.visitType = "video";
  return true;
}

export async function patientAnswers(caseId: string, answer: string): Promise<Case> {
  return updateDb((db) => {
    const c = db.cases.find((x) => x.id === caseId);
    if (!c) throw new CaseError("Case not found", 404, "not_found");
    if (c.status !== "needs_info" || !c.pendingQuestion) {
      throw new CaseError("The doctor has no open question on this case.", 409, "no_question");
    }
    const now = new Date().toISOString();
    c.answers.push({ question: c.pendingQuestion, answer, askedBy: "doctor", at: now });
    const screen = screenMessage(answer);
    if (screen.term) escalate(c, screen.urgency, `Patient's answer mentions "${screen.term}"`, now);
    c.pendingQuestion = undefined;
    c.status = "submitted";
    c.returnedToTopAt = now; // back to the top of the queue, not the back of the line
    c.aiDraft = undefined; // the AI draft is rebuilt with the new answer when the doctor next views the case
    c.updatedAt = now;
    audit(db, { actor: { kind: "patient", id: c.patientId }, caseId: c.id, patientId: c.patientId, action: "patient.answered", at: now });
    return c;
  });
}

/** A finished visit stays open for follow-up questions until the patient closes it. */
export function followUpOpen(c: Case): boolean {
  return (c.status === "approved" || c.status === "referred") && !c.patientClosedAt;
}

/** True when the patient's last follow-up message hasn't been answered yet. */
export function awaitingFollowUpReply(c: Case): boolean {
  const last = c.followUps?.at(-1);
  return followUpOpen(c) && last?.from === "patient";
}

export async function patientFollowUp(caseId: string, text: string): Promise<Case> {
  return updateDb((db) => {
    const c = db.cases.find((x) => x.id === caseId);
    if (!c) throw new CaseError("Case not found", 404, "not_found");
    if (!followUpOpen(c)) throw new CaseError("This visit is closed. Start a new visit for a new problem.", 409, "visit_closed");
    const now = new Date().toISOString();
    const screen = screenMessage(text);
    const urgent = screen.urgency === "neuro" || screen.urgency === "red_flag";
    c.followUps = [...(c.followUps ?? []), { from: "patient", text, at: now, ...(urgent ? { urgent } : {}) }];
    if (screen.term) escalate(c, screen.urgency, `Follow-up question mentions "${screen.term}"`, now);
    c.updatedAt = now;
    audit(db, { actor: { kind: "patient", id: c.patientId }, caseId: c.id, patientId: c.patientId, action: "patient.follow_up", at: now });
    return c;
  });
}

export async function patientCloses(caseId: string): Promise<Case> {
  return updateDb((db) => {
    const c = db.cases.find((x) => x.id === caseId);
    if (!c) throw new CaseError("Case not found", 404, "not_found");
    if (c.status !== "approved" && c.status !== "referred") {
      throw new CaseError("You can close a visit after the doctor has answered.", 409, "not_finished");
    }
    const now = new Date().toISOString();
    c.patientClosedAt ??= now;
    c.updatedAt = now;
    audit(db, { actor: { kind: "patient", id: c.patientId }, caseId: c.id, patientId: c.patientId, action: "patient.closed_visit", at: now });
    return c;
  });
}

/** Patient picks where one prescription is sent. Optionally saves it as their usual pharmacy for next time. */
export async function patientChoosesPharmacy(caseId: string, pharmacyId: string, makeUsual: boolean): Promise<Case> {
  return updateDb((db) => {
    const c = db.cases.find((x) => x.id === caseId);
    if (!c) throw new CaseError("Case not found", 404, "not_found");
    if (c.status !== "approved" || !c.result?.prescription) {
      throw new CaseError("This visit has no prescription.", 409, "no_prescription");
    }
    const pharmacy = pharmacyById(pharmacyId);
    if (!pharmacy) throw new CaseError("Unknown pharmacy", 400, "unknown_pharmacy");
    const now = new Date().toISOString();
    if (c.pharmacy?.pharmacyId !== pharmacy.id) {
      c.pharmacy = choiceFor(pharmacy, "patient_chose", now, c.pharmacy?.name);
    }
    if (makeUsual) {
      const patient = db.patients.find((p) => p.id === c.patientId);
      if (patient) patient.preferredPharmacyId = pharmacy.id;
    }
    c.updatedAt = now;
    return c;
  });
}

/**
 * End-of-day sign-off: the doctor approves the prescriptions they wrote. Each one goes to the patient's
 * pharmacy once it is signed off and the patient has chosen a pharmacy (in either order).
 */
export async function signOffPrescriptions(caseIds: string[], doctorId: string): Promise<{ signed: number }> {
  const notify: { tokens?: string[]; caseId: string; patientId: string; name: string }[] = [];
  const signed = await updateDb((db) => {
    const doctor = db.doctors.find((d) => d.id === doctorId);
    if (!doctor) throw new CaseError("Unknown doctor", 404, "unknown_doctor");
    const now = new Date().toISOString();
    let n = 0;
    for (const id of caseIds) {
      const c = db.cases.find((x) => x.id === id);
      if (!c?.result?.prescription || c.rxSignoff || c.result.doctorId !== doctor.id) continue;
      c.rxSignoff = { doctorName: doctor.name, at: now };
      c.updatedAt = now;
      n += 1;
      const patient = db.patients.find((p) => p.id === c.patientId);
      if (c.pharmacy && patient) notify.push({ tokens: patient.pushTokens, caseId: c.id, patientId: patient.id, name: patient.name });
    }
    return n;
  });
  for (const x of notify) {
    const sent = await sendPush(x.tokens, PUSH_MESSAGES.rx_sent, x.caseId, x.patientId, x.name);
    await updateDb((db) => {
      const c = db.cases.find((y) => y.id === x.caseId);
      if (c) c.lastNotice = { title: PUSH_MESSAGES.rx_sent.title, at: new Date().toISOString(), result: sent.result, phones: sent.phones };
      const p = db.patients.find((y) => y.id === x.patientId);
      if (p && sent.dead.length) p.pushTokens = p.pushTokens?.filter((t) => !sent.dead.includes(t));
    });
  }
  return { signed };
}

export type DoctorAction =
  | { kind: "open" }
  | {
      kind: "approve";
      assessment: string;
      plan: string;
      prescription?: string;
      patientMessage: string;
      edited: boolean;
      allergyAcknowledged?: boolean; // doctor saw the allergy warning and prescribes anyway
      sendRxNow?: boolean; // urgent: skip the end-of-day approval and send the prescription right away
      attested?: boolean; // doctor confirms the independent-review statement (ATTESTATION)
    }
  | { kind: "ask"; question: string }
  | { kind: "refer"; reason: string }
  | { kind: "video" }
  | { kind: "order_labs"; tests: string[]; instructions?: string }
  | { kind: "lab_results"; labId?: string; tests?: string[]; results: LabResult[] }
  | { kind: "reply_followup"; text: string }
  | { kind: "set_priority"; urgency: Urgency; reason: string }
  | { kind: "pcp_report_sent" };

function isOpenStatus(s: Case["status"]): boolean {
  return s === "submitted" || s === "in_review" || s === "video_requested";
}

export async function doctorAct(caseId: string, doctorId: string, action: DoctorAction): Promise<Case> {
  let tokens: string[] | undefined;
  let patientName: string | undefined;
  const c = await doctorActInDb(caseId, doctorId, action, (t, name) => {
    tokens = t;
    patientName = name;
  });
  const msg =
    action.kind === "approve" && action.prescription?.trim()
      ? PUSH_MESSAGES.approve_rx
      : action.kind in PUSH_MESSAGES
        ? PUSH_MESSAGES[action.kind as keyof typeof PUSH_MESSAGES]
        : undefined;
  if (msg) {
    const sent = await sendPush(tokens, msg, c.id, c.patientId, patientName);
    const notice = { title: msg.title, at: new Date().toISOString(), result: sent.result, phones: sent.phones };
    return updateDb((db) => {
      const p = db.patients.find((x) => x.id === c.patientId);
      if (p && sent.dead.length) p.pushTokens = p.pushTokens?.filter((t) => !sent.dead.includes(t));
      const fresh = db.cases.find((x) => x.id === c.id)!;
      fresh.lastNotice = notice;
      return fresh;
    });
  }
  return c;
}

function doctorActInDb(
  caseId: string,
  doctorId: string,
  action: DoctorAction,
  onTokens: (t?: string[], name?: string) => void,
): Promise<Case> {
  return updateDb((db) => {
    const c = db.cases.find((x) => x.id === caseId);
    if (!c) throw new CaseError("Case not found", 404, "not_found");
    const doctor = db.doctors.find((d) => d.id === doctorId);
    if (!doctor) throw new CaseError("Unknown doctor", 404, "unknown_doctor");
    const patient = db.patients.find((p) => p.id === c.patientId)!;
    onTokens(patient.pushTokens, patient.name);
    if (!doctor.licensedStates.includes(patient.state)) {
      throw new CaseError("Doctor is not licensed in the patient's state.", 403, "not_licensed");
    }
    const now = new Date().toISOString();
    c.updatedAt = now;
    let detail: string | undefined;

    switch (action.kind) {
      case "open":
        if (c.status === "submitted") c.status = "in_review";
        break;
      case "ask":
        c.status = "needs_info";
        c.pendingQuestion = action.question;
        c.returnedToTopAt = undefined;
        break;
      case "video":
        c.status = "video_requested";
        c.visitType = "video";
        c.videoStartedAt = now;
        break;
      case "refer":
        c.status = "referred";
        c.referralReason = action.reason;
        c.result = {
          doctorId: doctor.id,
          doctorName: doctor.name,
          action: "referred",
          assessment: "Needs in-person care",
          plan: action.reason,
          patientMessage: action.reason,
          signedAt: now,
        };
        break;
      case "order_labs": {
        if (action.tests.length === 0) throw new CaseError("Pick at least one test.", 400, "no_tests");
        c.labs = [
          ...(c.labs ?? []),
          {
            id: newId("lab"),
            lab: LAB_NAME,
            tests: action.tests,
            instructions: action.instructions?.trim() || undefined,
            source: "ordered",
            status: "ordered",
            orderedBy: doctor.name,
            orderedAt: now,
          },
        ];
        if (isOpenStatus(c.status)) {
          c.status = "awaiting_labs";
          c.returnedToTopAt = undefined;
        }
        break;
      }
      case "lab_results": {
        const results = action.results.filter((x) => x.test.trim() && x.value.trim());
        if (results.length === 0) throw new CaseError("Enter at least one result.", 400, "no_results");
        const order = action.labId ? c.labs?.find((l) => l.id === action.labId) : undefined;
        if (action.labId && !order) throw new CaseError("Lab order not found", 404, "lab_not_found");
        if (order) {
          order.results = results;
          order.status = "resulted";
          order.resultedAt = now;
        } else {
          c.labs = [
            ...(c.labs ?? []),
            {
              id: newId("lab"),
              lab: LAB_NAME,
              tests: action.tests?.length ? action.tests : [...new Set(results.map((x) => x.test))],
              source: "outside",
              status: "resulted",
              orderedAt: now,
              results,
              resultedAt: now,
            },
          ];
        }
        const abnormal = results.filter((x) => x.flag !== "normal");
        if (abnormal.length) escalate(c, "watch", `Abnormal lab: ${abnormal.map((x) => x.test).join(", ")}`, now);
        // All ordered labs back: the case returns to the top of the queue with a fresh AI draft.
        if (c.status === "awaiting_labs" && !(c.labs ?? []).some((l) => l.status === "ordered")) {
          c.status = "submitted";
          c.returnedToTopAt = now;
        }
        c.aiDraft = undefined;
        break;
      }
      case "set_priority": {
        if (!["neuro", "red_flag", "watch", "routine"].includes(action.urgency)) {
          throw new CaseError("Unknown priority", 400, "bad_priority");
        }
        if (!action.reason?.trim()) throw new CaseError("Add a short reason for the change.", 400, "reason_required");
        if (action.urgency === c.urgency) break;
        c.priorityChange = { from: c.urgency, to: action.urgency, reason: action.reason.trim(), by: doctor.name, at: now };
        c.urgency = action.urgency;
        c.escalation = undefined; // the doctor's call replaces the automatic one
        if (action.urgency === "neuro") c.visitType = "video";
        break;
      }
      case "reply_followup": {
        if (!followUpOpen(c)) throw new CaseError("The patient has closed this visit.", 409, "visit_closed");
        if (!action.text.trim()) throw new CaseError("Write a reply first.", 400, "empty_reply");
        c.followUps = [...(c.followUps ?? []), { from: "doctor", text: action.text.trim(), at: now, doctorName: doctor.name }];
        break;
      }
      case "pcp_report_sent": {
        if (!c.result?.pcpReportDue) throw new CaseError("No primary care report is due on this case.", 409, "no_pcp_report");
        c.result.pcpReportSentAt ??= now;
        detail = c.result.pcpReportSentAt > c.result.pcpReportDue ? "Sent after the 72-hour deadline" : "Sent within 72 hours";
        break;
      }
      case "approve": {
        if (!action.attested) {
          throw new CaseError("Confirm that you independently reviewed this case before signing.", 400, "attestation_required");
        }
        if (c.urgency === "neuro" && !c.videoStartedAt) {
          throw new CaseError("Neurological cases need a video visit or a referral, not a text result.", 409, "neuro_needs_video");
        }
        if (action.prescription && !historyCompleteForPrescribing(patient)) {
          throw new CaseError("Prescribing needs the patient's full medical and prescription history on file.", 409, "history_incomplete");
        }
        const controlled = action.prescription ? controlledSubstanceIn(action.prescription) : undefined;
        if (controlled) {
          throw new CaseError(
            `"${controlled}" is a controlled substance. This service never prescribes controlled substances. Refer the patient for an in-person visit instead.`,
            409,
            "controlled_substance",
          );
        }
        const conflicts = action.prescription ? prescriptionConflicts(action.prescription, patient.allergies) : [];
        if (conflicts.length && !action.allergyAcknowledged) {
          throw new CaseError(
            `Allergy warning: ${conflicts.map((x) => `${x.drug} is in the ${x.family} family (patient allergy: ${x.allergy})`).join("; ")}.`,
            409,
            "allergy_conflict",
          );
        }
        c.status = "approved";
        c.result = {
          doctorId: doctor.id,
          doctorName: doctor.name,
          action: action.edited ? "edited" : "approved",
          assessment: action.assessment,
          plan: action.plan,
          prescription: action.prescription || undefined,
          patientMessage: action.patientMessage,
          signedAt: now,
          pcpReportDue:
            patient.pcpShareConsent && patient.pcpName ? new Date(Date.now() + 72 * 3600_000).toISOString() : undefined,
          aiDraftUsed: Boolean(c.aiDraft),
          attestation: { text: ATTESTATION, at: now },
        };
        // A prescription goes to the patient's usual pharmacy if they saved one; otherwise they choose in the app.
        const usual = action.prescription ? pharmacyById(patient.preferredPharmacyId) : undefined;
        c.pharmacy = usual ? choiceFor(usual, "usual_pharmacy", now) : undefined;
        c.rxSignoff = action.prescription && action.sendRxNow ? { doctorName: doctor.name, at: now, urgent: true } : undefined;
        detail = [
          action.edited ? "Edited the AI draft" : "Approved the AI draft as written",
          action.prescription ? `Prescription: ${action.prescription}` : undefined,
          action.allergyAcknowledged ? "Allergy warning acknowledged" : undefined,
          "Independent review attested",
        ]
          .filter(Boolean)
          .join(". ");
        break;
      }
    }
    if (action.kind !== "open" || c.status === "in_review") {
      audit(db, {
        actor: { kind: "doctor", id: doctor.id, name: doctor.name },
        caseId: c.id,
        patientId: c.patientId,
        action: `doctor.${action.kind}`,
        detail: detail ?? auditDetail(action),
        at: now,
      });
    }
    return c;
  });
}

function auditDetail(action: DoctorAction): string | undefined {
  switch (action.kind) {
    case "ask":
      return action.question;
    case "refer":
      return action.reason;
    case "order_labs":
      return action.tests.join(", ");
    case "lab_results":
      return `${action.results.length} results entered`;
    case "set_priority":
      return `${action.urgency}: ${action.reason}`;
    case "reply_followup":
      return action.text.slice(0, 140);
    default:
      return undefined;
  }
}

/** Patient accepts the current terms, telehealth consent, AI disclosure and complaint notice. */
export async function acceptLegal(patientId: string, version: string): Promise<void> {
  if (version !== LEGAL_VERSION) throw new CaseError("Those terms are out of date. Please reload the app.", 409, "stale_terms");
  await updateDb((db) => {
    const p = db.patients.find((x) => x.id === patientId);
    if (!p) throw new CaseError("Unknown patient", 404, "unknown_patient");
    if (p.legalAcceptance?.version === version) return;
    const now = new Date().toISOString();
    p.legalAcceptance = { version, acceptedAt: now };
    audit(db, { actor: { kind: "patient", id: p.id, name: p.name }, patientId: p.id, action: "patient.accepted_terms", detail: `Version ${version}`, at: now });
  });
}

/** Write an AI draft for an open case that doesn't have one yet. */
export async function ensureDraft(caseId: string): Promise<void> {
  const db = await readDb();
  const c = db.cases.find((x) => x.id === caseId);
  if (!c || c.status === "approved" || c.status === "referred") return;
  // Stand-in (mock) drafts from an older rule set are rebuilt on open.
  const staleMock = c.aiDraft?.source === "mock" && c.aiDraft.promptVersion !== PROMPT_VERSION;
  if (c.aiDraft && !staleMock) {
    // Drafts written before PubMed evidence was added get it on first open.
    if (c.aiDraft.evidence !== undefined) return;
    const evidence = await evidenceFor(c.aiDraft.differential.map((d) => d.condition));
    await updateDb((db2) => {
      const saved = db2.cases.find((x) => x.id === caseId);
      if (saved?.aiDraft && saved.aiDraft.evidence === undefined) saved.aiDraft.evidence = evidence;
    });
    return;
  }
  const patient = db.patients.find((p) => p.id === c.patientId);
  if (!patient) return;
  const draft = await draftCase(c, patient);
  await updateDb((db2) => {
    const saved = db2.cases.find((x) => x.id === caseId);
    if (saved && (!saved.aiDraft || staleMock)) saved.aiDraft = draft;
  });
}
