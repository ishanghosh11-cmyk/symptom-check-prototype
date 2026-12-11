import { createCase, type NewCaseInput } from "@/lib/cases";
import { errorResponse, patientView } from "@/lib/http";

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as NewCaseInput;
    if (!body.patientId || !body.chiefComplaint?.trim() || !Array.isArray(body.answers)) {
      return Response.json({ error: "patientId, chiefComplaint and answers are required" }, { status: 400 });
    }
    const c = await createCase(body);
    return Response.json(patientView(c), { status: 201 });
  } catch (err) {
    return errorResponse(err);
  }
}
