// Pharmacies a patient can send a prescription to. Prototype: every pharmacy here is made up, and choosing
// one only records the choice. Real launch: send through an e-prescribing network (Surescripts) and search
// real pharmacies near the patient.
//
// Free choice of pharmacy (Texas Occupations Code ch. 562 and the legal plan, "Ch. 102" in the compliance list):
// - The list is always in alphabetical order. No pharmacy is featured, ranked, sponsored or pre-selected.
// - No pharmacy pays to be listed, and Pharmacy has no field for placement or payment. Don't add one.
// - The patient can type in any other pharmacy instead.
// - The only default is the patient's own saved usual pharmacy.
import type { Case, Pharmacy, PharmacyChoice } from "./types";

const LISTED: Pharmacy[] = [
  { id: "rx-bluebonnet", name: "Bluebonnet Pharmacy (test)", kind: "pickup", address: "1200 Congress Ave, Austin, TX", phone: "(512) 555-0141", hours: "Mon–Sat 8 AM–9 PM, Sun 10 AM–6 PM" },
  { id: "rx-lonestar", name: "Lone Star Drug (test)", kind: "pickup", address: "455 Main St, Houston, TX", phone: "(713) 555-0188", hours: "Open 24 hours" },
  { id: "rx-riverwalk", name: "Riverwalk Health Pharmacy (test)", kind: "pickup", address: "80 Alamo Plaza, San Antonio, TX", phone: "(210) 555-0123", hours: "Mon–Fri 9 AM–7 PM, Sat 9 AM–5 PM" },
  { id: "rx-trinity", name: "Trinity Corner Pharmacy (test)", kind: "pickup", address: "3100 Elm St, Dallas, TX", phone: "(214) 555-0176", hours: "Mon–Sat 8 AM–10 PM" },
  { id: "rx-mail", name: "Home Delivery Pharmacy (test)", kind: "mail", address: "Mailed to your home in 2 to 4 days", phone: "(800) 555-0199", hours: "Phone line open 24 hours" },
];

/** Alphabetical, always. */
export const PHARMACIES: Pharmacy[] = [...LISTED].sort((a, b) => a.name.localeCompare(b.name));

export const pharmacyById = (id: string | undefined) => PHARMACIES.find((p) => p.id === id);

export function choiceFor(p: Pharmacy, how: PharmacyChoice["how"], now: string, previous?: string): PharmacyChoice {
  return { pharmacyId: p.id, name: p.name, kind: p.kind, address: p.address, phone: p.phone, chosenAt: now, how, ...(previous ? { previous } : {}) };
}

/** What the patient's app shows for one prescription. */
export function prescriptionView(c: Case) {
  return {
    caseId: c.id,
    chiefComplaint: c.chiefComplaint,
    prescription: c.result!.prescription!,
    doctorName: c.result!.doctorName,
    signedAt: c.result!.signedAt,
    pharmacy: c.pharmacy ?? null,
    signedOffAt: c.rxSignoff?.at ?? null,
    // needs_pharmacy: patient hasn't picked one. awaiting_signoff: doctor approves prescriptions at the end of
    // the day. sent: both done, so it has gone to the pharmacy.
    status: !c.pharmacy ? "needs_pharmacy" : !c.rxSignoff ? "awaiting_signoff" : "sent",
  };
}

/** A pharmacy the patient typed in themselves. */
export function enteredPharmacy(x: { name?: unknown; address?: unknown; phone?: unknown }): Pharmacy | undefined {
  const t = (v: unknown, n: number) => (typeof v === "string" ? v.trim().slice(0, n) : "");
  const name = t(x.name, 80);
  const address = t(x.address, 160);
  const phone = t(x.phone, 30);
  if (!name || (!address && !phone)) return undefined;
  return { id: "other", name, kind: "pickup", address: address || "Address not given", phone: phone || "Phone not given", hours: "" };
}
