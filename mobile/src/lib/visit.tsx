// Holds the signed-in test patient and the visit being filled in, across the intake screens.
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { api, setAuthToken, type PickedMedia, type TestPatient } from "./api";
import { loadSessions, saveSessions, type SavedSession } from "./session";

export interface VisitDraft {
  complaint: string;
  bodyArea?: string;
  answers: { question: string; answer: string }[];
  media?: PickedMedia[]; // photos or videos to send with the visit
}

const EMPTY: VisitDraft = { complaint: "", answers: [] };

interface Ctx {
  patient: TestPatient | null;
  /** Updates the signed-in patient's details (free visits left, history complete...). */
  setPatient: (p: TestPatient) => void;
  /** Patients already signed in on this phone. */
  saved: SavedSession[];
  /** Signs in with a private patient code. Throws ApiError if the code is wrong. */
  signIn: (code: string) => Promise<TestPatient>;
  /** Switches to a patient already signed in on this phone. Returns false if this phone never signed in as them. */
  switchTo: (patientId: string) => boolean;
  /** Removes a patient from this phone. */
  forget: (patientId: string) => void;
  draft: VisitDraft;
  setDraft: (d: VisitDraft) => void;
  resetDraft: () => void;
  // Consent is asked once per app session, not every time you switch test patients.
  consented: boolean;
  setConsented: (v: boolean) => void;
}

const VisitContext = createContext<Ctx | null>(null);

export function VisitProvider({ children }: { children: ReactNode }) {
  const [patient, setPatientState] = useState<TestPatient | null>(null);
  const [saved, setSaved] = useState<SavedSession[]>([]);
  const [draft, setDraft] = useState<VisitDraft>(EMPTY);
  const [consented, setConsented] = useState(false);

  useEffect(() => {
    void loadSessions().then(setSaved);
  }, []);

  const store = useCallback((next: SavedSession[]) => {
    setSaved(next);
    void saveSessions(next);
  }, []);

  const signIn = useCallback(
    async (code: string) => {
      const out = await api.signIn(code.trim());
      setAuthToken(out.token);
      setPatientState(out.patient);
      store([{ patient: out.patient, token: out.token }, ...saved.filter((x) => x.patient.id !== out.patient.id)]);
      return out.patient;
    },
    [saved, store],
  );

  const switchTo = useCallback(
    (patientId: string) => {
      const s = saved.find((x) => x.patient.id === patientId);
      if (!s) return false;
      setAuthToken(s.token);
      setPatientState(s.patient);
      return true;
    },
    [saved],
  );

  const forget = useCallback(
    (patientId: string) => {
      store(saved.filter((x) => x.patient.id !== patientId));
      if (patient?.id === patientId) {
        setAuthToken(null);
        setPatientState(null);
      }
    },
    [saved, store, patient],
  );

  const setPatient = useCallback(
    (p: TestPatient) => {
      setPatientState(p);
      store(saved.map((x) => (x.patient.id === p.id ? { ...x, patient: p } : x)));
    },
    [saved, store],
  );

  const value = useMemo(
    () => ({ patient, setPatient, saved, signIn, switchTo, forget, draft, setDraft, resetDraft: () => setDraft(EMPTY), consented, setConsented }),
    [patient, setPatient, saved, signIn, switchTo, forget, draft, consented],
  );
  return <VisitContext.Provider value={value}>{children}</VisitContext.Provider>;
}

export function useVisit(): Ctx {
  const ctx = useContext(VisitContext);
  if (!ctx) throw new Error("useVisit must be used inside VisitProvider");
  return ctx;
}

// Fixed safety lists. These are rules, not AI, so they always fire.
export const EMERGENCY_SIGNS = [
  "Chest pain or pressure",
  "Trouble breathing or can't speak in full sentences",
  "Face drooping, arm weakness, or slurred speech",
  "Fainting or a seizure",
  "Severe bleeding",
  "Thoughts of hurting yourself or someone else",
];

export const BODY_AREAS: { id: string; label: string }[] = [
  { id: "head_throat", label: "Head, nose or throat" },
  { id: "chest_breathing", label: "Chest or breathing" },
  { id: "skin_allergy", label: "Skin or allergies" },
  { id: "stomach", label: "Stomach" },
  { id: "nerves", label: "Numbness, dizziness or headache" },
  { id: "bones_joints", label: "Bones, joints or muscles" },
  { id: "general", label: "Whole body (fever, tired)" },
];
