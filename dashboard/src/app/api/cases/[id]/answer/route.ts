import { patientAnswers } from "@/lib/cases";
import { requireOwnCase } from "@/lib/patientAuth";
import { errorResponse, patientView } from "@/lib/http";

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    await requireOwnCase(req, id);
    const body = (await req.json()) as { answer?: string };
    if (!body.answer?.trim()) return Response.json({ error: "answer is required" }, { status: 400 });
    return Response.json(patientView(await patientAnswers(id, body.answer.trim())));
  } catch (err) {
    return errorResponse(err);
  }
}
