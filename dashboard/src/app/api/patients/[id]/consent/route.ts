import { acceptLegal } from "@/lib/cases";
import { errorResponse } from "@/lib/http";
import { requirePatient } from "@/lib/patientAuth";

// The phone app records the patient's acceptance of the terms, telehealth consent, AI disclosure and complaint notice.
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    await requirePatient(req, id);
    const { version } = (await req.json()) as { version?: string };
    if (!version) return Response.json({ error: "version is required" }, { status: 400 });
    await acceptLegal(id, version);
    return Response.json({ ok: true });
  } catch (err) {
    return errorResponse(err);
  }
}
