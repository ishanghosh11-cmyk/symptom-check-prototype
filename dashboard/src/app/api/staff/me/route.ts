import { requireStaff, who } from "@/lib/accounts";
import { audit } from "@/lib/audit";
import { loadOf, MAX_DAILY_CAP } from "@/lib/caseload";
import { CaseError } from "@/lib/cases";
import { errorResponse } from "@/lib/http";
import { updateDb } from "@/lib/store";

// The signed-in doctor's own queue controls: pause or resume new visits, and set their daily cap.
export async function POST(req: Request) {
  try {
    const { account, doctor } = await requireStaff(req, { doctor: true });
    const body = (await req.json().catch(() => ({}))) as { action?: string; cap?: unknown };
    const out = await updateDb((db) => {
      const d = db.doctors.find((x) => x.id === doctor!.id)!;
      if (body.action === "pause") d.paused = { at: new Date().toISOString() };
      else if (body.action === "resume") d.paused = undefined;
      else if (body.action === "set_cap") {
        const cap = Math.round(Number(body.cap));
        if (!(cap >= 1 && cap <= MAX_DAILY_CAP)) throw new CaseError(`Pick a number from 1 to ${MAX_DAILY_CAP}.`, 400, "bad_cap");
        d.dailyCap = cap;
      } else throw new CaseError("Unknown action", 400, "bad_action");
      return loadOf(db, d);
    });
    const what = body.action === "pause" ? "paused their queue" : body.action === "resume" ? "resumed their queue" : `set their daily cap to ${out.cap}`;
    await audit(who(account), what);
    return Response.json(out);
  } catch (err) {
    return errorResponse(err);
  }
}
