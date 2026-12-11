import { connection } from "next/server";
import { Suspense } from "react";
import Link from "next/link";
import { SPECIALTY_LABEL, StatusBadge, UrgencyBadge, waitText } from "@/components/badges";
import { ResetButton } from "@/components/ResetButton";
import { ageOf, DAILY_CASE_LIMIT, isOpen, sortQueue } from "@/lib/rules";
import { readDb } from "@/lib/store";

async function Queue() {
  await connection(); // always read fresh data at request time
  const db = await readDb();
  const patients = new Map(db.patients.map((p) => [p.id, p]));
  const queue = sortQueue(db.cases.filter(isOpen));
  const waiting = db.cases.filter((c) => c.status === "needs_info");
  const closed = db.cases
    .filter((c) => c.status === "approved" || c.status === "referred")
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
    .slice(0, 10);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const todayCount = db.cases.filter((c) => new Date(c.createdAt) >= today && c.status !== "referred").length;

  return (
    <>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", gap: 16 }}>
        <div>
          <h1>Queue</h1>
          <p className="muted" style={{ margin: 0 }}>
            Neurological cases first, then other red flags, then cases where the patient just answered you, then by wait
            time. {todayCount} of {DAILY_CASE_LIMIT} visits used today.
          </p>
        </div>
        <ResetButton />
      </div>

      <h2>Needs a doctor ({queue.length})</h2>
      {queue.length === 0 ? (
        <p className="muted">Nothing waiting. New cases from the phone app show up here.</p>
      ) : (
        <table>
          <thead>
            <tr>
              <th>Patient</th>
              <th>Complaint</th>
              <th>Priority</th>
              <th>Specialty</th>
              <th>Status</th>
              <th>Waiting</th>
            </tr>
          </thead>
          <tbody>
            {queue.map((c) => {
              const p = patients.get(c.patientId)!;
              return (
                <tr key={c.id}>
                  <td>
                    <Link href={`/cases/${c.id}`}>{p.name}</Link>
                    <div className="muted">
                      {ageOf(p)} y, {p.sex ?? "sex not given"}, {p.state}
                    </div>
                  </td>
                  <td>{c.chiefComplaint}</td>
                  <td>
                    <UrgencyBadge c={c} />{" "}
                    {c.returnedToTopAt && <span className="badge top">Patient answered</span>}
                  </td>
                  <td>{SPECIALTY_LABEL[c.specialty]}</td>
                  <td>
                    <StatusBadge c={c} />
                  </td>
                  <td>{waitText(c.returnedToTopAt ?? c.createdAt)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}

      <h2>Waiting on the patient ({waiting.length})</h2>
      {waiting.length === 0 ? (
        <p className="muted">No open questions to patients.</p>
      ) : (
        <table>
          <tbody>
            {waiting.map((c) => (
              <tr key={c.id}>
                <td>
                  <Link href={`/cases/${c.id}`}>{patients.get(c.patientId)!.name}</Link>
                </td>
                <td>{c.chiefComplaint}</td>
                <td className="muted">You asked: {c.pendingQuestion}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      <h2>Recently closed</h2>
      {closed.length === 0 ? (
        <p className="muted">None yet.</p>
      ) : (
        <table>
          <tbody>
            {closed.map((c) => (
              <tr key={c.id}>
                <td>
                  <Link href={`/cases/${c.id}`}>{patients.get(c.patientId)!.name}</Link>
                </td>
                <td>{c.chiefComplaint}</td>
                <td>
                  <StatusBadge c={c} />
                </td>
                <td className="muted">{c.result?.doctorName ?? "Automatic rule"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </>
  );
}

export default function QueuePage() {
  return (
    <Suspense fallback={<p className="muted">Loading…</p>}>
      <Queue />
    </Suspense>
  );
}
