import { PHARMACIES, prescriptionView } from "@/lib/pharmacies";
import { readDb } from "@/lib/store";

// Everything the patient's Prescriptions screen needs: each prescription with where it's going,
// the pharmacies they can pick from, and their usual pharmacy.
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const db = await readDb();
  const patient = db.patients.find((p) => p.id === id);
  if (!patient) return Response.json({ error: "Unknown patient" }, { status: 404 });
  const prescriptions = db.cases
    .filter((c) => c.patientId === id && c.status === "approved" && c.result?.prescription)
    .sort((a, b) => b.result!.signedAt.localeCompare(a.result!.signedAt))
    .map(prescriptionView);
  return Response.json(
    { prescriptions, pharmacies: PHARMACIES, usualPharmacyId: patient.preferredPharmacyId ?? null },
    { headers: { "cache-control": "no-store" } },
  );
}
