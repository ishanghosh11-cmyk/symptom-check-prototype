import { intakeQuestions } from "@/lib/ai";

export async function POST(req: Request) {
  const body = (await req.json()) as { complaint?: string; bodyArea?: string };
  if (!body.complaint?.trim()) return Response.json({ error: "complaint is required" }, { status: 400 });
  const questions = await intakeQuestions(body.complaint, body.bodyArea);
  return Response.json({ questions });
}
