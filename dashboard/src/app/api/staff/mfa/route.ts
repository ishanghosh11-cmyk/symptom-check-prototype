import { accountForTicket, hashPassword, issueSession, matchMfaCode, passwordProblem, sessionCookie, who } from "@/lib/accounts";
import { audit } from "@/lib/audit";
import { appendChained } from "@/lib/chainlog";
import { CaseError } from "@/lib/cases";
import { errorResponse } from "@/lib/http";
import { allow, clientIp, tooMany } from "@/lib/rateLimit";
import { nextStep } from "@/lib/staffSignIn";
import { readDb, updateDb } from "@/lib/store";

// Step 2 of a doctor or staff sign-in. With { newPassword }: replaces a temporary password. With { code }: checks
// the 6-digit authenticator code (and, the first time, turns MFA on), then signs the browser in.
export async function POST(req: Request) {
  try {
    const ip = clientIp(req);
    const body = (await req.json().catch(() => ({}))) as { ticket?: unknown; code?: unknown; newPassword?: unknown };
    const db = await readDb();
    const ticketAccount = accountForTicket(db, body.ticket);
    if (!ticketAccount) throw new CaseError("That took too long. Start again with your password.", 401, "ticket_expired");
    if (!allow(`staff-mfa:${ticketAccount.id}`, 8, 15 * 60_000)) return tooMany();

    if (ticketAccount.mustChangePassword) {
      const problem = passwordProblem(body.newPassword);
      if (problem) throw new CaseError(problem, 400, "weak_password");
      const hash = await hashPassword(body.newPassword as string);
      await updateDb((d) => {
        const a = d.accounts!.find((x) => x.id === ticketAccount.id)!;
        a.passwordHash = hash;
        a.mustChangePassword = undefined;
      });
      await audit(who(ticketAccount), "changed their temporary password", { ip });
      return Response.json(await nextStep(ticketAccount.id));
    }

    const result = await updateDb((d) => {
      const a = d.accounts!.find((x) => x.id === ticketAccount.id)!;
      const step = a.mfaSecret ? matchMfaCode(a.mfaSecret, body.code, a.lastMfaStep) : null;
      if (step === null) return null;
      const firstTime = !a.mfaEnabledAt;
      const now = new Date().toISOString();
      a.lastMfaStep = step;
      a.mfaEnabledAt ??= now;
      a.lastSignInAt = now;
      return { token: issueSession(d, a), firstTime, account: { ...a } };
    });
    if (!result) {
      await appendChained("access.log", { who: who(ticketAccount), what: "dashboard sign-in failed: wrong authenticator code", ip });
      throw new CaseError("That code didn't work. Codes change every 30 seconds; try the newest one.", 401, "bad_code");
    }
    if (result.firstTime) await audit(who(result.account), "turned on authenticator app sign-in (MFA)", { ip });
    await appendChained("access.log", { who: who(result.account), what: "signed in to the dashboard", ip });
    return Response.json({ next: "done", role: result.account.role }, { headers: { "set-cookie": sessionCookie(req, result.token) } });
  } catch (err) {
    return errorResponse(err);
  }
}
