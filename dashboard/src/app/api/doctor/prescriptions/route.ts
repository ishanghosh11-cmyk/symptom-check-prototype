import { requireStaff } from "@/lib/accounts";
import { signOffPrescriptions } from "@/lib/cases";
import { errorResponse } from "@/lib/http";

// Doctor approves (signs off) a batch of prescriptions they wrote, usually at the end of the day, with the
// prescription attestation ticked.
export async function POST(req: Request) {
  try {
    const { doctor } = await requireStaff(req, { doctor: true });
    const body = (await req.json()) as { caseIds?: string[]; attested?: boolean };
    if (!Array.isArray(body.caseIds) || body.caseIds.length === 0) {
      return Response.json({ error: "caseIds are required" }, { status: 400 });
    }
    return Response.json(await signOffPrescriptions(body.caseIds, doctor!.id, body.attested === true));
  } catch (err) {
    return errorResponse(err);
  }
}
