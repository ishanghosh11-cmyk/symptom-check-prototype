import { readDb } from "@/lib/store";

// The dashboard polls this every few seconds. It returns a short signature of the data, which changes
// whenever any case changes, plus the newest patient reply to a doctor's question.
export async function GET() {
  const db = await readDb();
  const newest = db.cases.reduce((m, c) => (c.updatedAt > m ? c.updatedAt : m), "");
  let lastReply: { caseId: string; patientName: string; at: string; kind: "answer" | "followup" | "labs" | "media"; movedTo?: string; abnormal?: number } | null = null;
  for (const c of db.cases) {
    for (const a of c.answers) {
      if (a.askedBy === "doctor" && (!lastReply || a.at > lastReply.at)) {
        const p = db.patients.find((x) => x.id === c.patientId);
        lastReply = { caseId: c.id, patientName: p?.name ?? "A patient", at: a.at, kind: "answer", movedTo: c.escalation?.at === a.at ? c.escalation.to : undefined };
      }
    }
    for (const l of c.labs ?? []) {
      if (l.resultedAt && l.source === "ordered" && (!lastReply || l.resultedAt > lastReply.at)) {
        const p = db.patients.find((x) => x.id === c.patientId);
        const abnormal = (l.results ?? []).filter((r) => r.flag !== "normal").length;
        lastReply = { caseId: c.id, patientName: p?.name ?? "A patient", at: l.resultedAt, kind: "labs", abnormal };
      }
    }
    for (const m of c.attachments ?? []) {
      if (!lastReply || m.at > lastReply.at) {
        const p = db.patients.find((x) => x.id === c.patientId);
        lastReply = { caseId: c.id, patientName: p?.name ?? "A patient", at: m.at, kind: "media" };
      }
    }
    for (const f of c.followUps ?? []) {
      if (f.from === "patient" && (!lastReply || f.at > lastReply.at)) {
        const p = db.patients.find((x) => x.id === c.patientId);
        lastReply = { caseId: c.id, patientName: p?.name ?? "A patient", at: f.at, kind: "followup", movedTo: c.escalation?.at === f.at ? c.escalation.to : undefined };
      }
    }
  }
  return Response.json(
    { signature: `${db.cases.length}:${newest}`, lastReply },
    { headers: { "cache-control": "no-store" } },
  );
}
