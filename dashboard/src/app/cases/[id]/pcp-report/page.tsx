import { connection } from "next/server";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { ageOf } from "@/lib/rules";
import { readDb } from "@/lib/store";
import { logRecordView } from "@/lib/staffSession";
import { PrintButton } from "@/components/PrintButton";

// The visit report for the patient's primary care doctor (Texas Occupations Code § 111.005: within 72 hours,
// with the patient's consent). Print it or save it as a PDF, and send it only through a fax or Direct
// messaging service that has signed a BAA. Prototype: there is no such service connected yet.
async function Report({ params }: { params: Promise<{ id: string }> }) {
  await connection();
  const { id } = await params;
  const db = await readDb();
  const c = db.cases.find((x) => x.id === id);
  if (!c?.result) notFound();
  const p = db.patients.find((x) => x.id === c.patientId)!;
  await logRecordView("opened a PCP report", { caseId: c.id, patientId: p.id });
  const r = c.result;
  const doctor = db.doctors.find((d) => d.id === r.doctorId);
  return (
    <article className="card pcp-report" style={{ maxWidth: 800 }}>
      <div className="no-print alert warn">
        Prototype: made-up patient. Real reports go only to a primary care doctor the patient named and consented to,
        through a service under a BAA. <PrintButton />
      </div>
      <h1>Telemedicine visit report</h1>
      <p className="muted">Asynchronous (store-and-forward) visit · Symptom Check · sent to the patient&apos;s primary care doctor with their consent</p>
      <table>
        <tbody>
          <tr><th>To</th><td>{p.pcpName ?? "Not given"}</td></tr>
          <tr><th>Patient</th><td>{p.name}, date of birth {p.dateOfBirth} ({ageOf(p)} years)</td></tr>
          <tr><th>Biological sex at birth</th><td>{p.sex ?? "Not given"}</td></tr>
          <tr><th>Visit</th><td>{new Date(c.createdAt).toLocaleString()} · {c.chiefComplaint}</td></tr>
          <tr><th>Treating doctor</th><td>{r.doctorName}{doctor ? `, ${doctor.credentials}` : ""}</td></tr>
          <tr><th>Signed</th><td>{new Date(r.signedAt).toLocaleString()}</td></tr>
        </tbody>
      </table>
      <h3>Assessment</h3>
      <p>{r.assessment}</p>
      <h3>Plan</h3>
      <p>{r.plan}</p>
      {r.prescription && (
        <>
          <h3>Prescription</h3>
          <p>{r.prescription}{c.pharmacy ? ` · sent to ${c.pharmacy.name}` : ""}</p>
        </>
      )}
      {(c.labs ?? []).length > 0 && (
        <>
          <h3>Lab work</h3>
          {c.labs!.map((l) => (
            <p key={l.id}>
              {l.tests.join(", ")}:{" "}
              {l.results ? l.results.map((x) => `${x.test} ${x.value} ${x.unit} (ref ${x.range}${x.flag !== "normal" ? `, ${x.flag}` : ""})`).join("; ") : "results pending"}
            </p>
          ))}
        </>
      )}
      <h3>Patient history on file</h3>
      <p>
        Allergies: {p.allergies.join(", ") || (p.noKnownAllergies ? "no known allergies" : "not given")}. Medications: {p.medications.join(", ") || "none"}.
        Conditions: {p.conditions.join(", ") || "none"}.
      </p>
      <p className="muted" style={{ fontSize: 13 }}>
        An AI tool drafted a summary for the treating doctor, who reviewed the case independently and made every decision.
      </p>
    </article>
  );
}

export default function Page({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={<p className="muted">Loading…</p>}>
      <Report params={params} />
    </Suspense>
  );
}
