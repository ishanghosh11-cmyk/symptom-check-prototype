// Starter safety checks beyond allergies: drug interactions with what the patient already takes, and
// pregnancy. A real launch should use a licensed interaction database.
import type { PatientProfile } from "./types";

interface Rule {
  applies: (p: PatientProfile) => boolean;
  drugs: string[]; // lower case, matched inside the drug name or prescription text
  warning: string;
}

const takes = (p: PatientProfile, re: RegExp) => p.medications.some((m) => re.test(m));
const has = (p: PatientProfile, re: RegExp) => p.conditions.some((c) => re.test(c)) || re.test(p.pastHistory);

const RULES: Rule[] = [
  {
    applies: (p) => takes(p, /warfarin|coumadin|apixaban|eliquis|rivaroxaban|xarelto/i),
    drugs: ["ibuprofen", "naproxen", "aspirin", "ketorolac", "diclofenac", "meloxicam", "advil", "motrin", "aleve"],
    warning: "Blood thinner: NSAIDs raise bleeding risk",
  },
  {
    applies: (p) => takes(p, /warfarin|coumadin/i),
    drugs: ["azithromycin", "clarithromycin", "ciprofloxacin", "levofloxacin", "sulfamethoxazole", "bactrim", "fluconazole", "metronidazole", "doxycycline", "amoxicillin-clavulanate"],
    warning: "Warfarin: this antibiotic can raise the INR; recheck INR",
  },
  {
    applies: (p) => has(p, /pregnan/i),
    drugs: ["ibuprofen", "naproxen", "aspirin", "ketorolac", "advil", "motrin", "aleve", "doxycycline", "minocycline", "tetracycline", "ciprofloxacin", "levofloxacin", "losartan", "lisinopril", "warfarin"],
    warning: "Pregnancy: avoid",
  },
  {
    applies: (p) => has(p, /pregnan/i),
    drugs: ["pseudoephedrine", "prednisone", "benzonatate"],
    warning: "Pregnancy: use only if clearly needed",
  },
  {
    applies: (p) => takes(p, /lisinopril|enalapril|ramipril|benazepril/i),
    drugs: ["losartan", "valsartan"],
    warning: "Already on an ACE inhibitor: switch, don't add",
  },
  {
    applies: (p) => has(p, /high blood pressure|hypertension|atrial fibrillation|heart/i),
    drugs: ["pseudoephedrine", "phenylephrine"],
    warning: "Heart or blood pressure condition: decongestants can raise blood pressure and heart rate",
  },
  {
    applies: (p) => has(p, /diabetes/i),
    drugs: ["prednisone"],
    warning: "Diabetes: steroids raise blood sugar; tell the patient to check it",
  },
];

export function safetyWarnings(drugText: string, p: PatientProfile): string[] {
  const t = drugText.toLowerCase();
  if (!t.trim()) return [];
  return RULES.filter((r) => r.applies(p) && r.drugs.some((d) => t.includes(d))).map((r) => r.warning);
}
