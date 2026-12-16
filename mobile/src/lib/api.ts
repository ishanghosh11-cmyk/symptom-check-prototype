// Talks to the doctor dashboard's API. Set EXPO_PUBLIC_API_URL in mobile/.env to your computer's address,
// for example http://192.168.1.20:3000, so the phone can reach it on the same Wi-Fi.
export const API_URL = process.env.EXPO_PUBLIC_API_URL ?? "http://localhost:3000";

export type CaseStatus = "submitted" | "in_review" | "needs_info" | "video_requested" | "awaiting_labs" | "approved" | "referred";

export interface LabOrder {
  id: string;
  lab: string;
  tests: string[];
  instructions?: string;
  source: "ordered" | "outside";
  status: "ordered" | "resulted";
  results?: { test: string; value: string; unit: string; range: string; flag: "normal" | "high" | "low" | "abnormal" | "critical" }[];
}

export type Sex = "female" | "male" | "intersex";

export interface TestPatient {
  id: string;
  name: string;
  state: string;
  sex: Sex | null; // biological sex at birth
  genderIdentity: string | null; // optional, kept apart from sex at birth
  adult: boolean; // 18 or older: the app is adults-only
  testScenario: string | null;
  freeVisitsLeft: number;
  historyComplete: boolean;
  termsAccepted: boolean; // accepted the current terms, telehealth consent and AI notice
  aiDisclosureAccepted: boolean; // tapped "I understand" on the current AI disclosure screen
}

export interface HealthHistory {
  genderIdentity: string;
  allergies: string[];
  noKnownAllergies: boolean;
  medications: string[];
  conditions: string[];
  pastHistory: string;
  prescriptionHistory: string;
  familyHistory: string;
  pcpName: string;
  pcpShareConsent: boolean;
  missing: string[];
}

export interface Pharmacy {
  id: string;
  name: string;
  kind: "pickup" | "mail";
  address: string;
  phone: string;
  hours: string;
}

export interface PharmacyChoice {
  pharmacyId: string;
  name: string;
  kind: "pickup" | "mail";
  address: string;
  phone: string;
  chosenAt: string;
  how: "patient_chose" | "usual_pharmacy" | "patient_entered";
}

export interface Prescription {
  caseId: string;
  chiefComplaint: string;
  prescription: string;
  doctorName: string;
  signedAt: string;
  pharmacy: PharmacyChoice | null;
  signedOffAt: string | null;
  // needs_pharmacy: pick one. awaiting_signoff: your doctor approves prescriptions at the end of the day. sent: done.
  status: "needs_pharmacy" | "awaiting_signoff" | "sent";
}

export interface PrescriptionList {
  prescriptions: Prescription[];
  pharmacies: Pharmacy[];
  usualPharmacyId: string | null;
}

/** A photo or video the patient added to a visit. */
export interface Attachment {
  id: string;
  kind: "photo" | "video";
  mime: string;
  size: number;
  at: string;
}

/** A photo or video picked on the phone, not sent yet. */
export interface PickedMedia {
  uri: string;
  kind: "photo" | "video";
  mime: string;
  name: string;
  size?: number;
  file?: Blob; // web only
}

export interface PatientCase {
  id: string;
  chiefComplaint: string;
  status: CaseStatus;
  urgency: "neuro" | "red_flag" | "watch" | "routine";
  visitType: "text" | "video";
  fee: number;
  answers: { question: string; answer: string; askedBy: "intake" | "doctor" }[];
  attachments?: Attachment[];
  pendingQuestion?: string;
  referralReason?: string;
  labs?: LabOrder[];
  followUps?: { from: "patient" | "doctor"; text: string; at: string; doctorName?: string; urgent?: boolean }[];
  escalation?: { to: "neuro" | "red_flag" | "watch" | "routine"; at: string };
  patientClosedAt?: string;
  pharmacy?: PharmacyChoice;
  rxSignoff?: { at: string };
  result?: {
    doctorName: string;
    assessment: string;
    plan: string;
    prescription?: string;
    patientMessage: string;
    signedAt: string;
  };
  createdAt: string;
}

export class ApiError extends Error {
  constructor(
    message: string,
    public code?: string,
  ) {
    super(message);
  }
}

// The signed-in patient's pass, sent with every request. The server only shows that patient's own records.
let authToken: string | null = null;
export function setAuthToken(token: string | null) {
  authToken = token;
}

/** Address and sign-in header for showing one of the patient's own photos. */
export function attachmentSource(caseId: string, attId: string) {
  return {
    uri: `${API_URL}/api/cases/${caseId}/attachments/${attId}`,
    headers: authToken ? { authorization: `Bearer ${authToken}` } : undefined,
  };
}

/**
 * Sends one photo or video. Uses XMLHttpRequest, not fetch: the app's fetch (Expo's) can't send a file from the
 * phone by its address, but React Native's XMLHttpRequest streams it straight from disk.
 */
function uploadAttachment(caseId: string, m: PickedMedia): Promise<Attachment> {
  const form = new FormData();
  if (m.file) form.append("file", m.file, m.name);
  else form.append("file", { uri: m.uri, name: m.name, type: m.mime } as unknown as Blob);
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", `${API_URL}/api/cases/${caseId}/attachments`);
    if (authToken) xhr.setRequestHeader("authorization", `Bearer ${authToken}`);
    xhr.timeout = 5 * 60_000;
    xhr.onload = () => {
      let body: { error?: string; code?: string } = {};
      try {
        body = JSON.parse(xhr.responseText);
      } catch {
        // not JSON (e.g. a proxy error page)
      }
      if (xhr.status >= 200 && xhr.status < 300) resolve(body as Attachment);
      else reject(new ApiError(body.error ?? `Upload failed (${xhr.status})`, body.code));
    };
    const offline = () => reject(new ApiError(`Couldn't send that ${m.kind}. Check your internet and try again.`));
    xhr.onerror = offline;
    xhr.ontimeout = offline;
    xhr.send(form);
  });
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${API_URL}${path}`, {
      ...init,
      headers: {
        "content-type": "application/json",
        ...(authToken ? { authorization: `Bearer ${authToken}` } : {}),
        ...(init?.headers ?? {}),
      },
    });
  } catch {
    throw new ApiError(`Can't reach the server at ${API_URL}. Is the dashboard running, and is your phone on the same Wi-Fi?`);
  }
  const body = (await res.json().catch(() => ({}))) as { error?: string; code?: string };
  if (!res.ok) throw new ApiError(body.error ?? `Request failed (${res.status})`, body.code);
  return body as T;
}

export const api = {
  signIn: (code: string) =>
    request<{ token: string; patient: TestPatient }>("/api/session", { method: "POST", body: JSON.stringify({ code }) }),
  me: () => request<TestPatient>("/api/session"),
  casesFor: (patientId: string) => request<PatientCase[]>(`/api/patients/${patientId}/cases`),
  questions: (complaint: string, bodyArea?: string) =>
    request<{ questions: string[] }>("/api/intake/questions", {
      method: "POST",
      body: JSON.stringify({ complaint, bodyArea }),
    }),
  submit: (input: { patientId: string; chiefComplaint: string; bodyArea?: string; answers: { question: string; answer: string }[]; sex?: Sex; inTexas: boolean }) =>
    request<PatientCase>("/api/cases", { method: "POST", body: JSON.stringify(input) }),
  history: (patientId: string) => request<HealthHistory>(`/api/patients/${patientId}/history`),
  saveHistory: (patientId: string, h: Omit<HealthHistory, "missing">) =>
    request<HealthHistory>(`/api/patients/${patientId}/history`, { method: "PUT", body: JSON.stringify(h) }),
  acceptAiDisclosure: (patientId: string, version: string) =>
    request<{ ok: true }>(`/api/patients/${patientId}/ai-disclosure`, { method: "POST", body: JSON.stringify({ version }) }),
  intakeStatus: () => request<{ open: boolean; reason?: "paused" | "full"; message?: string }>("/api/intake/status"),
  acceptTerms: (patientId: string, version: string) =>
    request<{ ok: true }>(`/api/patients/${patientId}/consent`, { method: "POST", body: JSON.stringify({ version }) }),
  savePushToken: (patientId: string, token: string) =>
    request<{ ok: true }>(`/api/patients/${patientId}/push-token`, { method: "POST", body: JSON.stringify({ token }) }),
  getCase: (id: string) => request<PatientCase>(`/api/cases/${id}`),
  followUp: (id: string, text: string) =>
    request<PatientCase>(`/api/cases/${id}/followup`, { method: "POST", body: JSON.stringify({ text }) }),
  close: (id: string) => request<PatientCase>(`/api/cases/${id}/close`, { method: "POST" }),
  prescriptions: (patientId: string) => request<PrescriptionList>(`/api/patients/${patientId}/prescriptions`),
  choosePharmacy: (caseId: string, pharmacyId: string, makeUsual: boolean) =>
    request<Prescription>(`/api/cases/${caseId}/pharmacy`, { method: "POST", body: JSON.stringify({ pharmacyId, makeUsual }) }),
  /** Any pharmacy the patient types in themselves. */
  chooseOtherPharmacy: (caseId: string, other: { name: string; address: string; phone: string }) =>
    request<Prescription>(`/api/cases/${caseId}/pharmacy`, { method: "POST", body: JSON.stringify({ other }) }),
  upload: uploadAttachment,
  removeAttachment: (caseId: string, attId: string) =>
    request<{ ok: true }>(`/api/cases/${caseId}/attachments/${attId}`, { method: "DELETE" }),
  answer: (id: string, answer: string) =>
    request<PatientCase>(`/api/cases/${id}/answer`, { method: "POST", body: JSON.stringify({ answer }) }),
};
