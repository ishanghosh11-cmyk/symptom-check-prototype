// Holds the signed-in test patient and the visit being filled in, across the intake screens.
import { createContext, useContext, useMemo, useState, type ReactNode } from "react";
import type { TestPatient } from "./api";

export interface VisitDraft {
  complaint: string;
  bodyArea?: string;
  answers: { question: string; answer: string }[];
}

const EMPTY: VisitDraft = { complaint: "", answers: [] };

interface Ctx {
  patient: TestPatient | null;
  setPatient: (p: TestPatient | null) => void;
  draft: VisitDraft;
  setDraft: (d: VisitDraft) => void;
  resetDraft: () => void;
  // Consent is asked once per app session, not every time you switch test patients.
  consented: boolean;
  setConsented: (v: boolean) => void;
}

const VisitContext = createContext<Ctx | null>(null);

export function VisitProvider({ children }: { children: ReactNode }) {
  const [patient, setPatient] = useState<TestPatient | null>(null);
  const [draft, setDraft] = useState<VisitDraft>(EMPTY);
  const [consented, setConsented] = useState(false);
  const value = useMemo(
    () => ({ patient, setPatient, draft, setDraft, resetDraft: () => setDraft(EMPTY), consented, setConsented }),
    [patient, draft, consented],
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
