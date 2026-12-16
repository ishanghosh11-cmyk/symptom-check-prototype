import { patientChoosesPharmacy } from "@/lib/cases";
import { requireOwnCase } from "@/lib/patientAuth";
import { errorResponse } from "@/lib/http";
import { prescriptionView } from "@/lib/pharmacies";

// Patient chooses where this visit's prescription is sent: one from the list, or any other pharmacy they type in.
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    await requireOwnCase(req, id);
    const body = (await req.json()) as { pharmacyId?: string; other?: { name: string; address: string; phone: string }; makeUsual?: boolean };
    if (!body.pharmacyId && !body.other) return Response.json({ error: "pharmacyId or other is required" }, { status: 400 });
    const pick = body.other ? { other: body.other } : { pharmacyId: body.pharmacyId! };
    return Response.json(prescriptionView(await patientChoosesPharmacy(id, pick, Boolean(body.makeUsual) && !body.other)));
  } catch (err) {
    return errorResponse(err);
  }
}
