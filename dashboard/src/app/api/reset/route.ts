import { resetDb } from "@/lib/store";

export async function POST() {
  await resetDb();
  return Response.json({ ok: true });
}
