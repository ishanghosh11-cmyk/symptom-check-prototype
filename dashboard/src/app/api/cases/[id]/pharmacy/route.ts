import { patientChoosesPharmacy } from "@/lib/cases";
import { requireOwnCase } from "@/lib/patientAuth";
import { errorResponse } from "@/lib/http";
import { prescriptionView } from "@/lib/pharmacies";

// Patient chooses where this visit's prescription is sent.
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    await requireOwnCase(req, id);
    const body = (await req.json()) as { pharmacyId?: string; makeUsual?: boolean };
    if (!body.pharmacyId) return Response.json({ error: "pharmacyId is required" }, { status: 400 });
    return Response.json(prescriptionView(await patientChoosesPharmacy(id, body.pharmacyId, Boolean(body.makeUsual))));
  } catch (err) {
    return errorResponse(err);
  }
}
