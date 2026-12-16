import { doctorAct } from "@/lib/cases";
import { requireStaff, who } from "@/lib/accounts";
import { audit } from "@/lib/audit";
import { errorResponse } from "@/lib/http";
import { sampleResults } from "@/lib/labs";
import { readDb } from "@/lib/store";

// Prototype stand-in for Quest's electronic results feed. In the real app Quest sends results to an
// endpoint like this (HL7 or FHIR, through a lab integration partner) and nobody types them in.
export async function POST(req: Request) {
  try {
    const { account, doctor } = await requireStaff(req, { doctor: true });
    const { caseId, labId } = (await req.json()) as { caseId?: string; labId?: string };
    const c = (await readDb()).cases.find((x) => x.id === caseId);
    const lab = c?.labs?.find((l) => l.id === labId);
    if (!c || !lab) return Response.json({ error: "Lab order not found" }, { status: 404 });
    await audit(who(account), "sent sample lab results", { caseId: c.id, labId: lab.id });
    const out = await doctorAct(c.id, doctor!.id, { kind: "lab_results", labId: lab.id, results: sampleResults(lab.tests) });
    return Response.json({ ok: true, status: out.status });
  } catch (err) {
    return errorResponse(err);
  }
}
