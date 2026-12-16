import { requireStaff, who } from "@/lib/accounts";
import { audit } from "@/lib/audit";
import { errorResponse } from "@/lib/http";
import { removeAllUploads } from "@/lib/attachments";
import { resetDb } from "@/lib/store";

// Reloads the made-up test patients. Accounts, caseload settings and the audit trail are kept (store.ts).
export async function POST(req: Request) {
  let label: string;
  try {
    label = who((await requireStaff(req, { doctor: true })).account);
  } catch (err) {
    return errorResponse(err);
  }
  await audit(label, "reset all test data");
  await resetDb();
  await removeAllUploads(); // the visits they belonged to are gone
  return Response.json({ ok: true });
}
