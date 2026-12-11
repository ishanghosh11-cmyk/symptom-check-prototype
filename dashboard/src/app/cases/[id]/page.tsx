import { connection } from "next/server";
import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { SPECIALTY_LABEL, StatusBadge, UrgencyBadge } from "@/components/badges";
import { CaseActions } from "@/components/CaseActions";
import { LabWork } from "@/components/LabWork";
import { FollowUps } from "@/components/FollowUps";
import { PriorityControl } from "@/components/PriorityControl";
import { ageOf, historyCompleteForPrescribing, missingHistory } from "@/lib/rules";
import { ensureDraft, followUpOpen } from "@/lib/cases";
import { prescriptionConflicts } from "@/lib/allergies";
import { safetyWarnings } from "@/lib/interactions";
import { readDb } from "@/lib/store";

const label = (u: string) => ({ neuro: "Neuro", red_flag: "Urgent", watch: "Watch", routine: "Routine" })[u] ?? u;

async function CaseView({ params }: { params: Promise<{ id: string }> }) {
  await connection(); // always read fresh data at request time
  const { id } = await params;
  // Cases without a draft yet (like the sample cases) get one the first time a doctor opens them.
  await ensureDraft(id);
  const db = await readDb();
  const c = db.cases.find((x) => x.id === id);
  if (!c) notFound();
  const p = db.patients.find((x) => x.id === c.patientId)!;
  const d = c.aiDraft;
  const historyOk = historyCompleteForPrescribing(p);

  return (
    <>
      <p style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <Link href="/">Back to queue</Link>
        <Link className="button" href={`/patients/${p.id}?from=${c.id}`}>
          Patient history ({db.cases.filter((x) => x.patientId === p.id).length} visits)
        </Link>
      </p>
      <h1>
        {p.name} <span className="muted">· {ageOf(p)} y, {p.sex ?? "sex not given"}, {p.state}</span>
      </h1>
      <p style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        <UrgencyBadge c={c} /> <StatusBadge c={c} />
        <span className="badge">{SPECIALTY_LABEL[c.specialty]}</span>
        <span className="badge">{c.fee === 0 ? "Free visit" : `$${c.fee} visit`}</span>
        {c.visitType === "video" && <span className="badge neuro">Video visit</span>}
      </p>

      {c.status !== "referred" && !c.patientClosedAt && <PriorityControl caseId={c.id} current={c.urgency} />}
      {c.priorityChange && (
        <div className="alert info">
          {c.priorityChange.by} moved this case from {label(c.priorityChange.from)} to {label(c.priorityChange.to)}:{" "}
          {c.priorityChange.reason} ({new Date(c.priorityChange.at).toLocaleString()}).
        </div>
      )}
      {c.escalation && (
        <div className="alert error">
          Moved up from {c.escalation.from.replace("_", " ")} to {c.escalation.to === "red_flag" ? "urgent" : c.escalation.to}:{" "}
          {c.escalation.reason} ({new Date(c.escalation.at).toLocaleString()}).
        </div>
      )}

      {c.urgency === "neuro" && (
        <div className="alert neuro">
          Neurological symptoms: start a video visit now or refer to in-person care. A text-only result can&apos;t be
          sent for this case.
        </div>
      )}

      <div className="grid2">
        <section className="card">
          <h3>Patient&apos;s own words</h3>
          <dl className="qa">
            <dt>Chief complaint</dt>
            <dd>{c.chiefComplaint}</dd>
          </dl>
          {c.answers.map((a, i) => (
            <dl className="qa" key={i}>
              <dt>
                {a.askedBy === "doctor" ? "You asked: " : ""}
                {a.question}
              </dt>
              <dd>{a.answer}</dd>
            </dl>
          ))}
          <h3 style={{ marginTop: 20 }}>Profile</h3>
          <dl className="qa">
            <dt>Allergies</dt>
            <dd>{p.allergies.join(", ") || (p.noKnownAllergies ? "No known drug allergies (confirmed)" : <span className="badge warn">Not answered</span>)}</dd>
            <dt>Medications</dt>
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
          <h3>AI draft, for you only</h3>
          {!d ? (
            <p className="muted">No AI draft for this case.</p>
          ) : (
            <>
              <p className="muted" style={{ marginTop: 0, fontSize: 12 }}>
                {d.source === "claude" ? `Claude (${d.model})` : d.model} · prompt {d.promptVersion}
              </p>
              <p>{d.summary}</p>
              {d.redFlags.length > 0 && (
                <>
                  <strong>Things to check</strong>
                  <ul className="tight">
                    {d.redFlags.map((r) => (
                      <li key={r}>{r}</li>
                    ))}
                  </ul>
                </>
              )}
              <strong>Possible conditions and suggested medications</strong>
              <div className="muted" style={{ fontSize: 12 }}>Usual adult doses. Suggestions only: check dose, interactions and history.</div>
              <ol className="tight">
                {d.differential.map((x) => (
                  <li key={x.condition} style={{ marginBottom: 6 }}>
                    {x.condition} <span className="badge">{x.likelihood}</span>
                    <div className="muted">{x.reasoning}</div>
                    {x.medications && x.medications.length > 0 && (
                      <ul className="meds">
                        {x.medications.map((m) => {
                          const hit = prescriptionConflicts(m.name, p.allergies)[0];
                          return (
                            <li key={m.name} className={hit ? "conflict" : undefined}>
                              <span className="med-name">{m.name}</span> <span>{m.dose}</span>
                              {m.note && <span className="muted"> · {m.note}</span>}
                              {safetyWarnings(m.name, p).map((w) => (
                                <div key={w}>
                                  <span className="badge warn">{w}</span>
                                </div>
                              ))}
                              {hit && (
                                <div>
                                  <span className="badge red">Allergy: {hit.allergy}</span>{" "}
                                  {m.alternative ? <>Use instead: {m.alternative}</> : <>Choose another drug.</>}
                                </div>
                              )}
                            </li>
                          );
                        })}
                      </ul>
                    )}
                  </li>
                ))}
              </ol>
              <strong>Suggested plan</strong>
              <p style={{ marginTop: 4 }}>{d.suggestedPlan}</p>
              <strong>Evidence from PubMed</strong>
              {d.evidence && d.evidence.length > 0 ? (
                d.evidence.map((g) => (
                  <div key={g.condition} style={{ marginTop: 6 }}>
                    <div className="muted">{g.condition}</div>
                    <ul className="tight">
                      {g.articles.map((a) => (
                        <li key={a.pmid}>
                          <a href={a.url} target="_blank" rel="noreferrer">
                            {a.title}
                          </a>{" "}
                          <span className="muted">
                            {a.journal} {a.year}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                ))
              ) : (
                <p className="muted" style={{ marginTop: 4 }}>
                  No PubMed results (or PubMed could not be reached).
                </p>
              )}
            </>
          )}
        </section>
      </div>

      {(c.status === "approved" || c.status === "referred") && (
        <section className="card" style={{ marginTop: 16 }}>
          <h3>Follow-up questions</h3>
          <FollowUps caseId={c.id} followUps={c.followUps ?? []} open={followUpOpen(c)} closedAt={c.patientClosedAt} />
        </section>
      )}

      <section className="card" style={{ marginTop: 16 }}>
        <h3>Lab work</h3>
        <LabWork caseId={c.id} status={c.status} labs={c.labs ?? []} />
      </section>

      <section className="card" style={{ marginTop: 16 }}>
        <h3>Your decision</h3>
        <CaseActions
          caseId={c.id}
          status={c.status}
          urgency={c.urgency}
          visitType={c.visitType}
          historyComplete={historyOk}
          allergies={p.allergies}
          patient={p}
          noKnownAllergies={Boolean(p.noKnownAllergies)}
          historyMissing={missingHistory(p)}
          defaults={{
            assessment: d?.differential[0]?.condition ?? "",
            plan: d?.suggestedPlan ?? "",
            patientMessage: d?.patientMessage ?? "",
          }}
          result={c.result}
          pendingQuestion={c.pendingQuestion}
          referralReason={c.referralReason}
        />
      </section>
    </>
  );
}

export default function CasePage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={<p className="muted">Loading…</p>}>
      <CaseView params={params} />
    </Suspense>
  );
}
