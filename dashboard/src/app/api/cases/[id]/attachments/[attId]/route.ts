import { removeAttachment, serveAttachment } from "@/lib/attachments";
import { errorResponse } from "@/lib/http";
import { requireOwnCase } from "@/lib/patientAuth";

type Params = { params: Promise<{ id: string; attId: string }> };

// The patient's own photo or video. Needs their sign-in pass; anyone else's visit looks like "not found".
export async function GET(req: Request, { params }: Params) {
  try {
    const { id, attId } = await params;
    const { case: c } = await requireOwnCase(req, id);
    return await serveAttachment(req, c, attId);
  } catch (err) {
    return errorResponse(err);
  }
}

// Take a photo back (only before a doctor has opened the visit).
export async function DELETE(req: Request, { params }: Params) {
  try {
    const { id, attId } = await params;
    await requireOwnCase(req, id);
    await removeAttachment(id, attId);
    return Response.json({ ok: true });
  } catch (err) {
    return errorResponse(err);
  }
}
