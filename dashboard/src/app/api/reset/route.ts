import { audit, doctorName } from "@/lib/audit";
import { removeAllUploads } from "@/lib/attachments";
import { resetDb } from "@/lib/store";

export async function POST(req: Request) {
  await audit(doctorName(req), "reset all test data");
  await resetDb();
  await removeAllUploads(); // the visits they belonged to are gone
  return Response.json({ ok: true });
}
