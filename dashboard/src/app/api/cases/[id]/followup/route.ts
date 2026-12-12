import { patientFollowUp } from "@/lib/cases";
import { requireOwnCase } from "@/lib/patientAuth";
import { errorResponse, patientView } from "@/lib/http";

// Patient asks a follow-up question on a finished visit.
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    await requireOwnCase(req, id);
    const body = (await req.json()) as { text?: string };
    if (!body.text?.trim()) return Response.json({ error: "text is required" }, { status: 400 });
    return Response.json(patientView(await patientFollowUp(id, body.text.trim())));
  } catch (err) {
    return errorResponse(err);
  }
}
