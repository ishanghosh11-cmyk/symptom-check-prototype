// Pharmacies a patient can send a prescription to. Prototype: every pharmacy here is made up, and choosing
// one only records the choice. Real launch: send through an e-prescribing network (Surescripts) and search
// real pharmacies near the patient.
import type { Case, Pharmacy, PharmacyChoice } from "./types";

export const PHARMACIES: Pharmacy[] = [
  { id: "rx-bluebonnet", name: "Bluebonnet Pharmacy (test)", kind: "pickup", address: "1200 Congress Ave, Austin, TX", phone: "(512) 555-0141", hours: "Mon–Sat 8 AM–9 PM, Sun 10 AM–6 PM" },
  { id: "rx-lonestar", name: "Lone Star Drug (test)", kind: "pickup", address: "455 Main St, Houston, TX", phone: "(713) 555-0188", hours: "Open 24 hours" },
  { id: "rx-riverwalk", name: "Riverwalk Health Pharmacy (test)", kind: "pickup", address: "80 Alamo Plaza, San Antonio, TX", phone: "(210) 555-0123", hours: "Mon–Fri 9 AM–7 PM, Sat 9 AM–5 PM" },
  { id: "rx-trinity", name: "Trinity Corner Pharmacy (test)", kind: "pickup", address: "3100 Elm St, Dallas, TX", phone: "(214) 555-0176", hours: "Mon–Sat 8 AM–10 PM" },
  { id: "rx-mail", name: "Home Delivery Pharmacy (test)", kind: "mail", address: "Mailed to your home in 2 to 4 days", phone: "(800) 555-0199", hours: "Phone line open 24 hours" },
];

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
