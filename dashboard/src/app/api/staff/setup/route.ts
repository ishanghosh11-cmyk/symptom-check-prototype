import { addAccount, hashPassword, normalUsername, passwordProblem, usernameProblem, who } from "@/lib/accounts";
import { audit } from "@/lib/audit";
import { CaseError } from "@/lib/cases";
import { errorResponse } from "@/lib/http";
import { allow, clientIp, tooMany } from "@/lib/rateLimit";
import { nextStep } from "@/lib/staffSignIn";
import { readDb, updateDb } from "@/lib/store";

// Makes the very first account (an admin). Only works while there are no accounts at all, and on the live site
// only with the setup key: the DASHBOARD_PASSWORD already set on the host.
export async function GET() {
  const db = await readDb();
  return Response.json({ needsSetup: !db.accounts?.length, needsKey: Boolean(process.env.DASHBOARD_PASSWORD) });
}

export async function POST(req: Request) {
  try {
    const ip = clientIp(req);
    if (!allow(`staff-setup:${ip}`, 10, 15 * 60_000)) return tooMany();
    const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
    const key = process.env.DASHBOARD_PASSWORD;
    if (key && body.setupKey !== key) throw new CaseError("That setup key is wrong.", 401, "bad_setup_key");
    const username = normalUsername(body.username);
    const name = typeof body.name === "string" ? body.name.trim().slice(0, 80) : "";
    if (!name) throw new CaseError("Add your name.", 400, "name_required");
    const pwProblem = passwordProblem(body.password);
    if (pwProblem) throw new CaseError(pwProblem, 400, "weak_password");
    const passwordHash = await hashPassword(body.password as string);
    const account = await updateDb((db) => {
      if (db.accounts?.length) throw new CaseError("Setup is already done. Sign in instead.", 409, "already_set_up");
      const problem = usernameProblem(db, username);
      if (problem) throw new CaseError(problem, 400, "bad_username");
      return addAccount(db, {
        username,
        name,
        role: body.role === "staff" ? "staff" : "doctor",
        admin: true,
        credentials: typeof body.credentials === "string" ? body.credentials.slice(0, 120) : undefined,
        passwordHash,
        mustChangePassword: false,
        createdBy: "first-time setup",
      });
    });
    await audit(who(account), "made the first account (admin)", { ip });
    return Response.json(await nextStep(account.id));
  } catch (err) {
    return errorResponse(err);
  }
}
