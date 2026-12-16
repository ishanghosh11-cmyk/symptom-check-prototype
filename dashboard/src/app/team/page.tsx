import { connection } from "next/server";
import { Suspense } from "react";
import { AddAccount, AccountActions } from "@/components/TeamAdmin";
import { currentStaff } from "@/lib/staffSession";
import { capFor } from "@/lib/caseload";

const fmt = (iso?: string) => (iso ? new Date(iso).toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short" }) : "Never");

// Admins add and remove doctor and staff accounts. Every change is in the audit log.
async function Team() {
  await connection();
  const staff = await currentStaff();
  if (!staff?.account.admin) return <p>Only an admin can open this page.</p>;
  const { db, account: me } = staff;
  return (
    <>
      <h1>Team</h1>
      <p className="muted">
        Everyone who uses the dashboard has their own account, with a password and an authenticator app code. Doctors review
        visits and sign results. Staff (founder, support) can hand out patient codes but can&apos;t open patient records.
        Admins can add people and read the logs.
      </p>
      <section className="card">
        <table>
          <thead>
            <tr>
              <th>Name</th>
              <th>Username</th>
              <th>Role</th>
              <th>Sign-in</th>
              <th>Last sign-in</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {(db.accounts ?? []).map((a) => {
              const doctor = db.doctors.find((d) => d.id === a.doctorId);
              return (
                <tr key={a.id} style={a.disabledAt ? { opacity: 0.5 } : undefined}>
                  <td>
                    {a.name}
                    {a.id === me.id && <span className="muted"> (you)</span>}
                  </td>
                  <td>{a.username}</td>
                  <td>
                    {a.role === "doctor" ? "Doctor" : "Staff"}
                    {a.admin ? " · admin" : ""}
                    {doctor && (
                      <div className="muted" style={{ fontSize: 12 }}>
                        {doctor.paused ? "Queue paused" : "Taking visits"} · cap {capFor(doctor)}/day
                      </div>
                    )}
                  </td>
                  <td>
                    {a.disabledAt ? (
                      <span className="badge">Turned off</span>
                    ) : a.mfaEnabledAt ? (
                      <span className="badge ok">Password + authenticator</span>
                    ) : (
                      <span className="badge warn">Not set up yet</span>
                    )}
                  </td>
                  <td>{fmt(a.lastSignInAt)}</td>
                  <td>{a.id !== me.id && <AccountActions id={a.id} disabled={Boolean(a.disabledAt)} />}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </section>
      <section className="card">
        <h3>Add a person</h3>
        <AddAccount />
      </section>
    </>
  );
}

export default function Page() {
  return (
    <Suspense fallback={<p className="muted">Loading…</p>}>
      <Team />
    </Suspense>
  );
}
