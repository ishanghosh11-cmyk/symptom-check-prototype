import { connection } from "next/server";
import { Suspense } from "react";
import Link from "next/link";
import { PharmacyStatus } from "@/components/PharmacyStatus";
import { RxAttestation, SignOffButton } from "@/components/SignOff";
import { prescriptionConflicts } from "@/lib/allergies";
import { currentStaff } from "@/lib/staffSession";
import type { Case, PatientProfile } from "@/lib/types";

const fmt = (iso: string) => new Date(iso).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });

function RxTable({ rows, patients, pending }: { rows: Case[]; patients: Map<string, PatientProfile>; pending: boolean }) {
  return (
    <table>
      <thead>
        <tr>
          <th>Patient</th>
          <th>Prescription</th>
          <th>Written</th>
          <th>Pharmacy</th>
          <th>{pending ? "" : "Approved"}</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((c) => {
          const p = patients.get(c.patientId);
          const conflicts = p ? prescriptionConflicts(c.result!.prescription!, p.allergies) : [];
          return (
            <tr key={c.id}>
              <td>
                <Link href={`/cases/${c.id}`}>{p?.name ?? "Unknown patient"}</Link>
                <div className="muted" style={{ fontSize: 13 }}>
                  {c.chiefComplaint}
                </div>
              </td>
              <td>
                {c.result!.prescription}
                {conflicts.map((x) => (
                  <div key={x.drug} className="badge red" style={{ marginTop: 4 }}>
                    Allergy: {x.allergy} ({x.family} family)
                  </div>
                ))}
              </td>
              <td style={{ whiteSpace: "nowrap" }}>{fmt(c.result!.signedAt)}</td>
              <td>
                <PharmacyStatus pharmacy={c.pharmacy} />
              </td>
              <td style={{ whiteSpace: "nowrap" }}>
                {pending ? (
                  <SignOffButton caseIds={[c.id]} label="Approve" />
                ) : (
                  <>
                    {fmt(c.rxSignoff!.at)}
                    {c.rxSignoff!.urgent && (
                      <div>
                        <span className="badge red">Urgent: sent right away</span>
                      </div>
                    )}
                    <div>
                      {c.pharmacy ? <span className="badge ok">Sent to pharmacy</span> : <span className="badge warn">Sends when patient picks a pharmacy</span>}
                    </div>
                  </>
                )}
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

async function Prescriptions() {
  await connection(); // always read fresh data at request time
  const staff = await currentStaff();
  if (!staff?.doctor) return <p>Only a doctor account has prescriptions.</p>;
  const { db, doctor } = staff;
  const patients = new Map(db.patients.map((p) => [p.id, p]));
  const mine = db.cases.filter((c) => c.status === "approved" && c.result?.prescription && c.result.doctorId === doctor.id);
  const waiting = mine.filter((c) => !c.rxSignoff).sort((a, b) => a.result!.signedAt.localeCompare(b.result!.signedAt));
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const approved = mine
    .filter((c) => c.rxSignoff)
    .sort((a, b) => b.rxSignoff!.at.localeCompare(a.rxSignoff!.at));
  const approvedToday = approved.filter((c) => new Date(c.rxSignoff!.at) >= today);
  const earlier = approved.filter((c) => new Date(c.rxSignoff!.at) < today).slice(0, 20);

  return (
    <RxAttestation>
      <p style={{ margin: "0 0 14px" }}>
        <Link href="/">← Back to queue</Link>
      </p>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", gap: 16, flexWrap: "wrap" }}>
        <div>
          <h1>My prescriptions</h1>
          <p className="muted" style={{ margin: 0 }}>
            Every prescription you write waits here for your end-of-day approval. It goes to the patient&apos;s pharmacy once you
            approve it and the patient has picked a pharmacy in the app. Prescriptions you marked urgent skip this and go out
            right away.
          </p>
        </div>
        <SignOffButton
          primary
          caseIds={waiting.map((c) => c.id)}
          label={waiting.length ? `Approve all ${waiting.length}` : "Nothing to approve"}
        />
      </div>

      <section className="card" style={{ marginTop: 16 }}>
        <h3>Waiting for your approval ({waiting.length})</h3>
        {waiting.length === 0 ? (
          <p className="muted">You&apos;re all caught up. New prescriptions show up here when you send a result with one.</p>
        ) : (
          <RxTable rows={waiting} patients={patients} pending />
        )}
      </section>

      <section className="card">
        <h3>Approved today ({approvedToday.length})</h3>
        {approvedToday.length === 0 ? <p className="muted">None yet today.</p> : <RxTable rows={approvedToday} patients={patients} pending={false} />}
      </section>

      {earlier.length > 0 && (
        <section className="card">
          <h3>Earlier</h3>
          <RxTable rows={earlier} patients={patients} pending={false} />
        </section>
      )}
    </RxAttestation>
  );
}

export default function Page() {
  return (
    <Suspense fallback={<p className="muted">Loading…</p>}>
      <Prescriptions />
    </Suspense>
  );
}
