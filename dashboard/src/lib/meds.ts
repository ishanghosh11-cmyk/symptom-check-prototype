// Starter list of usual adult medications for the conditions this service sees. Used by the stand-in AI
// and as a check on Claude's suggestions. Suggestions only: the doctor confirms dose, interactions,
// pregnancy, kidney function and history. A real launch should use a licensed drug reference.
import type { MedSuggestion } from "./types";

const m = (name: string, dose: string, note?: string, alternative?: string): MedSuggestion => ({ name, dose, note, alternative });

const TABLE: { match: RegExp; meds: MedSuggestion[] }[] = [
  {
    match: /eating disorder|hypothalamic amenorrhea/i,
    meds: [
      m("No hormone pills to restart periods", "Treat the cause: nutrition and weight restoration", "Birth control hides the problem and doesn't protect bone"),
      m("Multivitamin", "1 daily"),
    ],
  },
  {
    match: /iron deficiency/i,
    meds: [m("Ferrous sulfate", "325 mg (65 mg iron) every other day, with vitamin C", "Constipation is common; recheck ferritin in 8 to 12 weeks", "IV iron if not absorbed or celiac")],
  },
  {
    match: /celiac/i,
    meds: [m("No medication", "tTG-IgA while still eating gluten")],
  },
  {
    match: /depression or anxiety/i,
    meds: [m("Sleep routine first", "Avoid sedative sleep pills while intake is low"), m("Therapy referral", "Consider an SSRI after an in-person assessment")],
  },
  {
    match: /thyroid or pituitary/i,
    meds: [m("No medication", "Labs already normal")],
  },
  {
    match: /stevens-johnson/i,
    meds: [m("Stop the suspected drug", "Now"), m("No medication by text", "ER today")],
  },
  {
    match: /drug rash/i,
    meds: [m("Stop amoxicillin", "Now; add to allergy list"), m("Cetirizine", "10 mg daily for itch", "Only once a severe reaction is ruled out")],
  },
  {
    match: /viral rash/i,
    meds: [m("No medication yet", "Rule out a drug reaction first")],
  },
  {
    match: /blocked kidney stone|kidney stone without/i,
    meds: [m("No medication by text", "ER for CT and labs")],
  },
  {
    match: /pyelonephritis/i,
    meds: [m("Cephalexin", "500 mg four times daily for 7 days", "Only if mild, no stone and able to drink", "Ciprofloxacin 500 mg twice daily for 7 days")],
  },
  {
    match: /cystitis/i,
    meds: [
      m("Nitrofurantoin", "100 mg twice daily for 5 days", "Avoid if kidney function is poor", "Fosfomycin 3 g once"),
      m("Phenazopyridine", "200 mg three times daily for 2 days", "Turns urine orange"),
    ],
  },
  {
    match: /sexually transmitted/i,
    meds: [m("No medication yet", "Test first (gonorrhea and chlamydia)")],
  },
  {
    match: /gastroenteritis|food poisoning/i,
    meds: [m("Oral rehydration solution", "Small sips every 5 minutes"), m("Ondansetron", "4 mg every 8 hours as needed", "After exam if fluids are needed")],
  },
  {
    match: /acute kidney injury/i,
    meds: [m("Hold lisinopril and hydrochlorothiazide", "Until drinking normally and BMP checked")],
  },
  {
    match: /keratitis|corneal/i,
    meds: [m("No drops until examined", "Same-day eye doctor"), m("Stop contact lenses", "Until cleared")],
  },
  {
    match: /conjunctivitis/i,
    meds: [m("Ciprofloxacin eye drops", "1 to 2 drops every 2 hours while awake for 2 days, then every 4 hours", "Covers Pseudomonas in contact wearers")],
  },
  {
    match: /herpes zoster|shingles/i,
    meds: [
      m("Valacyclovir", "1 g three times daily for 7 days", "Best within 72 hours of rash; adjust for kidney function"),
      m("Acetaminophen", "650 mg every 6 hours as needed"),
    ],
  },
  {
    match: /contact dermatitis/i,
    meds: [m("Triamcinolone 0.1% cream", "Twice daily for up to 2 weeks", "Not on the face")],
  },
  {
    match: /cellulitis/i,
    meds: [
      m("Cephalexin", "500 mg four times daily for 5 days", "Penicillin allergy: check the reaction", "Clindamycin 300 mg four times daily"),
      m("Doxycycline", "100 mg twice daily for 5 days", "Adds MRSA cover"),
    ],
  },
  {
    match: /^abscess/i,
    meds: [m("No medication by text", "In person for drainage")],
  },
  {
    match: /^blood clot in the leg/i,
    meds: [m("No medication by text", "Leg ultrasound first")],
  },
  {
    match: /gerd|reflux/i,
    meds: [m("Omeprazole", "20 mg daily before breakfast for 8 weeks", undefined, "Famotidine 20 mg twice daily")],
  },
  {
    match: /gastritis|ulcer/i,
    meds: [m("Stop ibuprofen", "Use acetaminophen instead"), m("Omeprazole", "20 mg daily before breakfast")],
  },
  {
    match: /gallbladder/i,
    meds: [m("No medication yet", "Right upper abdominal ultrasound")],
  },
  {
    match: /neurolog|stroke|transient ischemic|nerve compression/i,
    meds: [m("No medication by text", "Video visit or ER first", "Neurological symptoms are not treated by text.")],
  },
  {
    match: /angina|coronary/i,
    meds: [m("Aspirin", "325 mg chewed once, then ER", "Skip if allergic or bleeding risk"), m("No other medication by text", "ER for ECG and troponin")],
  },
  {
    match: /atrial fibrillation|svt|tachycardia/i,
    meds: [m("Stop pseudoephedrine or phenylephrine", "Today"), m("No rate-control drug by text", "ECG first; cardiology decides")],
  },
  {
    match: /thyroid/i,
    meds: [m("No medication yet", "TSH and free T4 first")],
  },
  {
    match: /pulmonary embolism|blood clot/i,
    meds: [m("No medication by text", "ER or labor and delivery today")],
  },
  {
    match: /pregnancy/i,
    meds: [m("No medication", "Reassure only after a clot is ruled out")],
  },
  {
    match: /peritonsillar/i,
    meds: [m("No medication by text", "In-person drainage may be needed")],
  },
  {
    match: /mononucleosis/i,
    meds: [m("Acetaminophen", "650 mg every 6 hours as needed"), m("No contact sports", "For 4 weeks (spleen)")],
  },
  {
    match: /dka|blood sugar/i,
    meds: [m("Keep taking insulin or diabetes pills", "Hold metformin if vomiting or not drinking"), m("Fluids", "Sugar-free fluids, small sips often")],
  },
  {
    match: /heart failure/i,
    meds: [m("No new medication by text", "BNP, ECG and cardiology visit")],
  },
  {
    match: /pneumonia|tuberculosis|lung cancer/i,
    meds: [m("Hold treatment", "Chest X-ray and in-person exam first")],
  },
  {
    match: /anaphylaxis/i,
    meds: [m("Epinephrine auto-injector", "0.3 mg into the outer thigh, then call 911", "Prescribe 2 auto-injectors for home.")],
  },
  {
    match: /urticaria|hives/i,
    meds: [
      m("Cetirizine", "10 mg once daily, may increase to twice daily", "Non-sedating antihistamine"),
      m("Famotidine", "20 mg twice daily", "Add-on for hives"),
      m("Epinephrine auto-injector", "0.3 mg, 2 pack", "If the trigger was a food"),
    ],
  },
  {
    match: /angioedema/i,
    meds: [m("Stop ACE inhibitor if taking one", "Switch with the PCP"), m("Cetirizine", "10 mg once daily")],
  },
  {
    match: /asthma exacerbation|triggering asthma/i,
    meds: [
      m("Albuterol HFA", "90 mcg, 2 to 4 puffs every 4 to 6 hours as needed"),
      m("Albuterol nebulizer solution", "2.5 mg every 4 to 6 hours as needed"),
      m("Prednisone", "40 to 50 mg once daily for 5 days", "For a moderate flare"),
      m("Budesonide-formoterol", "160/4.5 mcg, 2 puffs twice daily", "Controller step-up"),
    ],
  },
  {
    match: /allergic rhinitis|allergic trigger/i,
    meds: [
      m("Cetirizine", "10 mg once daily"),
      m("Fluticasone nasal spray", "2 sprays each nostril once daily"),
      m("Azelastine nasal spray", "1 to 2 sprays each nostril twice daily", "If symptoms persist"),
    ],
  },
  {
    match: /ace inhibitor/i,
    meds: [m("Losartan", "50 mg once daily in place of lisinopril", "Switch together with the PCP; recheck blood pressure")],
  },
  {
    match: /post-viral cough/i,
    meds: [m("Benzonatate", "100 to 200 mg three times daily as needed"), m("Dextromethorphan", "20 to 30 mg every 6 to 8 hours as needed")],
  },
  {
    match: /bacterial sinusitis/i,
    meds: [
      m("Amoxicillin-clavulanate", "875/125 mg twice daily for 5 to 7 days", undefined, "Doxycycline 100 mg twice daily for 5 to 7 days"),
      m("Fluticasone nasal spray", "2 sprays each nostril once daily"),
    ],
  },
  {
    match: /rhinosinusitis/i,
    meds: [
      m("Saline nasal rinse", "Twice daily"),
      m("Fluticasone nasal spray", "2 sprays each nostril once daily"),
      m("Pseudoephedrine", "60 mg every 4 to 6 hours as needed", "Avoid with uncontrolled high blood pressure"),
    ],
  },
  {
    match: /strep/i,
    meds: [
      m("Penicillin V potassium", "500 mg twice daily for 10 days", "Only after a positive strep test", "Cephalexin 500 mg twice daily for 10 days, or azithromycin if the reaction was severe"),
      m("Amoxicillin", "500 mg twice daily for 10 days", "Only after a positive strep test", "Cephalexin 500 mg twice daily for 10 days, or azithromycin if the reaction was severe"),
    ],
  },
  {
    match: /influenza|covid/i,
    meds: [
      m("Oseltamivir", "75 mg twice daily for 5 days", "If flu is confirmed and within 48 hours of symptoms"),
      m("Nirmatrelvir-ritonavir (Paxlovid)", "300/100 mg twice daily for 5 days", "COVID in higher-risk patients; check drug interactions"),
    ],
  },
  {
    match: /upper respiratory|common cold/i,
    meds: [
      m("Acetaminophen", "650 mg every 6 hours as needed, max 3,000 mg a day"),
      m("Ibuprofen", "400 mg every 6 to 8 hours as needed, with food", undefined, "Acetaminophen"),
      m("Guaifenesin", "600 mg every 12 hours as needed"),
    ],
  },
];

export function medsFor(condition: string): MedSuggestion[] {
  return TABLE.find((t) => t.match.test(condition))?.meds ?? [];
}
