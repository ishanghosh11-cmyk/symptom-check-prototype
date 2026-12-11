import { doctorAct, type DoctorAction } from "@/lib/cases";
import { errorResponse } from "@/lib/http";

// Prototype: no login yet. The real app needs doctor sign-in and an audit log entry for every action.
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const body = (await req.json()) as { doctorId: string; action: DoctorAction };
    return Response.json(await doctorAct(id, body.doctorId, body.action));
  } catch (err) {
    return errorResponse(err);
  }
}
