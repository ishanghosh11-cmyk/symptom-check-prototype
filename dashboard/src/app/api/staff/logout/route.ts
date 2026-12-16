import { accountForSession, cookieValue, sessionCookie, who } from "@/lib/accounts";
import { appendChained } from "@/lib/chainlog";
import { readDb } from "@/lib/store";

export async function POST(req: Request) {
  const db = await readDb();
  const a = accountForSession(db, cookieValue(req));
  if (a) await appendChained("access.log", { who: who(a), what: "signed out" });
  return Response.json({ ok: true }, { headers: { "set-cookie": sessionCookie(req, null) } });
}
