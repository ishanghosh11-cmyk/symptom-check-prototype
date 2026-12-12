import { errorResponse } from "@/lib/http";
import { requirePatient } from "@/lib/patientAuth";
import { PHARMACIES, prescriptionView } from "@/lib/pharmacies";

// Everything the patient's Prescriptions screen needs: each prescription with where it's going,
// the pharmacies they can pick from, and their usual pharmacy.
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const { db, patient } = await requirePatient(req, id);
    const prescriptions = db.cases
      .filter((c) => c.patientId === id && c.status === "approved" && c.result?.prescription)
      .sort((a, b) => b.result!.signedAt.localeCompare(a.result!.signedAt))
      .map(prescriptionView);
    return Response.json(
      { prescriptions, pharmacies: PHARMACIES, usualPharmacyId: patient.preferredPharmacyId ?? null },
      { headers: { "cache-control": "no-store" } },
    );
  } catch (err) {
    return errorResponse(err);
  }
}
