/*
 * Patient agreements: terms of use, telehealth consent, AI disclosure and the Texas Medical Board complaint notice.
 * The same file is copied to dashboard/src/lib/legal.ts so the app, the web page and the server agree on the version.
 * Edit the copy in mobile/ and copy it over.
 *
 * DRAFT: written for the prototype from the legal plan doc. A Texas healthcare attorney must review it before launch,
 * and the [bracketed] items must be filled in. Changing any wording means bumping LEGAL_VERSION, which asks every
 * patient to accept again before their next visit.
 */

export const LEGAL_VERSION = "2026-12-16";
export const LEGAL_VERSION_LABEL = "Draft 1 · December 16, 2026";

// The AI disclosure (the "ai" document below) is also shown on its own screen before a patient's first visit,
// and accepted separately (Texas SB 1188 § 183.005 and Bus. & Com. Code § 552.051). Changing its wording means
// bumping this version, which shows the screen again before the next visit.
export const AI_DISCLOSURE_VERSION = "2026-12-16";

export type LegalBlock = string | { bullets: string[] };

export interface LegalDoc {
  id: "terms" | "telehealth" | "ai" | "complaints";
  title: string;
  short: string; // one line shown next to the checkbox
  blocks: LegalBlock[];
}

// Texas Medical Board complaint notice (22 TAC ch. 174 and 178). Confirm the current wording and contact details
// with counsel before launch.
export const TMB_COMPLAINT_NOTICE =
  "Complaints about physicians, as well as other licensees and registrants of the Texas Medical Board, can be filed with the Texas Medical Board. Call 1-800-201-9353 or visit tmb.texas.gov for more information.";

export const LEGAL_DOCS: LegalDoc[] = [
  {
    id: "terms",
    title: "Terms of use",
    short: "Who provides your care, who can use the service, and its limits.",
    blocks: [
      "Medical care is provided by [Practice name], PLLC, a Texas professional entity owned by licensed Texas physicians. Symptom Check, Inc. provides the app, billing and support to the practice and does not practice medicine or make medical decisions.",
      {
        bullets: [
          "Not for emergencies. If you might be having an emergency, call 911. For a mental health crisis, call or text 988.",
          "You must be 18 or older and physically in Texas each time you start a visit.",
          "A doctor usually replies within one business day. If you get worse while you wait, get in-person care.",
          "Your first 5 visits are free. After that each visit costs $15. Visits that are referred out at the start are not charged.",
          "The doctor may decide your problem needs a video visit, an in-person visit, lab work or the ER, and may decline to treat or prescribe.",
          "We do not prescribe controlled substances (for example opioids, benzodiazepines, stimulants or sleep medicines).",
          "Give complete and truthful answers. Your care depends on them.",
        ],
      },
      "These terms do not limit any right you have under Texas law to bring a claim about your medical care.",
    ],
  },
  {
    id: "telehealth",
    title: "Telehealth consent",
    short: "How a visit by message works, and its limits.",
    blocks: [
      "A Symptom Check visit is an asynchronous (store-and-forward) telemedicine visit. You send your symptoms, history and any photos or lab results. A licensed Texas doctor reviews them later and replies in the app. There is no live call unless the doctor asks for a video visit.",
      {
        bullets: [
          "The doctor cannot examine you in person, so some problems cannot be diagnosed or treated this way. The doctor will tell you if you need a video or in-person visit.",
          "Every result includes follow-up advice and the signs that mean you should get emergency care.",
          "If you have a primary care doctor and agree, we send them a report of your visit within 72 hours.",
          "Messages and records are sent and stored with encryption, but no electronic system is completely risk free.",
          "You can stop using telehealth at any time and get in-person care instead.",
        ],
      },
    ],
  },
  {
    id: "ai",
    title: "How we use AI",
    short: "An AI tool helps the doctor. The doctor makes every decision.",
    blocks: [
      "Texas law requires us to tell you when artificial intelligence (AI) is used in your care. Here is exactly how we use it:",
      {
        bullets: [
          "An AI tool reads your answers and history and writes a draft summary, a list of possible causes and a suggested plan for the doctor.",
          "A licensed Texas doctor reviews every case, checks the AI draft against what you told us, and can change or reject any part of it.",
          "The doctor, not the AI, makes every diagnosis and treatment decision and signs every result you receive.",
          "You never see the AI draft. You only see what the doctor approves.",
          "Fixed safety rules (not AI) decide when to send you to 911 or to in-person care.",
          "Your information is not used to train AI models.",
        ],
      },
      "If you do not want AI to be used in your care, do not start a visit and contact us at [support email]. We will help you find another option.",
    ],
  },
  {
    id: "complaints",
    title: "Notice concerning complaints",
    short: "How to file a complaint with the Texas Medical Board.",
    blocks: [TMB_COMPLAINT_NOTICE, "You can also contact us at [support email] about any concern with your care."],
  },
];
