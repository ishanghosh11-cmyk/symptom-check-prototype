import { requireStaff, who } from "@/lib/accounts";
import { audit } from "@/lib/audit";
import { CaseError } from "@/lib/cases";
import { errorResponse } from "@/lib/http";
import { newAccessCode, updateDb } from "@/lib/store";

// Doctor makes a new private code for a patient. Every phone signed in with the old code is signed out.
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const { account } = await requireStaff(req);
    const code = await updateDb((db) => {
      const p = db.patients.find((x) => x.id === id);
      if (!p) throw new CaseError("Unknown patient", 404, "unknown_patient");
      p.accessCode = newAccessCode();
      p.pushTokens = []; // signed-out phones stop getting this patient's notifications
      return p.accessCode;
    });
    await audit(who(account), "made a new patient code (old phones signed out)", { patientId: id });
    return Response.json({ code });
  } catch (err) {
    return errorResponse(err);
  }
}
