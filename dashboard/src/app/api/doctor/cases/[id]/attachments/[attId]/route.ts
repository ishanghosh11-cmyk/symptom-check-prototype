import { requireStaff } from "@/lib/accounts";
import { serveAttachment } from "@/lib/attachments";
import { CaseError } from "@/lib/cases";
import { errorResponse } from "@/lib/http";
import { readDb } from "@/lib/store";

// The doctor's view of a patient's photo or video. Signed-in doctors only; each view goes in the access log (proxy.ts).
export async function GET(req: Request, { params }: { params: Promise<{ id: string; attId: string }> }) {
  try {
    const { id, attId } = await params;
    await requireStaff(req, { doctor: true });
    const c = (await readDb()).cases.find((x) => x.id === id);
    if (!c) throw new CaseError("Case not found", 404, "not_found");
    return await serveAttachment(req, c, attId);
  } catch (err) {
    return errorResponse(err);
  }
}
