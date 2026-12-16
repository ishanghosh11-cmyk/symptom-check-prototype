import { addAccount, hashPassword, normalUsername, requireStaff, temporaryPassword, usernameProblem, who } from "@/lib/accounts";
import { audit } from "@/lib/audit";
import { CaseError } from "@/lib/cases";
import { errorResponse } from "@/lib/http";
import { updateDb } from "@/lib/store";

// Admin adds a doctor or staff account. The answer has a temporary password to give the person; they must
// change it and set up their authenticator app the first time they sign in.
export async function POST(req: Request) {
  try {
    const { account: admin } = await requireStaff(req, { admin: true });
    const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
    const username = normalUsername(body.username);
    const name = typeof body.name === "string" ? body.name.trim().slice(0, 80) : "";
    if (!name) throw new CaseError("Add the person's name.", 400, "name_required");
    const password = temporaryPassword();
    const passwordHash = await hashPassword(password);
    const created = await updateDb((db) => {
      const problem = usernameProblem(db, username);
      if (problem) throw new CaseError(problem, 400, "bad_username");
      return addAccount(db, {
        username,
        name,
        role: body.role === "staff" ? "staff" : "doctor",
        admin: body.admin === true,
        credentials: typeof body.credentials === "string" ? body.credentials.slice(0, 120) : undefined,
        passwordHash,
        mustChangePassword: true,
        createdBy: admin.username,
      });
    });
    await audit(who(admin), "added an account", { account: who(created) });
    return Response.json({ username: created.username, temporaryPassword: password });
  } catch (err) {
    return errorResponse(err);
  }
}
