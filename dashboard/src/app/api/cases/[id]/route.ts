import { errorResponse, patientView } from "@/lib/http";
import { requireOwnCase } from "@/lib/patientAuth";

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const { case: c } = await requireOwnCase(req, id);
    return Response.json(patientView(c));
  } catch (err) {
    return errorResponse(err);
  }
}
