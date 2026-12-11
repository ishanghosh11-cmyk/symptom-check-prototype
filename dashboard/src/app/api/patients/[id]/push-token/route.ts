import { CaseError } from "@/lib/cases";
import { errorResponse } from "@/lib/http";
import { updateDb } from "@/lib/store";

// The phone app sends its Expo push token here after the patient allows notifications.
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const { token } = (await req.json()) as { token?: string };
    if (!token || !/^Expo(nent)?PushToken\[.+\]$/.test(token)) {
      return Response.json({ error: "A valid Expo push token is required" }, { status: 400 });
    }
    await updateDb((db) => {
      const p = db.patients.find((x) => x.id === id);
      if (!p) throw new CaseError("Unknown patient", 404, "unknown_patient");
      // One phone moves between test patients, so a token belongs to one patient at a time.
      for (const other of db.patients) other.pushTokens = other.pushTokens?.filter((t) => t !== token);
      p.pushTokens = [...new Set([...(p.pushTokens ?? []), token])].slice(-5);
    });
    return Response.json({ ok: true });
  } catch (err) {
    return errorResponse(err);
  }
}
