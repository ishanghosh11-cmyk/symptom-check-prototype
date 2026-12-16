import Link from "next/link";
import { connection } from "next/server";
import { LiveUpdates } from "@/components/LiveUpdates";
import { SignOutButton } from "@/components/SignOutButton";
import { currentStaff } from "@/lib/staffSession";

// Top bar links for whoever is signed in. Staff (non-doctor) accounts don't see patient records.
export async function StaffNav() {
  await connection();
  const staff = await currentStaff();
  if (!staff) return null;
  const { account, doctor } = staff;
  return (
    <>
      {doctor && (
        <>
          <Link href="/prescriptions" style={{ fontWeight: 600 }}>
            Prescriptions
          </Link>
          <Link href="/labs" style={{ fontWeight: 600 }}>
            Labs
          </Link>
        </>
      )}
      <Link href="/codes" style={{ fontWeight: 600 }}>
        Patient codes
      </Link>
      {account.admin && (
        <>
          <Link href="/activity" style={{ fontWeight: 600 }}>
            Logs
          </Link>
          <Link href="/team" style={{ fontWeight: 600 }}>
            Team
          </Link>
        </>
      )}
      <span style={{ display: "flex", gap: 12, alignItems: "center", marginLeft: "auto" }}>
        {doctor && <LiveUpdates />}
        {doctor?.paused && <span className="badge red">Queue paused</span>}
        <span className="who">
          <span className="muted">{account.name}</span>
          <SignOutButton />
        </span>
      </span>
    </>
  );
}
