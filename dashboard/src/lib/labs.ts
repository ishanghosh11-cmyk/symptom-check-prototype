// Lab work for the prototype. Orders go to Quest Diagnostics on paper only: there is no live Quest
// connection yet (that needs a Quest account, an ordering-provider setup and an electronic interface).
// Results are typed in by the doctor or staff, or filled with sample values for testing.
import type { LabOrder, LabResult } from "./types";

export const LAB_NAME = "Quest Diagnostics";
export const LAB_LOCATOR_URL = "https://appointment.questdiagnostics.com/patient/find-location";

export interface LabTest {
  name: string;
  why: string; // shown as a hint to the doctor
  sample: LabResult[]; // prototype only: "Fill sample results"
}

const r = (test: string, value: string, unit: string, range: string, flag: LabResult["flag"] = "normal"): LabResult => ({
  test,
  value,
  unit,
  range,
  flag,
});

export const LAB_CATALOG: LabTest[] = [
  {
    name: "CBC with differential",
    why: "Infection, anemia, low platelets (nosebleeds, bruising)",
    sample: [
      r("WBC", "7.2", "x10^3/uL", "3.8-10.8"),
      r("Hemoglobin", "13.9", "g/dL", "11.7-15.5"),
      r("Platelets", "245", "x10^3/uL", "140-400"),
      r("Eosinophils", "6", "%", "0-5", "high"),
    ],
  },
  {
    name: "Comprehensive metabolic panel (CMP)",
    why: "Kidneys, liver, electrolytes, glucose",
    sample: [
      r("Glucose", "92", "mg/dL", "65-99"),
      r("Creatinine", "0.86", "mg/dL", "0.50-1.10"),
      r("Potassium", "4.1", "mmol/L", "3.5-5.3"),
      r("ALT", "22", "U/L", "6-29"),
    ],
  },
  {
    name: "Strep A throat culture",
    why: "Sore throat with fever and no cough",
    sample: [r("Group A Strep culture", "Negative", "", "Negative")],
  },
  {
    name: "Flu A/B and COVID-19 PCR",
    why: "Fever, body aches, exposure",
    sample: [r("Influenza A", "Not detected", "", "Not detected"), r("Influenza B", "Not detected", "", "Not detected"), r("SARS-CoV-2", "Not detected", "", "Not detected")],
  },
  {
    name: "Mono test (heterophile antibody)",
    why: "Sore throat, fatigue, swollen glands",
    sample: [r("Heterophile antibody", "Negative", "", "Negative")],
  },
  {
    name: "C-reactive protein (CRP)",
    why: "Inflammation or bacterial infection",
    sample: [r("CRP", "2.1", "mg/L", "<8.0")],
  },
  {
    name: "Total IgE",
    why: "Allergy and asthma work-up",
    sample: [r("IgE, total", "310", "kU/L", "<114", "high")],
  },
  {
    name: "Food allergy panel (specific IgE)",
    why: "Reactions to foods such as shellfish or nuts",
    sample: [r("Shrimp IgE", "8.4", "kU/L", "<0.10", "high"), r("Peanut IgE", "<0.10", "kU/L", "<0.10")],
  },
  {
    name: "Environmental allergy panel (specific IgE)",
    why: "Seasonal or year-round allergies",
    sample: [r("Oak IgE", "3.2", "kU/L", "<0.10", "high"), r("Dust mite IgE", "0.45", "kU/L", "<0.10", "high"), r("Cat dander IgE", "<0.10", "kU/L", "<0.10")],
  },
  {
    name: "PT/INR",
    why: "Bleeding or frequent nosebleeds",
    sample: [r("PT", "11.8", "sec", "9.0-11.5", "high"), r("INR", "1.1", "", "0.9-1.1")],
  },
  {
    name: "Hemoglobin A1c",
    why: "Diabetes",
    sample: [r("Hemoglobin A1c", "5.4", "%", "<5.7")],
  },
];

export function sampleResults(tests: string[]): LabResult[] {
  return tests.flatMap((t) => LAB_CATALOG.find((x) => x.name === t)?.sample ?? [r(t, "", "", "")]);
}

export function blankResults(tests: string[]): LabResult[] {
  return tests.flatMap((t) => (LAB_CATALOG.find((x) => x.name === t)?.sample ?? [r(t, "", "", "")]).map((s) => ({ ...s, value: "", flag: "normal" as const })));
}

// ---------- Lab tracker: every order has a deadline, and nothing falls through the cracks ----------
// Results are expected within LAB_RESULT_DAYS of the order. Once results are in, the doctor must review them
// within REVIEW_HOURS for how serious they are. Past either deadline, the order shows as overdue.

export const LAB_RESULT_DAYS = 7;
export const REVIEW_HOURS = { critical: 1, abnormal: 24, normal: 72 } as const;

export type LabSeverity = keyof typeof REVIEW_HOURS;
export type LabStage = "waiting_results" | "needs_review" | "reviewed";

export interface LabTracking {
  stage: LabStage;
  severity?: LabSeverity; // once resulted: critical, abnormal or normal
  overdue: boolean;
  deadline?: string; // results due by (waiting), or review due by (needs review)
  state: "critical" | "abnormal" | "normal" | "overdue" | "pending"; // the one word the tracker shows
}

export function labSeverity(results: LabResult[] = []): LabSeverity {
  if (results.some((r) => r.flag === "critical")) return "critical";
  if (results.some((r) => r.flag !== "normal")) return "abnormal";
  return "normal";
}

export function trackLab(l: LabOrder, now = Date.now()): LabTracking {
  if (l.status !== "resulted") {
    const deadline = l.dueBy ?? new Date(new Date(l.orderedAt).getTime() + LAB_RESULT_DAYS * 86_400_000).toISOString();
    const overdue = now > new Date(deadline).getTime();
    return { stage: "waiting_results", overdue, deadline, state: overdue ? "overdue" : "pending" };
  }
  const severity = labSeverity(l.results);
  if (l.reviewedAt) return { stage: "reviewed", severity, overdue: false, state: severity };
  const deadline = new Date(new Date(l.resultedAt ?? l.orderedAt).getTime() + REVIEW_HOURS[severity] * 3600_000).toISOString();
  const overdue = now > new Date(deadline).getTime();
  return { stage: "needs_review", severity, overdue, deadline, state: overdue ? "overdue" : severity };
}

/** Time left (or how late) in plain words. */
export function timeLeft(deadline: string, now = Date.now()): string {
  const ms = new Date(deadline).getTime() - now;
  const abs = Math.abs(ms);
  const words = abs < 3600_000 ? `${Math.max(1, Math.round(abs / 60_000))} min` : abs < 48 * 3600_000 ? `${Math.round(abs / 3600_000)} h` : `${Math.round(abs / 86_400_000)} days`;
  return ms >= 0 ? `${words} left` : `${words} late`;
}
