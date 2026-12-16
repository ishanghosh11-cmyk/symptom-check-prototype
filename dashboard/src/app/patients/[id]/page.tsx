import { connection } from "next/server";
import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { StatusBadge, UrgencyBadge } from "@/components/badges";
import { ageOf, historyCompleteForPrescribing } from "@/lib/rules";
import { PharmacyStatus } from "@/components/PharmacyStatus";
import { readDb } from "@/lib/store";
import { logRecordView } from "@/lib/staffSession";

function fmt(iso: string) {
  return new Date(iso).toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short" });
}

async function HistoryView({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ from?: string }>;
}) {
  await connection();
  const { id } = await params;
  const { from } = await searchParams;
  const db = await readDb();
  const p = db.patients.find((x) => x.id === id);
  if (!p) notFound();
  await logRecordView("opened a patient's history", { patientId: p.id });
  const visits = db.cases
    .filter((c) => c.patientId === id)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const historyOk = historyCompleteForPrescribing(p);

  return (
    <>
      <p>
        {from ? <Link href={`/cases/${from}`}>Back to case</Link> : <Link href="/">Back to queue</Link>}
      </p>
      <h1>
        {p.name} <span className="muted">· patient history</span>
      </h1>
      <p className="muted">
        {ageOf(p)} y, {p.sex ?? "sex not given"}, {p.state} · born {p.dateOfBirth} · {visits.length} visit
        {visits.length === 1 ? "" : "s"} · {Math.min(p.freeVisitsUsed, 5)} of 5 free visits used
      </p>
      {!historyOk && (
        <div className="alert error">History is incomplete, so prescriptions are locked for this patient.</div>
      )}

      <div className="grid2">
        <section className="card">
          <h3>Medical history</h3>
          <dl className="qa">
            <dt>Allergies</dt>
            <dd>{p.allergies.join(", ") || (p.noKnownAllergies ? "No known drug allergies (confirmed)" : <span className="badge warn">Not answered</span>)}</dd>
            <dt>Current medications</dt>
            <dd>{p.medications.join(", ") || "None"}</dd>
            <dt>Conditions</dt>
            <dd>{p.conditions.join(", ") || "None"}</dd>
            <dt>Past medical history</dt>
            <dd>{p.pastHistory || <span className="badge warn">Missing</span>}</dd>
            <dt>Prescription history</dt>
            <dd>{p.prescriptionHistory || <span className="badge warn">Missing</span>}</dd>
            <dt>Family history</dt>
            <dd>{p.familyHistory || <span className="badge warn">Missing</span>}</dd>
            <dt>Primary care doctor</dt>
            <dd>
              {p.pcpName ?? "None"}
              {p.pcpName && (p.pcpShareConsent ? " (consented to a report)" : " (no consent to share)")}
            </dd>
          </dl>
        </section>

        <section className="card">
          <h3>Past visits</h3>
          {visits.length === 0 && <p className="muted">No visits yet.</p>}
          {visits.map((c) => (
            <div key={c.id} style={{ borderTop: "1px solid var(--line)", paddingTop: 10, marginTop: 10 }}>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
                <strong>{fmt(c.createdAt)}</strong> <UrgencyBadge c={c} /> <StatusBadge c={c} />
                {c.id === from && <span className="badge">This visit</span>}
              </div>
              <p style={{ margin: "6px 0" }}>{c.chiefComplaint}</p>
              {c.result ? (
                <dl className="qa">
                  <dt>Assessment</dt>
                  <dd>{c.result.assessment}</dd>
                  <dt>Plan</dt>
                  <dd>{c.result.plan}</dd>
                  {c.result.prescription && (
                    <>
                      <dt>Prescription</dt>
                      <dd>{c.result.prescription}</dd>
                      <dt>Pharmacy</dt>
                      <dd>
                        <PharmacyStatus pharmacy={c.pharmacy} />
                      </dd>
                    </>
                  )}
                  <dt>Signed</dt>
                  <dd>
                    {c.result.doctorName}, {fmt(c.result.signedAt)}
                  </dd>
                </dl>
              ) : c.referralReason ? (
                <p className="muted">Referred: {c.referralReason}</p>
              ) : (
                <p className="muted">No result yet.</p>
              )}
              {(c.labs ?? []).map((l) => (
                <p key={l.id} className="muted" style={{ margin: "4px 0" }}>
                  Labs ({l.lab}): {l.tests.join(", ")} ·{" "}
                  {l.results
                    ? l.results.map((x) => `${x.test} ${x.value}${x.unit ? ` ${x.unit}` : ""}${x.flag !== "normal" ? ` (${x.flag})` : ""}`).join("; ")
                    : "waiting on results"}
                </p>
              ))}
              {c.id !== from && <Link href={`/cases/${c.id}`}>Open visit</Link>}
            </div>
          ))}
        </section>
      </div>
    </>
  );
}

export default function PatientHistoryPage(props: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ from?: string }>;
}) {
  return (
    <Suspense fallback={<p className="muted">Loading…</p>}>
      <HistoryView {...props} />
    </Suspense>
  );
}
