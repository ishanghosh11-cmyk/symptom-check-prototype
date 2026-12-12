import { signOffPrescriptions } from "@/lib/cases";
import { audit, doctorName } from "@/lib/audit";
import { errorResponse } from "@/lib/http";

// Doctor approves (signs off) a batch of prescriptions they wrote, usually at the end of the day.
export async function POST(req: Request) {
  try {
    const body = (await req.json()) as { doctorId?: string; caseIds?: string[] };
    if (!body.doctorId || !Array.isArray(body.caseIds) || body.caseIds.length === 0) {
      return Response.json({ error: "doctorId and caseIds are required" }, { status: 400 });
    }
    await audit(doctorName(req), "signed off prescriptions", { caseIds: body.caseIds, doctorId: body.doctorId });
    return Response.json(await signOffPrescriptions(body.caseIds, body.doctorId));
  } catch (err) {
    return errorResponse(err);
  }
}
