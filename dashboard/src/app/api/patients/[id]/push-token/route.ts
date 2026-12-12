import { CaseError } from "@/lib/cases";
import { errorResponse } from "@/lib/http";
import { requirePatient } from "@/lib/patientAuth";
import { updateDb } from "@/lib/store";
import { TEST_PHONE_GETS_ALL } from "@/lib/push";

// The phone app sends its Expo push token here after the patient allows notifications.
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    await requirePatient(req, id);
    const { token } = (await req.json()) as { token?: string };
    if (!token || !/^Expo(nent)?PushToken\[.+\]$/.test(token)) {
      return Response.json({ error: "A valid Expo push token is required" }, { status: 400 });
    }
    await updateDb((db) => {
      const p = db.patients.find((x) => x.id === id);
      if (!p) throw new CaseError("Unknown patient", 404, "unknown_patient");
      // Normally a phone only gets notifications for patients it signed in as. With TEST_PHONE_GETS_ALL=true
      // (prototype testing only) one tester's phone gets every test patient's notifications.
      const targets = TEST_PHONE_GETS_ALL ? db.patients : [p];
      for (const x of targets) x.pushTokens = [...new Set([...(x.pushTokens ?? []), token])].slice(-5);
    });
    return Response.json({ ok: true });
  } catch (err) {
    return errorResponse(err);
  }
}
