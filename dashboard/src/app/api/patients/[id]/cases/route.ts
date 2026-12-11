import { patientView } from "@/lib/http";
import { readDb } from "@/lib/store";

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const db = await readDb();
  const cases = db.cases
    .filter((c) => c.patientId === id)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .map(patientView);
  return Response.json(cases);
}
