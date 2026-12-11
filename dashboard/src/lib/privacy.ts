/*
 * Privacy Policy and HIPAA Notice of Privacy Practices.
 * The same file is copied to dashboard/src/lib/privacy.ts so the app and the public web page always match.
 * Edit the copy in mobile/ and copy it over.
 *
 * DRAFT: written for the prototype. A healthcare privacy lawyer must review it before launch,
 * and the [bracketed] items must be filled in.
 */

export const PRIVACY_VERSION = "Draft 1 · December 11, 2026";

export type Block = string | { bullets: string[] } | { term: string; text: string };

export interface PrivacySection {
  id: string;
  title: string;
  blocks: Block[];
}

export const PRIVACY_INTRO =
  "This policy explains what health and personal information Symptom Check collects, how we use and protect it, who we share it with, and the rights you have under federal law and the law of the state you live in. It is also our HIPAA Notice of Privacy Practices: it describes how medical information about you may be used and disclosed and how you can get access to it. Please review it carefully.";

export const PRIVACY_SECTIONS: PrivacySection[] = [
  {
    id: "summary",
    title: "The short version",
    blocks: [
      {
        bullets: [
          "We collect your symptoms, health history and contact details so a licensed doctor can care for you.",
          "We never sell your health information, and we never use it for advertising.",
          "AI helps organize your answers for the doctor. A licensed doctor reviews and approves every answer before you see it.",
          "The companies that help us run the service must sign agreements to protect your information and can't use it for their own purposes.",
          "Notifications on your phone never include health details.",
          "You can see, download, and ask us to correct your records, and you have more rights depending on your state.",
        ],
      },
    ],
  },
  {
    id: "who",
    title: "Who we are",
    blocks: [
      "Symptom Check is operated by [Company legal name], [address] (\"we\", \"us\"). Medical care is provided by doctors licensed in the state where you are located when you use the service. Our medical group and its doctors are a \"covered entity\" under the Health Insurance Portability and Accountability Act (HIPAA).",
      "This policy covers the Symptom Check mobile app, our website, and the doctor review tools. It applies to you wherever you live in the United States. Where your state gives you more protection than federal law, we follow the stronger rule.",
      "We currently provide care only to patients who are physically in Texas at the time of the visit. As we add states, this policy will apply in each of them.",
    ],
  },
  {
    id: "collect",
    title: "Information we collect",
    blocks: [
      { term: "Account and contact details", text: "Name, date of birth, sex assigned at birth, phone number, email, address and the state you are in." },
      {
        term: "Health information",
        text: "Your symptoms and answers to intake questions, messages with your doctor, photos you choose to send, allergies, medicines, health conditions, past medical and prescription history, family history, lab orders and results, diagnoses, treatment plans and prescriptions.",
      },
      { term: "Visit and payment records", text: "When you used the service, which doctor reviewed your visit, and payment records. Card numbers are handled by our payment processor and are not stored by us." },
      {
        term: "Device information",
        text: "A push notification token so we can tell you when your doctor replies, your device type and app version, and basic security logs (such as sign-in times and IP address) used to keep accounts safe and investigate misuse.",
      },
      {
        term: "Information from others",
        text: "Lab results from laboratories your doctor orders tests from (such as Quest Diagnostics), and, if you ask us, records from your other doctors or pharmacies.",
      },
      "We do not collect precise location (GPS), contacts, biometric identifiers such as face or fingerprint templates, or browsing activity on other apps and websites. Face ID or fingerprint unlock, if you use it, stays on your device and is never sent to us.",
    ],
  },
  {
    id: "use",
    title: "How we use your information",
    blocks: [
      { term: "Treatment", text: "To assess your symptoms, give you a diagnosis and plan, prescribe medicine, order lab work, refer you to in-person care, and answer follow-up questions." },
      { term: "Payment", text: "To charge visit fees and keep billing records." },
      {
        term: "Health care operations",
        text: "To review the quality and safety of care, train and supervise our clinicians, run audits, meet licensing requirements, and keep the service secure and working.",
      },
      { term: "Messages to you", text: "To send you visit updates, reminders and safety messages. Push notifications only say that you have an update; the details are inside the app." },
      "We do not sell your information. We do not use your health information for marketing, targeted advertising or profiling, and we do not let advertising or analytics companies receive it.",
    ],
  },
  {
    id: "ai",
    title: "How we use AI",
    blocks: [
      "We use an AI model to organize your answers, suggest follow-up questions, flag possible warning signs, and prepare a draft assessment for the doctor. The AI does not make decisions about your care. A licensed doctor reviews every draft, can change or reject it, and approves the final answer you receive. Urgent symptoms are screened by fixed safety rules, not by AI alone.",
      "Our AI provider processes your information only to provide this service to us, under a HIPAA Business Associate Agreement. It may not use your information to train its models or for any other purpose. You can ask us which AI services we use.",
      "Some states regulate the use of AI in health care. Where required, we tell you when AI is used and keep a licensed practitioner responsible for every decision. We review this as state laws change.",
    ],
  },
  {
    id: "share",
    title: "When we share your information",
    blocks: [
      "We share the minimum information needed for the purpose, and only in these situations:",
      {
        bullets: [
          "With the doctors and clinical staff caring for you.",
          "With pharmacies you choose, to fill prescriptions, and with laboratories, to run tests your doctor orders.",
          "With your primary care doctor, only if you ask us to send them visit reports.",
          "With service providers (\"business associates\") who host our systems, process payments, send notifications, provide AI and customer support. Each one signs a contract that requires them to protect your information and limits how they can use it.",
          "When the law requires it, such as reporting certain diseases to public health authorities, reporting suspected abuse or neglect, responding to a valid court order, or helping with a product recall.",
          "To prevent a serious and imminent threat to your health or safety or that of others.",
          "With a family member or someone involved in your care, if you agree or, in an emergency, if a doctor believes it is in your best interest.",
          "If our business is merged or sold, to the new owner, who must keep protecting your information under this policy and the law.",
        ],
      },
      "Push notifications are delivered through Apple and Expo. They contain only a short message such as \"Your doctor replied\" and never contain health details.",
      "We will not use or share your information for any other purpose, including marketing or the sale of information, without your written permission. You can withdraw permission at any time in writing, except where we have already acted on it.",
    ],
  },
  {
    id: "sensitive",
    title: "Extra protection for sensitive information",
    blocks: [
      "Federal and state laws give extra protection to some kinds of health information, including mental health notes, substance use disorder treatment records, HIV and other sexually transmitted infection test results, genetic information, and reproductive and sexual health information. We follow these stricter rules and get your written consent where they require it.",
      "If we receive records about you from a federally assisted substance use disorder program (covered by 42 C.F.R. Part 2), we will not use or disclose them in any civil, criminal, administrative or legislative proceeding against you unless you give written consent or a court orders it after notice to you, as the law requires.",
    ],
  },
  {
    id: "rights",
    title: "Your rights over your health information",
    blocks: [
      "Wherever you live, you have these rights under HIPAA:",
      {
        bullets: [
          "See and get a copy of your records, on paper or electronically. We will respond as soon as we can, and within the time your state allows (15 business days in Texas) and never later than 30 days. We may charge a reasonable, cost-based fee where the law allows.",
          "Ask us to correct information you think is wrong or incomplete. If we say no, we will tell you why in writing, and you can add a statement of disagreement.",
          "Ask us to limit what we use or share. We are not required to agree, except that we must agree not to share information with your health plan about care you paid for in full yourself.",
          "Ask us to contact you in a specific way or at a different address, for example by email only.",
          "Get a list of certain disclosures we made in the last six years.",
          "Choose someone to act for you, such as a person with medical power of attorney or a legal guardian.",
          "Get a paper copy of this notice at any time.",
          "Be told if your unsecured health information is breached.",
          "File a complaint if you think your rights were violated (see \"Questions and complaints\"). We will not retaliate against you for filing a complaint.",
        ],
      },
      "To use any of these rights, contact us using the details at the end of this policy. We will need to verify your identity first.",
    ],
  },
  {
    id: "states",
    title: "Your rights in your state",
    blocks: [
      "You have the rights above in all 50 states and the District of Columbia. Many states give you more. Health information we hold as your health care provider is mainly governed by HIPAA and state medical privacy laws. State consumer privacy laws generally exempt that information, but they can apply to other personal information we hold, such as website and account data. Where any law gives you more protection, we follow it.",
      {
        term: "All states: data breaches",
        text: "Every state and D.C. requires notice when personal information is breached. We will notify you without unreasonable delay and within the deadline of the strictest law that applies to you (60 days under HIPAA, and sooner where your state requires), and we will notify regulators where required.",
      },
      {
        term: "Texas",
        text: "Under the Texas Medical Records Privacy Act, we will not sell your health information, we train our staff on Texas privacy law, we tell you that your information may be shared electronically, and we will give you electronic records within 15 business days of your written request. If a breach affects 250 or more Texans, we notify the Texas Attorney General within 30 days. The Texas Data Privacy and Security Act also gives you the consumer rights listed below for non-medical personal data.",
      },
      {
        term: "California",
        text: "The Confidentiality of Medical Information Act protects your medical information, and we will not share it outside the purposes in this policy without your authorization. For other personal information, the California Consumer Privacy Act gives you the right to know what we collect, delete it, correct it, limit the use of sensitive information, and opt out of sale or sharing. We do not sell or share personal information for cross-context advertising, and we honor Global Privacy Control signals. We will not discriminate against you for using these rights.",
      },
      {
        term: "Washington, Nevada and Connecticut (consumer health data)",
        text: "These states protect consumer health data that HIPAA does not cover. For any such data, we collect and share it only with your consent or as needed to provide the service you asked for, we never sell it, and we do not use geofences around health care facilities. You can ask to see which companies received it, and to delete it. Washington residents can read our separate Consumer Health Data Privacy Policy at [link].",
      },
      {
        term: "States with comprehensive consumer privacy laws",
        text: "If you live in Colorado, Connecticut, Delaware, Indiana, Iowa, Kentucky, Maryland, Minnesota, Montana, Nebraska, New Hampshire, New Jersey, Oregon, Rhode Island, Tennessee, Texas, Utah, or Virginia (and Alabama, Louisiana, Oklahoma and Vermont when their laws take effect), you can ask us to confirm whether we process your personal data, get a copy in a portable format, correct it, and delete it. You can opt out of sale, targeted advertising and profiling (we do none of these). We get your consent before processing sensitive data as these laws require. If we deny your request, you can appeal by replying to our decision; we will answer within the time your law requires and, if you are still unhappy, tell you how to contact your state Attorney General.",
      },
      {
        term: "Minors",
        text: "Some states let minors consent to certain care on their own and protect those records from parents. Where we treat minors in the future, we will follow those rules.",
      },
      {
        term: "All other states",
        text: "If your state is not named here, you still have all of your HIPAA rights, the protection of your state's medical confidentiality and breach notification laws, and the same choices we give every patient: we do not sell your data, and you can ask to see, correct or delete non-medical personal data at any time.",
      },
    ],
  },
  {
    id: "security",
    title: "How we protect your information",
    blocks: [
      {
        bullets: [
          "Encryption in transit (TLS) and at rest.",
          "Access limited to people who need it for your care or to run the service, with audit logs of who viewed your records.",
          "Staff training on HIPAA and state privacy law, and regular security risk assessments.",
          "Written agreements with every business associate that handles your information.",
          "Notifications that never show health details on a locked screen.",
        ],
      },
      "No system is perfectly secure. Protect your account by keeping your phone locked and not sharing your sign-in.",
    ],
  },
  {
    id: "retention",
    title: "How long we keep your information",
    blocks: [
      "We keep medical records for as long as the law in the state where you were treated requires. In Texas, that is at least 7 years after your last visit. For patients treated as minors, some states require longer, such as until a set number of years after the patient turns 18 or 21. We keep billing records as tax law requires. When records are no longer needed, we destroy them securely.",
      "Because doctors must keep medical records, we may not be able to delete your medical record when you close your account. We will delete or de-identify other personal information you ask us to delete unless the law requires us to keep it.",
    ],
  },
  {
    id: "children",
    title: "Children",
    blocks: [
      "Symptom Check is for adults 18 and older. We do not knowingly collect information from children under 13 without a parent's consent. If you believe a child has used the service, contact us and we will take appropriate steps.",
    ],
  },
  {
    id: "choices",
    title: "Your choices",
    blocks: [
      {
        bullets: [
          "Turn push notifications on or off in your phone's settings.",
          "Choose whether we send visit reports to your primary care doctor.",
          "Update your health history at any time in the app.",
          "Close your visit when you have no more questions.",
          "Ask us to close your account.",
        ],
      },
    ],
  },
  {
    id: "changes",
    title: "Changes to this policy",
    blocks: [
      "We may change this policy, and the changes will apply to all information we hold. If we make a material change, we will tell you in the app before it takes effect and post the new version with its effective date. You can always find the current version in the app and at [website]/privacy.",
    ],
  },
  {
    id: "contact",
    title: "Questions and complaints",
    blocks: [
      "Privacy Officer, [Company legal name], [address], [privacy email], [phone].",
      "If you think your privacy rights were violated, you can complain to us, or to the U.S. Department of Health and Human Services Office for Civil Rights at www.hhs.gov/ocr/complaints or 1-800-368-1019, or to your state Attorney General. Texas residents can also contact the Texas Attorney General's Consumer Protection Division. We will not retaliate against you for filing a complaint.",
    ],
  },
];

export const PRIVACY_EFFECTIVE = "Effective date: [date of launch]";
