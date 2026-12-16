import { hashPassword, requireStaff, temporaryPassword, who } from "@/lib/accounts";
import { audit } from "@/lib/audit";
import { CaseError } from "@/lib/cases";
import { errorResponse } from "@/lib/http";
import { updateDb } from "@/lib/store";

type Action = "disable" | "enable" | "reset_mfa" | "reset_password" | "sign_out";

const LABEL: Record<Action, string> = {
  disable: "turned off an account",
  enable: "turned an account back on",
  reset_mfa: "reset an account's authenticator app",
  reset_password: "gave an account a new temporary password",
  sign_out: "signed an account out everywhere",
};

// Admin changes one account. Every change signs that person out everywhere.
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const { account: admin } = await requireStaff(req, { admin: true });
    const { action } = (await req.json().catch(() => ({}))) as { action?: Action };
    if (!action || !(action in LABEL)) throw new CaseError("Unknown action", 400, "bad_action");
    const password = action === "reset_password" ? temporaryPassword() : undefined;
    const hash = password ? await hashPassword(password) : undefined;
    const target = await updateDb((db) => {
      const a = db.accounts?.find((x) => x.id === id);
      if (!a) throw new CaseError("Unknown account", 404, "unknown_account");
      if (a.id === admin.id && action === "disable") throw new CaseError("You can't turn off your own account.", 409, "self");
      if (action === "disable" && a.admin && !db.accounts!.some((x) => x.admin && !x.disabledAt && x.id !== a.id)) {
        throw new CaseError("Keep at least one admin account on.", 409, "last_admin");
      }
      if (action === "disable") a.disabledAt = new Date().toISOString();
      if (action === "enable") a.disabledAt = undefined;
      if (action === "reset_mfa") {
        a.mfaSecret = undefined;
        a.mfaEnabledAt = undefined;
        a.lastMfaStep = undefined;
      }
      if (hash) {
        a.passwordHash = hash;
        a.mustChangePassword = true;
      }
      a.sessionVersion += 1;
      return { ...a };
    });
    await audit(who(admin), LABEL[action], { account: who(target) });
    return Response.json({ ok: true, ...(password ? { temporaryPassword: password } : {}) });
  } catch (err) {
    return errorResponse(err);
  }
}
