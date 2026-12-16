import { intakeStatus } from "@/lib/caseload";
import { errorResponse } from "@/lib/http";
import { requirePatient } from "@/lib/patientAuth";

// The phone asks this before a new visit starts: are any doctors taking new visits right now?
export async function GET(req: Request) {
  try {
    const { db } = await requirePatient(req);
    return Response.json(intakeStatus(db), { headers: { "cache-control": "no-store" } });
  } catch (err) {
    return errorResponse(err);
  }
}
