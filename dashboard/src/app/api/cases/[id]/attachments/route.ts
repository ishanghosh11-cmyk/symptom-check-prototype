import { addAttachment } from "@/lib/attachments";
import { CaseError } from "@/lib/cases";
import { errorResponse } from "@/lib/http";
import { requireOwnCase } from "@/lib/patientAuth";

// The patient adds a photo or video to one of their own visits. Sent as a form with one "file" field.
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const { case: c } = await requireOwnCase(req, id);
    const form = await req.formData().catch(() => null);
    const file = form?.get("file");
    if (!(file instanceof File) || file.size === 0) throw new CaseError("No photo or video was sent.", 400, "no_file");
    return Response.json(await addAttachment(c, file), { status: 201 });
  } catch (err) {
    return errorResponse(err);
  }
}
