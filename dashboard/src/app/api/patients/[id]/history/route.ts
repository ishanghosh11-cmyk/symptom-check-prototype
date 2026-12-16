import { CaseError } from "@/lib/cases";
import { errorResponse } from "@/lib/http";
import { missingHistory } from "@/lib/rules";
import { requirePatient } from "@/lib/patientAuth";
import { updateDb } from "@/lib/store";
import type { PatientProfile } from "@/lib/types";

// The patient's own health history. Prescribing stays locked until it is complete.
type Field = "genderIdentity" | "allergies" | "noKnownAllergies" | "medications" | "conditions" | "pastHistory" | "prescriptionHistory" | "familyHistory" | "pcpName" | "pcpShareConsent";

function view(p: PatientProfile) {
  return {
    genderIdentity: p.genderIdentity ?? "", // optional; kept apart from biological sex at birth
    allergies: p.allergies,
    noKnownAllergies: Boolean(p.noKnownAllergies),
    medications: p.medications,
    conditions: p.conditions,
    pastHistory: p.pastHistory,
    prescriptionHistory: p.prescriptionHistory,
    familyHistory: p.familyHistory ?? "",
    pcpName: p.pcpName ?? "",
    pcpShareConsent: p.pcpShareConsent,
    missing: missingHistory(p),
  };
}

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const { patient } = await requirePatient(req, id);
    return Response.json(view(patient), { headers: { "cache-control": "no-store" } });
  } catch (err) {
    return errorResponse(err);
  }
}

const list = (v: unknown) =>
  Array.isArray(v) ? v.map((x) => String(x).trim()).filter(Boolean).slice(0, 30) : [];
const text = (v: unknown) => (typeof v === "string" ? v.trim().slice(0, 2000) : "");

export async function PUT(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    await requirePatient(req, id);
    const body = (await req.json()) as Partial<Record<Field, unknown>>;
    const saved = await updateDb((db) => {
      const p = db.patients.find((x) => x.id === id);
      if (!p) throw new CaseError("Unknown patient", 404, "unknown_patient");
      if ("genderIdentity" in body) p.genderIdentity = text(body.genderIdentity).slice(0, 60) || undefined;
      p.allergies = list(body.allergies);
      p.noKnownAllergies = p.allergies.length === 0 && body.noKnownAllergies === true;
      p.medications = list(body.medications);
      p.conditions = list(body.conditions);
      p.pastHistory = text(body.pastHistory);
      p.prescriptionHistory = text(body.prescriptionHistory);
      p.familyHistory = text(body.familyHistory);
      p.pcpName = text(body.pcpName) || undefined;
      p.pcpShareConsent = Boolean(body.pcpShareConsent) && Boolean(p.pcpName);
      // Touch the patient's open visits so the doctor dashboard refreshes on its own.
      const now = new Date().toISOString();
      for (const c of db.cases) if (c.patientId === id && c.status !== "approved" && c.status !== "referred") c.updatedAt = now;
      return p;
    });
    return Response.json(view(saved));
  } catch (err) {
    return errorResponse(err);
  }
}
