import { intakeQuestions } from "@/lib/ai";
import { errorResponse } from "@/lib/http";
import { requirePatient } from "@/lib/patientAuth";
import { allow, tooMany } from "@/lib/rateLimit";

export async function POST(req: Request) {
  // Only signed-in patients, and not too often, so nobody can run up the AI bill.
  let patientId: string;
  try {
    patientId = (await requirePatient(req)).patient.id;
  } catch (err) {
    return errorResponse(err);
  }
  if (!allow(`ai:${patientId}`, 30, 60 * 60_000)) return tooMany();
  const body = (await req.json()) as { complaint?: string; bodyArea?: string };
  if (!body.complaint?.trim()) return Response.json({ error: "complaint is required" }, { status: 400 });
  const questions = await intakeQuestions(body.complaint, body.bodyArea);
  return Response.json({ questions });
}
