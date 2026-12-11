// Drug allergy families for the prescription box. A quick safety aid for the doctor, not a full drug
// interaction database (a real app would use a licensed one, such as First Databank or Medi-Span).

export interface DrugFamily {
  family: string;
  matches: string[]; // allergy words that mean this family
  drugs: string[]; // drugs in the family, lower case, matched inside the prescription text
  related?: string; // cross-reactivity to think about
}

export const DRUG_FAMILIES: DrugFamily[] = [
  {
    family: "Penicillins",
    matches: ["penicillin", "amoxicillin", "augmentin", "ampicillin"],
    drugs: ["penicillin", "amoxicillin", "augmentin", "amoxicillin-clavulanate", "ampicillin", "dicloxacillin", "piperacillin", "nafcillin"],
    related: "Cephalosporins: low cross-reactivity (about 1 to 2%). Use caution with cephalexin and cefadroxil, which share a side chain with amoxicillin.",
  },
  {
    family: "Cephalosporins",
    matches: ["cephalosporin", "cephalexin", "keflex", "cefdinir", "ceftriaxone", "cefuroxime"],
    drugs: ["cephalexin", "keflex", "cefadroxil", "cefdinir", "cefuroxime", "cefpodoxime", "ceftriaxone", "cefixime"],
    related: "Penicillins: low cross-reactivity, but avoid if the reaction was severe.",
  },
  {
    family: "Sulfonamide antibiotics",
    matches: ["sulfa", "bactrim", "sulfamethoxazole", "septra"],
    drugs: ["sulfamethoxazole", "bactrim", "septra", "smx-tmp", "tmp-smx", "sulfadiazine"],
    related: "Non-antibiotic sulfonamides (furosemide, hydrochlorothiazide, celecoxib) rarely cross-react.",
  },
  {
    family: "Macrolides",
    matches: ["macrolide", "azithromycin", "zithromax", "z-pak", "clarithromycin", "erythromycin"],
    drugs: ["azithromycin", "zithromax", "z-pak", "zpak", "clarithromycin", "erythromycin"],
  },
  {
    family: "Fluoroquinolones",
    matches: ["quinolone", "fluoroquinolone", "cipro", "levofloxacin", "levaquin"],
    drugs: ["ciprofloxacin", "cipro", "levofloxacin", "levaquin", "moxifloxacin"],
  },
  {
    family: "Tetracyclines",
    matches: ["tetracycline", "doxycycline", "minocycline"],
    drugs: ["doxycycline", "minocycline", "tetracycline"],
  },
  {
    family: "NSAIDs",
    matches: ["nsaid", "ibuprofen", "advil", "motrin", "naproxen", "aleve", "aspirin"],
    drugs: ["ibuprofen", "advil", "motrin", "naproxen", "aleve", "aspirin", "ketorolac", "diclofenac", "meloxicam", "indomethacin"],
    related: "Celecoxib is usually tolerated, but check with the patient. Acetaminophen is a safer choice for pain or fever.",
  },
  {
    family: "Opioids (codeine family)",
    matches: ["codeine", "opioid", "morphine", "hydrocodone"],
    drugs: ["codeine", "hydrocodone", "morphine", "oxycodone", "tramadol", "promethazine with codeine"],
  },
];

export interface AllergyInfo {
  allergy: string;
  family?: DrugFamily;
}

/** Each listed allergy with the drug family it belongs to, if known. */
export function allergyFamilies(allergies: string[]): AllergyInfo[] {
  return allergies.map((a) => {
    const t = a.toLowerCase();
    return { allergy: a, family: DRUG_FAMILIES.find((f) => f.matches.some((m) => t.includes(m))) };
  });
}

/** Families the prescription text hits, given the patient's allergies. */
export function prescriptionConflicts(prescription: string, allergies: string[]): { allergy: string; family: string; drug: string }[] {
  const rx = prescription.toLowerCase();
  if (!rx.trim()) return [];
  const out: { allergy: string; family: string; drug: string }[] = [];
  for (const { allergy, family } of allergyFamilies(allergies)) {
    if (!family) {
      // Unknown allergy: still catch the exact word.
      if (rx.includes(allergy.toLowerCase())) out.push({ allergy, family: allergy, drug: allergy });
      continue;
    }
    const drug = family.drugs.find((d) => rx.includes(d));
    if (drug) out.push({ allergy, family: family.family, drug });
  }
  return out;
}
