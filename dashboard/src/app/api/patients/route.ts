import { FREE_VISITS, historyCompleteForPrescribing } from "@/lib/rules";
import { readDb } from "@/lib/store";

// Prototype only: lists the made-up test patients so the phone app can pick one instead of signing up.
export async function GET() {
  const db = await readDb();
  return Response.json(
    db.patients.map((p) => ({
      id: p.id,
      name: p.name,
      state: p.state,
      sex: p.sex ?? null,
      testScenario: p.testScenario ?? null,
      freeVisitsLeft: Math.max(0, FREE_VISITS - p.freeVisitsUsed),
      historyComplete: historyCompleteForPrescribing(p),
    })),
  );
}
