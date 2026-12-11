import { patientView } from "@/lib/http";
import { readDb } from "@/lib/store";

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const db = await readDb();
  const c = db.cases.find((x) => x.id === id);
  if (!c) return Response.json({ error: "Case not found" }, { status: 404 });
  return Response.json(patientView(c));
}
