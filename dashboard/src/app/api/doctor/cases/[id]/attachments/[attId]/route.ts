import { serveAttachment } from "@/lib/attachments";
import { CaseError } from "@/lib/cases";
import { errorResponse } from "@/lib/http";
import { readDb } from "@/lib/store";

// The doctor's view of a patient's photo or video. Behind the doctor password (src/proxy.ts).
export async function GET(req: Request, { params }: { params: Promise<{ id: string; attId: string }> }) {
  try {
    const { id, attId } = await params;
    const c = (await readDb()).cases.find((x) => x.id === id);
    if (!c) throw new CaseError("Case not found", 404, "not_found");
    return await serveAttachment(req, c, attId);
  } catch (err) {
    return errorResponse(err);
  }
}
