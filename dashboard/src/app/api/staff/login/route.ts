import { checkPassword, normalUsername } from "@/lib/accounts";
import { audit } from "@/lib/audit";
import { appendChained } from "@/lib/chainlog";
import { errorResponse } from "@/lib/http";
import { allow, clientIp, tooMany } from "@/lib/rateLimit";
import { nextStep } from "@/lib/staffSignIn";
import { readDb } from "@/lib/store";

// Step 1 of a doctor or staff sign-in: username and password. Step 2 (the authenticator code) is /api/staff/mfa.
export async function POST(req: Request) {
  try {
    const ip = clientIp(req);
    const body = (await req.json().catch(() => ({}))) as { username?: unknown; password?: unknown };
    const username = normalUsername(body.username);
    if (!allow(`staff-login:${ip}`, 20, 15 * 60_000) || !allow(`staff-login:${username}`, 10, 15 * 60_000)) return tooMany();
    const db = await readDb();
    const account = db.accounts?.find((a) => a.username === username && !a.disabledAt);
    const ok = account && typeof body.password === "string" && (await checkPassword(body.password, account.passwordHash));
    if (!account || !ok) {
      await appendChained("access.log", { who: `unknown (tried "${username.slice(0, 40)}")`, what: "dashboard sign-in failed: wrong username or password", ip });
      return Response.json({ error: "That username and password don't match.", code: "bad_login" }, { status: 401 });
    }
    await audit(`${account.role} "${account.name}" (${account.username})`, "password accepted, waiting for authenticator code", { ip });
    return Response.json(await nextStep(account.id));
  } catch (err) {
    return errorResponse(err);
  }
}
