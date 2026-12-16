import { requireStaff } from "@/lib/accounts";
import { doctorAct, type DoctorAction } from "@/lib/cases";
import { errorResponse } from "@/lib/http";

// Signed-in doctors only. The doctor is whoever is signed in, never a name sent with the request. Every action
// is written to the case trail and the write-once audit log (inside doctorAct).
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const { doctor } = await requireStaff(req, { doctor: true });
    const body = (await req.json()) as { action: DoctorAction };
    return Response.json(await doctorAct(id, doctor!.id, body.action));
  } catch (err) {
    return errorResponse(err);
  }
}
