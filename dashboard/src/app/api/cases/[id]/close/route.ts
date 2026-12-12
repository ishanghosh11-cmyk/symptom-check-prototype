import { patientCloses } from "@/lib/cases";
import { requireOwnCase } from "@/lib/patientAuth";
import { errorResponse, patientView } from "@/lib/http";

// Patient closes a finished visit; no more follow-up questions on it.
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    await requireOwnCase(req, id);
    return Response.json(patientView(await patientCloses(id)));
  } catch (err) {
    return errorResponse(err);
  }
}
