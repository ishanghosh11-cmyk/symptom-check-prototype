import { createCase, type NewCaseInput } from "@/lib/cases";
import { errorResponse, patientView } from "@/lib/http";
import { requirePatient } from "@/lib/patientAuth";
import { allow, tooMany } from "@/lib/rateLimit";

export async function POST(req: Request) {
  try {
    const { patient } = await requirePatient(req);
    if (!allow(`visit:${patient.id}`, 20, 60 * 60_000)) return tooMany();
    // The visit always belongs to whoever is signed in, whatever patient the request names.
    const body = { ...((await req.json()) as NewCaseInput), patientId: patient.id };
    if ( !body.chiefComplaint?.trim() || !Array.isArray(body.answers)) {
      return Response.json({ error: "patientId, chiefComplaint and answers are required" }, { status: 400 });
    }
    const c = await createCase(body);
    return Response.json(patientView(c), { status: 201 });
  } catch (err) {
    return errorResponse(err);
  }
}
