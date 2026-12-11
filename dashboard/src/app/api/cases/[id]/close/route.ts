import { patientCloses } from "@/lib/cases";
import { errorResponse, patientView } from "@/lib/http";

// Patient closes a finished visit; no more follow-up questions on it.
export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    return Response.json(patientView(await patientCloses(id)));
  } catch (err) {
    return errorResponse(err);
  }
}
