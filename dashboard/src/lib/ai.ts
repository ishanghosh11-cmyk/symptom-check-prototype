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
import { logError } from "./log";
import { ageOf, mentions, sexSpecificFlag } from "./rules";
import type { AiDraft, Case, PatientProfile, Specialty } from "./types";

const MODEL = "claude-opus-5-5";
export const PROMPT_VERSION = "2026-12-16.1";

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
        inference_geo: "us", // US-only processing (Texas SB 1188 § 183.002; see region.ts)
        output_config: { effort: "low", format: betaZodOutputFormat(QuestionsSchema) },
        system: SYSTEM_QUESTIONS,
        messages: [{ role: "user", content: `Body area: ${bodyArea ?? "not given"}\nPatient's words: ${complaint}` }],
      });
      if (res.stop_reason !== "refusal" && res.parsed_output?.questions.length) {
        return res.parsed_output.questions.slice(0, 8);
      }
    } catch (err) {
      logError("intakeQuestions: falling back to mock", err);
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
Neurological symptoms, falls and orthopedic problems are referred out or seen by video, never managed by text.
Use the patient's biological sex at birth for anatomy- and physiology-specific causes and red flags (for example
pregnancy and ectopic pregnancy, testicular torsion, sex-specific lab reference ranges and drug doses). Use their
gender identity, when given, only for how the patient message addresses them.`;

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
        inference_geo: "us", // US-only processing (Texas SB 1188 § 183.002; see region.ts)
        output_config: { effort: "medium", format: betaZodOutputFormat(DraftSchema) },
        system: SYSTEM_DRAFT,
        messages: [{ role: "user", content: caseText(c, patient) }],
      });
      if (res.stop_reason !== "refusal" && res.parsed_output) {
        return { ...res.parsed_output, source: "claude", model: res.model, promptVersion: PROMPT_VERSION, createdAt: now };
      }
    } catch (err) {
      logError("draftCase: falling back to mock", err);
    }
  }
  return mockDraft(c, patient, now);
}

function caseText(c: Case, p: PatientProfile): string {
  return [
    `Patient: ${ageOf(p)} years old, located in ${p.state}`,
    // Texas SB 1188 § 183.007: biological sex at birth is its own field, used for medical reasoning. Gender
    // identity is given separately, only so the doctor's draft message addresses the patient the right way.
    `Biological sex at birth: ${p.sex ?? "not given"}`,
    ...(p.genderIdentity ? [`Gender identity (for how to address the patient, not for medical rules): ${p.genderIdentity}`] : []),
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
  } else if (/period/.test(t) && /(eating|appetite|weight)/.test(t)) {
    differential = [
      { condition: "Eating disorder or low energy availability (functional hypothalamic amenorrhea)", likelihood: "high", reasoning: "Years without a period, days without eating, weight loss, low FSH, LH and estradiol with normal TSH and prolactin." },
      { condition: "Iron deficiency anemia", likelihood: "high", reasoning: "Ferritin 5 and hemoglobin 10.6 with small red cells; explains some fatigue and brain fog." },
      { condition: "Celiac disease", likelihood: "medium", reasoning: "Low iron that persists, poor appetite, and a sister with celiac disease." },
      { condition: "Depression or anxiety with insomnia", likelihood: "medium", reasoning: "Poor sleep, low appetite and brain fog; screen gently, including for self-harm." },
      { condition: "Thyroid or pituitary cause", likelihood: "low", reasoning: "TSH and prolactin are normal; pregnancy test negative." },
    ];
    plan = "In-person visit this week, not a text-only plan: weight, BMI, heart rate and standing blood pressure, temperature, ECG. Repeat BMP with magnesium and phosphorus (potassium 3.2, glucose 62). Celiac test (tTG-IgA). Gently screen for an eating disorder (SCOFF) and mood. Refer to an eating disorder team; bone density scan after 6 months without a period. Iron every other day. Don't start birth control just to bring periods back. ER now if fainting, heart rate under 50, or chest pain.";
  } else if (/rash/.test(t) && /(sores in my mouth|mouth sores|blister|peel)/.test(t) && /(amoxicillin|antibiotic|started)/.test(t)) {
    differential = [
      { condition: "Stevens-Johnson syndrome (severe drug reaction)", likelihood: "medium", reasoning: "Spreading rash with mouth sores, burning eyes and blistering days after starting a new drug." },
      { condition: "Drug rash from amoxicillin (non-severe)", likelihood: "medium", reasoning: "Common, but mouth sores and blisters are not part of a simple drug rash." },
      { condition: "Viral rash", likelihood: "low", reasoning: "Only after a severe reaction is ruled out." },
    ];
    plan = "Stop amoxicillin now. ER today: mouth sores, eye symptoms and blisters after a new drug can be Stevens-Johnson syndrome. Add amoxicillin to the allergy list.";
  } else if (/(groin|kidney|side that)/.test(t) && /(fever|chills)/.test(t)) {
    differential = [
      { condition: "Infected, blocked kidney stone", likelihood: "medium", reasoning: "Wave-like side pain to the groin with fever and chills: an infection behind a stone is an emergency." },
      { condition: "Kidney infection (pyelonephritis)", likelihood: "high", reasoning: "Fever, chills, side pain and burning urination." },
      { condition: "Kidney stone without infection", likelihood: "low", reasoning: "Fever makes a simple stone less likely." },
    ];
    plan = "ER today for urine test, blood tests and CT. Fever with a possible blocked stone can need urgent drainage. Not a text visit.";
  } else if (/(burn|sting).{0,20}(pee|urinat)/.test(t)) {
    differential = [
      { condition: "Uncomplicated bladder infection (cystitis)", likelihood: "high", reasoning: "Burning and frequent urination without fever or side pain." },
      { condition: "Sexually transmitted infection", likelihood: "low", reasoning: "Ask about discharge and new partners; test if yes." },
      { condition: "Kidney infection (pyelonephritis)", likelihood: "low", reasoning: "Only if fever, side pain or vomiting develop." },
    ];
    plan = "Nitrofurantoin 100 mg twice daily for 5 days. No trimethoprim-sulfamethoxazole (sulfa allergy). Pregnancy test if any chance. Seen in person if fever, side pain or vomiting.";
  } else if (/diarrh/.test(t)) {
    differential = [
      { condition: "Viral gastroenteritis with dehydration", likelihood: "high", reasoning: "Vomiting and diarrhea, can't keep fluids down, lightheaded when standing." },
      { condition: "Acute kidney injury from dehydration and blood pressure medicines", likelihood: "medium", reasoning: "Lisinopril and hydrochlorothiazide plus fluid loss can hurt the kidneys." },
      { condition: "Food poisoning", likelihood: "medium", reasoning: "Ask about shared meals and others sick." },
    ];
    plan = "Urgent care or ER today for IV fluids and a BMP: can't keep fluids down. Hold lisinopril and hydrochlorothiazide until drinking normally. Ondansetron only once seen.";
  } else if (/eye/.test(t) && /contact/.test(t)) {
    differential = [
      { condition: "Contact lens keratitis (corneal infection or ulcer)", likelihood: "medium", reasoning: "Painful red eye with light sensitivity in a contact lens wearer who sleeps in lenses." },
      { condition: "Conjunctivitis (pink eye)", likelihood: "medium", reasoning: "Common, but pain and light sensitivity are not typical." },
      { condition: "Corneal scratch", likelihood: "low", reasoning: "Ask about something getting in the eye." },
    ];
    plan = "Remove lenses and don't wear them. Same-day eye doctor exam. No steroid eye drops. If pink eye only after exam: antibiotic drops that cover Pseudomonas (contact wearer).";
  } else if (/(blister|shingles)/.test(t) && /(one side|left side|right side|band|forehead)/.test(t)) {
    differential = [
      { condition: "Shingles near the eye (herpes zoster ophthalmicus)", likelihood: /(nose|eye|forehead)/.test(t) ? "high" : "low", reasoning: "Rash on the forehead and tip of the nose means the eye nerve is involved." },
      { condition: "Shingles (herpes zoster)", likelihood: "high", reasoning: "Burning pain on one side, then a band of blisters." },
      { condition: "Contact dermatitis", likelihood: "low", reasoning: "Would itch more and not follow one nerve." },
    ];
    plan = "Valacyclovir 1 g three times daily for 7 days, started now. Same-day eye doctor exam because the rash reaches the nose. Pain control. Shingles vaccine after recovery.";
  } else if (/(red|swollen|hot)/.test(t) && /(spreading|scrape|cut|bite)/.test(t)) {
    differential = [
      { condition: "Cellulitis (skin infection)", likelihood: "high", reasoning: "Red, hot, spreading skin after a scrape." },
      { condition: "Abscess", likelihood: "low", reasoning: "Ask about a soft, pus-filled lump that may need draining." },
      { condition: "Blood clot in the leg", likelihood: "low", reasoning: "Can look like cellulitis on the lower leg; consider if no break in the skin." },
    ];
    plan = "Mark the edge of the redness. Doxycycline 100 mg twice daily or clindamycin (penicillin allergy with hives). Elevate. Recheck in 48 hours; ER if red streaks, fever over 101 or fast spread. Check blood sugar (diabetes).";
  } else if (/(heartburn|sour taste|acid|burning in my (upper )?stomach)/.test(t)) {
    differential = [
      { condition: "Gastroesophageal reflux (GERD)", likelihood: "high", reasoning: "Burning after meals, worse lying down, sour taste." },
      { condition: "Gastritis or ulcer from ibuprofen", likelihood: "medium", reasoning: "Daily ibuprofen raises the risk; ask about black stools or vomiting blood." },
      { condition: "Gallbladder disease", likelihood: "low", reasoning: "Ask about right upper pain after fatty meals." },
    ];
    plan = "Omeprazole 20 mg daily before breakfast for 8 weeks. Stop daily ibuprofen; use acetaminophen for cramps. In person if black stools, vomiting blood, trouble swallowing or weight loss.";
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
  } else if (/(ankles|swollen legs)/.test(t)) {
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
    summary: `${ageOf(p)}-year-old${p.sex ? ` (biological sex at birth: ${p.sex})` : ""} reporting: ${c.chiefComplaint}. ${c.answers
      .slice(0, 4)
      .map((a) => `${a.question} ${a.answer}.`)
      .join(" ")}`,
    redFlags: [
      ...(c.urgency === "red_flag" ? ["Urgent by rules: review first"] : []),
      ...(() => {
        const f = sexSpecificFlag(t, p);
        return f ? [f.reason] : [];
      })(),
      ...(c.labs ?? []).flatMap((l) =>
        (l.results ?? []).filter((x) => x.flag !== "normal").map((x) => `Lab ${x.flag}: ${x.test} ${x.value} ${x.unit} (ref ${x.range})`),
      ),
      ...(/few words|between breaths/.test(t) ? ["Speaking in short phrases: this is a severe asthma attack. ER now, whatever the queue level says."] : []),
      ...(/warfarin|coumadin/.test(p.medications.join(" ").toLowerCase()) && /(nose ?bleed|nosebleed)/.test(t)
        ? ["On warfarin with long nosebleeds: check INR today."]
        : []),
      ...(/(ankles|swollen legs)/.test(t) ? ["New ankle swelling and fatigue: think heart failure, not just a cold."] : []),
      ...(() => {
        const r = (c.labs ?? []).flatMap((l) => l.results ?? []);
        const high = (name: RegExp) => r.some((x) => name.test(x.test) && x.flag === "high");
        const low = (name: RegExp) => r.some((x) => name.test(x.test) && x.flag === "low");
        const asthma = /(asthma|wheez|inhaler)/.test(t);
        return [
          ...(asthma && high(/eosinophil/i) && high(/total ige/i)
            ? ["High eosinophils and IgE: allergic (eosinophilic) asthma. Step up to a daily inhaled steroid; allergist to consider a biologic if flares continue."]
            : []),
          ...(asthma && high(/cat|dust mite/i) ? ["Cat and dust mite allergy: ask about a cat at home or new exposure; dust mite covers and HEPA filter."] : []),
          ...(asthma && low(/potassium/i) ? ["Low potassium with heavy albuterol use: recheck BMP; albuterol shifts potassium into cells."] : []),
          ...(high(/a1c/i) ? ["A1c in the prediabetes range: a prednisone burst will raise blood sugar. Use the shortest course and tell the patient."] : []),
        ];
      })(),
      ...(/period/.test(t) && /(without eating|no appetite|lost)/.test(t)
        ? ["Years without a period plus days without eating and weight loss: screen for an eating disorder. Check heart rate, standing blood pressure and electrolytes; refeeding risk if she starts eating more."]
        : []),
      ...(/period/.test(t) && /(without eating|no appetite)/.test(t) ? ["Ask gently about mood and self-harm. Brain fog and insomnia can come from low intake, low iron or depression."] : []),
      ...(/(sores in my mouth|mouth sores)/.test(t) && /rash/.test(t) ? ["Rash with mouth sores after a new drug: possible Stevens-Johnson syndrome. ER now."] : []),
      ...(/(groin|side that)/.test(t) && /(fever|chills)/.test(t) ? ["Fever with possible kidney stone: an infected, blocked kidney is an emergency."] : []),
      ...(/(lisinopril|hydrochlorothiazide)/.test(p.medications.join(" ").toLowerCase()) && /diarrh/.test(t)
        ? ["Dehydrated on lisinopril and hydrochlorothiazide: kidney injury risk. Hold both and check a BMP."]
        : []),
      ...(/contact/.test(t) && /eye/.test(t) ? ["Contact lens wearer with a painful eye: rule out a corneal ulcer today. No steroid drops."] : []),
      ...(/(nose)/.test(t) && /(blister|shingles)/.test(t) ? ["Shingles reaching the tip of the nose: the eye may be involved. Same-day eye exam."] : []),
      ...(/ibuprofen|naproxen/.test(p.medications.join(" ").toLowerCase()) && /(heartburn|acid|stomach)/.test(t) ? ["Daily NSAID use with stomach burning: ask about black stools."] : []),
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
