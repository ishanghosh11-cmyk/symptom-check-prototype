// The steps of a doctor or staff sign-in after the password: change a temporary password, set up the
// authenticator app (first time only), then type a 6-digit code. Shared by the login and setup routes.
import QRCode from "qrcode";
import { issueTicket, newMfaSecret, otpauthUri } from "./accounts";
import { updateDb } from "./store";
import type { StaffAccount } from "./types";

export type NextStep =
  | { next: "change_password"; ticket: string; name: string }
  | { next: "enroll"; ticket: string; name: string; secret: string; uri: string; qr: string }
  | { next: "mfa"; ticket: string; name: string };

export async function nextStep(accountId: string): Promise<NextStep> {
  const { account, ticket } = await updateDb((db) => {
    const a = db.accounts!.find((x) => x.id === accountId)!;
    if (!a.mfaEnabledAt && !a.mfaSecret && !a.mustChangePassword) a.mfaSecret = newMfaSecret(); // shown once, until confirmed
    return { account: { ...a } as StaffAccount, ticket: issueTicket(db, a) };
  });
  if (account.mustChangePassword) return { next: "change_password", ticket, name: account.name };
  if (!account.mfaEnabledAt) {
    const uri = otpauthUri(account, account.mfaSecret!);
    const qr = await QRCode.toString(uri, { type: "svg", margin: 1, width: 200 });
    return { next: "enroll", ticket, name: account.name, secret: account.mfaSecret!, uri, qr };
  }
  return { next: "mfa", ticket, name: account.name };
}
