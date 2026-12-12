import { audit } from "@/lib/audit";
import { errorResponse } from "@/lib/http";
import { issuePass, patientForCode, patientSummary, requirePatient } from "@/lib/patientAuth";
import { allow, clientIp, tooMany } from "@/lib/rateLimit";
import { readDb } from "@/lib/store";

// Phone app sign-in: trade a patient's private code for a sign-in pass.
export async function POST(req: Request) {
  const ip = clientIp(req);
  if (!allow(`code:${ip}`, 10, 15 * 60_000)) return tooMany();
  const { code } = (await req.json().catch(() => ({}))) as { code?: unknown };
  const db = await readDb();
  const patient = typeof code === "string" ? patientForCode(db, code) : null;
  if (!patient) {
    await audit("unknown", "patient sign-in failed", { ip });
    return Response.json({ error: "That code didn't work. Check it and try again.", code: "bad_code" }, { status: 401 });
  }
  await audit(`patient ${patient.id}`, "patient signed in", { ip });
  return Response.json({ token: issuePass(db, patient), patient: patientSummary(patient) });
}

// The signed-in patient, so the app can refresh their details.
export async function GET(req: Request) {
  try {
    const { patient } = await requirePatient(req);
    return Response.json(patientSummary(patient), { headers: { "cache-control": "no-store" } });
  } catch (err) {
    return errorResponse(err);
  }
}
