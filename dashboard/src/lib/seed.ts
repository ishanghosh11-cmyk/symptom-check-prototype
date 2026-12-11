// Made-up patients, doctors and cases for the prototype. None of these people are real.
import type { Db } from "./types";

const hoursAgo = (h: number) => new Date(Date.now() - h * 3600_000).toISOString();

export function seedDb(): Db {
  return {
    doctors: [
      {
        id: "doc-er",
        name: "Dr. Test ER",
        credentials: "MD, Emergency Medicine (TX license, test)",
        specialty: "general",
        licensedStates: ["TX"],
      },
      {
        id: "doc-allergy",
        name: "Dr. Test Allergist",
        credentials: "MD, Allergy & Immunology (TX license, test)",
        specialty: "allergy_immunology",
        licensedStates: ["TX"],
      },
    ],
    patients: [
      {
        id: "pt-ana",
        name: "Ana Test",
        dateOfBirth: "1994-04-12",
        sex: "female",
        state: "TX",
        allergies: ["penicillin"],
        medications: ["cetirizine 10 mg daily"],
        conditions: ["seasonal allergies"],
        pastHistory: "Seasonal allergic rhinitis since childhood. No surgeries. No hospitalizations.",
        prescriptionHistory: "Fluticasone nasal spray (2024), cetirizine OTC.",
        pcpName: "Dr. Sample Primary",
        pcpShareConsent: true,
        freeVisitsUsed: 1,
      },
      {
        id: "pt-marcus",
        name: "Marcus Test",
        dateOfBirth: "1988-09-30",
        sex: "male",
        state: "TX",
        allergies: [],
        medications: ["albuterol inhaler as needed"],
        conditions: ["mild persistent asthma"],
        pastHistory: "Asthma diagnosed age 9. Last ER visit for asthma 2023.",
        prescriptionHistory: "Albuterol HFA, budesonide-formoterol (2023).",
        pcpShareConsent: false,
        freeVisitsUsed: 5,
      },
      {
        id: "pt-jo",
        name: "Jo Test",
        dateOfBirth: "2001-01-20",
        sex: "other",
        state: "TX",
        allergies: [],
        medications: [],
        conditions: [],
        pastHistory: "",
        prescriptionHistory: "",
        pcpShareConsent: false,
        freeVisitsUsed: 0,
      },
    ],
    cases: [
      {
        id: "case-1001",
        patientId: "pt-ana",
        chiefComplaint: "Sore throat, runny nose and cough for 3 days",
        bodyArea: "head_throat",
        status: "submitted",
        urgency: "routine",
        specialty: "general",
        visitType: "text",
        fee: 0,
        answers: [
          { question: "When did this start?", answer: "3 days ago", askedBy: "intake", at: hoursAgo(5) },
          { question: "Do you have a fever? If so, how high?", answer: "99.8 last night", askedBy: "intake", at: hoursAgo(5) },
          { question: "How bad is it from 1 to 10?", answer: "4", askedBy: "intake", at: hoursAgo(5) },
          { question: "Anyone around you sick?", answer: "My roommate had a cold last week", askedBy: "intake", at: hoursAgo(5) },
        ],
        createdAt: hoursAgo(5),
        updatedAt: hoursAgo(5),
      },
      {
        id: "case-1002",
        patientId: "pt-marcus",
        chiefComplaint: "Asthma flaring, using my rescue inhaler more, some wheezing at night",
        bodyArea: "chest_breathing",
        status: "submitted",
        urgency: "red_flag",
        specialty: "allergy_immunology",
        visitType: "text",
        fee: 15,
        answers: [
          { question: "How many times a day are you using your rescue inhaler?", answer: "4 or 5 times a day the last 2 days", askedBy: "intake", at: hoursAgo(2) },
          { question: "Can you speak in full sentences?", answer: "Yes", askedBy: "intake", at: hoursAgo(2) },
          { question: "Any fever or colored mucus?", answer: "No fever, clear mucus", askedBy: "intake", at: hoursAgo(2) },
        ],
        createdAt: hoursAgo(2),
        updatedAt: hoursAgo(2),
      },
    ],
  };
}
