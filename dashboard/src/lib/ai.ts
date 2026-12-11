// AI jobs from the design doc: (1) ask follow-up questions, (2) write the summary and (3) draft a possible
// assessment FOR THE DOCTOR ONLY. Patients never see an unreviewed AI draft.
//
// With ANTHROPIC_API_KEY set, this calls Claude. Without it, it falls back to a simple rule-based mock so the
// prototype runs offline. Only made-up patients until a Business Associate Agreement is signed.
import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { medsFor } from "./meds";
import { z } from "zod";
import { evidenceFor } from "./evidence";
import { ageOf, mentions } from "./rules";
import type { AiDraft, Case, PatientProfile, Specialty } from "./types";

const MODEL = "claude-opus-5-5";
export const PROMPT_VERSION = "2026-12-11.5";

const client = process.env.ANTHROPIC_API_KEY ? new Anthropic() : null;

// ---------- 1. Follow-up questions ----------

const QuestionsSchema = z.object({
  questions: z.array(z.string()).describe("5 to 8 short questions, one idea each, plain language"),
});

const SYSTEM_QUESTIONS = `You help a telehealth intake form. A patient has described a symptom.
Write 5 to 8 short follow-up questions a careful doctor would want answered, following a standard history:
onset, location, duration, character, what makes it better or worse, and associated symptoms.
Ask for a pain scale from 1 to 10 only when the patient describes pain (for example sore throat, headache, ear or stomach pain).
Never ask for a pain scale about a fever: ask for the highest temperature and how it was measured instead.
Use plain words a patient understands. Never suggest a diagnosis. Never give advice.`;

export async function intakeQuestions(complaint: string, bodyArea?: string): Promise<string[]> {
  if (client) {
    try {
      const res = await client.beta.messages.parse({
        model: MODEL,
        max_tokens: 4000,
        betas: ["server-side-fallback-2026-07-01"],
        fallbacks: "default",
        output_config: { effort: "low", format: betaZodOutputFormat(QuestionsSchema) },
        system: SYSTEM_QUESTIONS,
        messages: [{ role: "user", content: `Body area: ${bodyArea ?? "not given"}\nPatient's words: ${complaint}` }],
      });
      if (res.stop_reason !== "refusal" && res.parsed_output?.questions.length) {
        return res.parsed_output.questions.slice(0, 8);
      }
    } catch (err) {
      console.error("intakeQuestions: falling back to mock", err);
    }
  }
  return mockQuestions(complaint);
}

const PAIN_WORDS = /(pain|ache|hurt|sore|cramp|burn|throb|tender|sting)/;

function mockQuestions(complaint: string): string[] {
  const t = complaint.toLowerCase();
  const base = ["When did this start?", "Is it getting better, worse, or staying the same?"];
  // A pain scale only makes sense for pain, never for a fever.
  if (PAIN_WORDS.test(t)) base.push("How bad is the pain from 1 to 10?");
  base.push(
    /(fever|temperature|chills)/.test(t)
      ? "What is the highest temperature you measured, and how (mouth, ear, forehead)?"
      : "Do you have a fever? If so, how high?",
    "What have you tried so far, and did it help?",
  );
  if (/(asthma|wheez|inhaler|breath|cough)/.test(t)) {
    base.push(
      "How many times a day are you using your rescue inhaler?",
      "Can you speak in full sentences without stopping to breathe?",
      "Do you use a nebulizer at home?",
    );
  } else if (/(allerg|sneez|itch|hives|rash)/.test(t)) {
    base.push("Did anything new come into contact with you (food, soap, pet, plant)?", "Any swelling of the lips, tongue or throat?");
  } else {
    base.push("Is anyone around you sick with something similar?", "Any body aches, chills or loss of appetite?");
  }
  return base;
}

// ---------- 2 + 3. Summary and draft for the doctor ----------

const DraftSchema = z.object({
  summary: z.string().describe("History of present illness in 3 to 5 sentences, for a doctor"),
  redFlags: z.array(z.string()).describe("Worrying findings; empty if none"),
  differential: z
    .array(
      z.object({
        condition: z.string(),
        likelihood: z.enum(["high", "medium", "low"]),
        reasoning: z.string().describe("Which of the patient's answers support or argue against it"),
        medications: z
          .array(
            z.object({
              name: z.string(),
              dose: z.string().describe("Usual adult dose, route, frequency and duration"),
              note: z.string().optional().describe("When to use it or what to watch for"),
              alternative: z.string().optional().describe("What to use instead if the patient is allergic"),
            }),
          )
          .describe("Usual first-line medications for this condition, avoiding the patient's allergies; empty if none should be given by text"),
      }),
    )
    .describe("3 to 5 possible conditions, most likely first"),
  suggestedPlan: z.string().describe("A suggested plan for the doctor to accept or edit"),
  patientMessage: z.string().describe("Draft wording for the patient, only sent if the doctor approves it"),
  suggestedSpecialty: z.enum(["general", "allergy_immunology", "pediatrics", "cardiology"]),
});

const SYSTEM_DRAFT = `You prepare a case for a licensed physician reviewing an asynchronous telehealth visit in Texas.
The physician makes every decision and can see the patient's raw answers beside your work.
Write a short clinical summary, list red flags, and give a ranked list of possible conditions with the reasoning
from the patient's own answers, so the physician can check it. Suggest a plan and a patient-facing message
for the physician to edit. For each possible condition, suggest usual first-line medications with adult doses,
avoiding the patient's listed allergies and noting interactions with their current medications. If information is missing, say what is missing rather than guessing.
Neurological symptoms, falls and orthopedic problems are referred out or seen by video, never managed by text.`;

export async function draftCase(c: Case, patient: PatientProfile): Promise<AiDraft> {
  const draft = await writeDraft(c, patient);
  // Attach PubMed evidence so the doctor can check the reasoning against published guidance.
  const evidence = await evidenceFor(draft.differential.map((d) => d.condition));
  return { ...draft, evidence };
}

async function writeDraft(c: Case, patient: PatientProfile): Promise<AiDraft> {
  const now = new Date().toISOString();
  if (client) {
    try {
      const res = await client.beta.messages.parse({
        model: MODEL,
        max_tokens: 16000,
        betas: ["server-side-fallback-2026-07-01"],
        fallbacks: "default",
        output_config: { effort: "medium", format: betaZodOutputFormat(DraftSchema) },
        system: SYSTEM_DRAFT,
        messages: [{ role: "user", content: caseText(c, patient) }],
      });
      if (res.stop_reason !== "refusal" && res.parsed_output) {
        return { ...res.parsed_output, source: "claude", model: res.model, promptVersion: PROMPT_VERSION, createdAt: now };
      }
    } catch (err) {
      console.error("draftCase: falling back to mock", err);
    }
  }
  return mockDraft(c, patient, now);
}

function caseText(c: Case, p: PatientProfile): string {
  return [
    `Patient: ${ageOf(p)} years old, ${p.sex ?? "sex not given"}, located in ${p.state}`,
    `Allergies: ${p.allergies.join(", ") || "none reported"}`,
    `Medications: ${p.medications.join(", ") || "none"}`,
    `Conditions: ${p.conditions.join(", ") || "none"}`,
    `Past history: ${p.pastHistory || "not provided"}`,
    `Prescription history: ${p.prescriptionHistory || "not provided"}`,
    `Family history: ${p.familyHistory || "not provided"}`,
    ``,
    `Chief complaint: ${c.chiefComplaint}`,
    `Body area: ${c.bodyArea ?? "not given"}`,
    ...c.answers.map((a) => `Q (${a.askedBy}): ${a.question}\nA: ${a.answer}`),
    ...(c.labs ?? []).map((l) =>
      l.results
        ? `Lab results (${l.lab}): ${l.results.map((x) => `${x.test} ${x.value} ${x.unit} (ref ${x.range}, ${x.flag})`).join("; ")}`
        : `Lab ordered, no results yet: ${l.tests.join(", ")}`,
    ),
  ].join("\n");
}

function mockDraft(c: Case, p: PatientProfile, now: string): AiDraft {
  const t = [c.chiefComplaint, ...c.answers.map((a) => a.answer)].join(" ").toLowerCase();
  let differential: AiDraft["differential"];
  let plan: string;
  let specialty: Specialty = "general";
  if (c.urgency === "neuro") {
    differential = [
      { condition: "Neurological symptom needing live evaluation", likelihood: "high", reasoning: "Rule-flagged neurological complaint; text-only care is not allowed." },
      { condition: "Peripheral nerve compression", likelihood: "medium", reasoning: "Possible with one-sided hand numbness; needs an exam." },
      { condition: "Transient ischemic attack or stroke", likelihood: "low", reasoning: "Must be ruled out on video; any face droop, speech or arm weakness means 911." },
    ];
    plan = "Start a video visit now. Refer to the ER if any stroke signs, sudden onset, or worsening.";
  } else if (/(asthma|wheez|inhaler|albuterol|nebuliz)/.test(t)) {
    specialty = "allergy_immunology";
    differential = [
      { condition: "Asthma exacerbation, mild to moderate", likelihood: "high", reasoning: "Known asthma, increased rescue inhaler use, night wheezing." },
      { condition: "Viral upper respiratory infection triggering asthma", likelihood: "medium", reasoning: "Check for cold symptoms or sick contacts." },
      { condition: "Allergic trigger", likelihood: "low", reasoning: "Ask about new exposures or season." },
    ];
    plan = "Albuterol every 4 to 6 hours as needed or nebulizer treatments; consider a short controller step-up. ER if unable to speak in full sentences or no relief from rescue inhaler.";
  } else if (["chest pain", "chest tight", "chest pressure", "feeling in my chest", "chest feels heavy"].some((x) => mentions(t, x))) {
    specialty = "cardiology";
    differential = [
      { condition: "Stable or unstable angina (heart artery disease)", likelihood: "high", reasoning: "Chest tightness with walking that eases with rest is exertional until proven otherwise." },
      { condition: "Viral bronchitis", likelihood: "medium", reasoning: "Cold symptoms are present, but they don't explain chest tightness with exertion." },
      { condition: "Acute coronary syndrome", likelihood: "low", reasoning: "Any rest pain, sweating or new pattern means ER now." },
    ];
    plan = "Not a text visit: refer to the ER today for an ECG and troponin. Chew aspirin 325 mg if no allergy or bleeding risk, and call 911 for pain at rest.";
  } else if (/(ankles|puffy|swollen legs)/.test(t)) {
    specialty = "cardiology";
    differential = [
      { condition: "Viral upper respiratory infection", likelihood: "high", reasoning: "Cold symptoms for several days." },
      { condition: "Heart failure, new or worsening", likelihood: "medium", reasoning: "New ankle swelling and fatigue in a patient with atrial fibrillation; a cold can tip it over." },
      { condition: "Over-anticoagulation on warfarin", likelihood: "medium", reasoning: "Repeated long nosebleeds; INR may be high, especially if eating less or on new medicines." },
    ];
    plan = "PT/INR, CBC, BMP and BNP today. Hold warfarin dose only per INR result. Cough: honey or dextromethorphan; no codeine (allergy) and no NSAIDs (warfarin). Cardiology follow-up for the ankle swelling.";
  } else if (/(racing|palpitat|irregular|skipping)/.test(t)) {
    specialty = "cardiology";
    differential = [
      { condition: "Atrial fibrillation or SVT triggered by a decongestant", likelihood: "high", reasoning: "Racing heart started after pseudoephedrine; high blood pressure raises the risk of atrial fibrillation." },
      { condition: "Sinus tachycardia from fever or the decongestant", likelihood: "medium", reasoning: "Common and harmless, but needs an ECG to tell apart." },
      { condition: "Thyroid overactivity", likelihood: "low", reasoning: "Check TSH if episodes continue." },
    ];
    plan = "Stop the decongestant. Same-day ECG (urgent care or ER). ER now for chest pain, fainting or shortness of breath. Cardiology follow-up if an arrhythmia is found.";
  } else if (/pregnan/.test(t) && /(short of breath|out of breath|calf|leg)/.test(t)) {
    differential = [
      { condition: "Pulmonary embolism or blood clot in the leg", likelihood: "medium", reasoning: "Pregnancy, new shortness of breath and calf pain together must be ruled out in person." },
      { condition: "Viral upper respiratory infection", likelihood: "high", reasoning: "Cough and congestion fit a cold, but don't explain the calf pain." },
      { condition: "Normal breathlessness of pregnancy", likelihood: "low", reasoning: "Only after a clot is ruled out." },
    ];
    plan = "Refer to the ER or labor and delivery today for evaluation of a blood clot (leg ultrasound, then imaging as needed). Do not treat by text.";
  } else if (/(muffled|hot potato|one side|hard to swallow|drool)/.test(t) && /throat/.test(t)) {
    differential = [
      { condition: "Peritonsillar abscess", likelihood: "medium", reasoning: "Severe one-sided throat pain, muffled voice and trouble swallowing." },
      { condition: "Streptococcal pharyngitis", likelihood: "high", reasoning: "Fever, no cough, swollen neck glands." },
      { condition: "Infectious mononucleosis", likelihood: "low", reasoning: "Age fits; check for fatigue and spleen pain." },
    ];
    plan = "In-person exam today (urgent care or ER) to look for an abscess that may need draining. If only strep: antibiotics, avoiding amoxicillin because of the allergy.";
  } else if (/(body aches|chills)/.test(t) && /(fever|103|102)/.test(t)) {
    differential = [
      { condition: "Influenza", likelihood: "high", reasoning: "Sudden fever, chills and body aches." },
      { condition: "COVID-19", likelihood: "medium", reasoning: "Test to tell apart." },
      { condition: "High blood sugar or DKA from illness", likelihood: /thirst|peeing/.test(t) ? "medium" : "low", reasoning: "Diabetes plus thirst and frequent urination during an infection; check sugar and ketones." },
    ];
    plan = "Flu and COVID test; oseltamivir if within 48 hours. Check blood sugar every 4 hours; ER if over 300, vomiting, or ketones. Hold metformin if vomiting or not drinking.";
  } else if (/(hives|lip|tongue|throat swelling)/.test(t) && /(hives|shrimp|peanut|nut|ate|food|sting)/.test(t)) {
    specialty = "allergy_immunology";
    differential = [
      { condition: "Acute urticaria from food allergy", likelihood: "high", reasoning: "Hives soon after a likely trigger food." },
      { condition: "Early anaphylaxis", likelihood: "medium", reasoning: "Lip or mouth tingling is a second body system; ask about breathing, throat tightness, vomiting, dizziness." },
      { condition: "Angioedema", likelihood: "low", reasoning: "Swelling of lips or tongue; check ACE inhibitor use." },
    ];
    plan = "If any trouble breathing, throat tightness, vomiting or fainting: epinephrine and 911. Otherwise non-sedating antihistamine, avoid the food, epinephrine auto-injector prescription, and allergist referral for testing.";
  } else if (/(weeks|night sweat|weight loss|lost weight)/.test(t) && /cough/.test(t)) {
    differential = [
      { condition: "Medication-induced cough (ACE inhibitor)", likelihood: "medium", reasoning: "Check for lisinopril or other ACE inhibitor started or increased recently." },
      { condition: "Post-viral cough", likelihood: "medium", reasoning: "Common after a cold, but should not cause night sweats or weight loss." },
      { condition: "Pneumonia, tuberculosis or lung cancer", likelihood: "low", reasoning: "Night sweats, weight loss or smoking history need a chest X-ray and in-person exam." },
    ];
    plan = "Chest X-ray and in-person visit before any treatment. Ask about smoking, travel, TB exposure, blood in sputum. If on an ACE inhibitor, discuss switching with the PCP.";
  } else if (/(sinus|facial pressure|teeth)/.test(t)) {
    differential = [
      { condition: "Viral rhinosinusitis", likelihood: "medium", reasoning: "Most sinus symptoms under 10 days are viral." },
      { condition: "Acute bacterial sinusitis", likelihood: "medium", reasoning: "Consider if over 10 days, worsening after improving, or high fever with facial pain." },
      { condition: "Allergic rhinitis", likelihood: "low", reasoning: "Ask about itching, sneezing and season." },
    ];
    plan = "Ask the patient for highest temperature, mucus color and any tooth or facial pain. If criteria met, amoxicillin-clavulanate; otherwise saline rinses and steroid nasal spray.";
  } else if (/(allerg|sneez|itch|hives)/.test(t)) {
    specialty = "allergy_immunology";
    differential = [
      { condition: "Allergic rhinitis", likelihood: "high", reasoning: "Sneezing, itching and history of allergies." },
      { condition: "Viral upper respiratory infection", likelihood: "medium", reasoning: "Check for fever and sick contacts." },
    ];
    plan = "Daily non-sedating antihistamine and steroid nasal spray; avoid triggers.";
  } else {
    differential = [
      { condition: "Viral upper respiratory infection (common cold)", likelihood: "high", reasoning: "Few days of sore throat, runny nose and cough with low or no fever." },
      { condition: "Streptococcal pharyngitis", likelihood: "low", reasoning: "Less likely with cough and runny nose; consider a test if high fever and no cough." },
      { condition: "Influenza or COVID-19", likelihood: "medium", reasoning: "Consider testing if fever, body aches or known exposure." },
    ];
    plan = "Rest, fluids, acetaminophen or ibuprofen as needed, honey for cough. Follow up if not better in 7 days or if fever over 103 F.";
  }
  return {
    source: "mock",
    model: "rule-based mock (set ANTHROPIC_API_KEY to use Claude)",
    promptVersion: PROMPT_VERSION,
    summary: `${ageOf(p)}-year-old${p.sex ? ` ${p.sex}` : ""} reporting: ${c.chiefComplaint}. ${c.answers
      .slice(0, 4)
      .map((a) => `${a.question} ${a.answer}.`)
      .join(" ")}`,
    redFlags: [
      ...(c.urgency === "red_flag" ? ["Urgent by rules: review first"] : []),
      ...(c.labs ?? []).flatMap((l) =>
        (l.results ?? []).filter((x) => x.flag !== "normal").map((x) => `Lab ${x.flag}: ${x.test} ${x.value} ${x.unit} (ref ${x.range})`),
      ),
      ...(/few words|between breaths/.test(t) ? ["Speaking in short phrases: this is a severe asthma attack. ER now, whatever the queue level says."] : []),
      ...(/warfarin|coumadin/.test(p.medications.join(" ").toLowerCase()) && /(nose ?bleed|nosebleed)/.test(t)
        ? ["On warfarin with long nosebleeds: check INR today."]
        : []),
      ...(/(ankles|puffy|swollen legs)/.test(t) ? ["New ankle swelling and fatigue: think heart failure, not just a cold."] : []),
      ...(/(nose ?bleed|nosebleed|bloody nose)/.test(t)
        ? ["Frequent nosebleeds: ask how often, how long, nasal sprays, easy bruising or bleeding gums, blood thinners. Not explained by a cold alone."]
        : []),
    ],
    differential: differential.map((d) => ({ ...d, medications: medsFor(d.condition) })),
    suggestedPlan: plan,
    patientMessage: "Based on what you told us, this looks like it can be treated at home. Here is what to do, and when to get seen in person.",
    suggestedSpecialty: specialty,
    createdAt: now,
  };
}
