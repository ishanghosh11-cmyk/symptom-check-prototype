import { audit, doctorName } from "@/lib/audit";
import { resetDb } from "@/lib/store";

export async function POST(req: Request) {
  await audit(doctorName(req), "reset all test data");
  await resetDb();
  return Response.json({ ok: true });
}
