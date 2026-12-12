import { errorResponse, patientView } from "@/lib/http";
import { requirePatient } from "@/lib/patientAuth";

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const { db } = await requirePatient(req, id);
    const cases = db.cases
      .filter((c) => c.patientId === id)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map(patientView);
    return Response.json(cases, { headers: { "cache-control": "no-store" } });
  } catch (err) {
    return errorResponse(err);
  }
}
