import { doctorAct, type DoctorAction } from "@/lib/cases";
import { audit, doctorName } from "@/lib/audit";
import { errorResponse } from "@/lib/http";

// Behind the doctor password. Every action is written to the audit log. Prototype: one shared doctor password;
// the real app needs a separate sign-in for each doctor.
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const body = (await req.json()) as { doctorId: string; action: DoctorAction };
    await audit(doctorName(req), `case action: ${body.action?.kind ?? "unknown"}`, { caseId: id, doctorId: body.doctorId });
    return Response.json(await doctorAct(id, body.doctorId, body.action));
  } catch (err) {
    return errorResponse(err);
  }
}
