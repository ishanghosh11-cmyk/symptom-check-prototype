import { acceptAiDisclosure } from "@/lib/cases";
import { errorResponse } from "@/lib/http";
import { requirePatient } from "@/lib/patientAuth";

// The patient read the AI disclosure on its own screen and tapped "I understand". Stored with its version.
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    await requirePatient(req, id);
    const { version } = (await req.json()) as { version?: string };
    if (!version) return Response.json({ error: "version is required" }, { status: 400 });
    await acceptAiDisclosure(id, version);
    return Response.json({ ok: true });
  } catch (err) {
    return errorResponse(err);
  }
}
