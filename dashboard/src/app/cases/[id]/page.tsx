import { connection } from "next/server";
import { Suspense, type ReactNode } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { SPECIALTY_LABEL, StatusBadge, UrgencyBadge, initials } from "@/components/badges";
import { CaseActions } from "@/components/CaseActions";
import { LabWork } from "@/components/LabWork";
import { FollowUps } from "@/components/FollowUps";
import { PriorityControl } from "@/components/PriorityControl";
import { PreviousVisits } from "@/components/PreviousVisits";
import { Tabs, type Tab } from "@/components/Tabs";
import { ageOf, historyCompleteForPrescribing, missingHistory } from "@/lib/rules";
import { ensureDraft, followUpOpen } from "@/lib/cases";
import { trailFor } from "@/lib/case-trail";
import { prescriptionConflicts } from "@/lib/allergies";
import { safetyWarnings } from "@/lib/interactions";
import { readDb } from "@/lib/store";
import { currentStaff, logRecordView } from "@/lib/staffSession";
import { isNewVisit, loadOf } from "@/lib/caseload";

const label = (u: string) => ({ neuro: "Neuro", red_flag: "Urgent", watch: "Watch", routine: "Routine" })[u] ?? u;
const AUDIT_LABEL: Record<string, string> = {
  "case.created": "Visit sent",
  "case.auto_referred": "Referred out automatically",
  "ai.drafted": "AI draft written",
  "patient.answered": "Patient answered",
  "patient.follow_up": "Patient follow-up question",
  "patient.closed_visit": "Patient closed the visit",
  "doctor.open": "Doctor opened the case",
  "doctor.approve": "Doctor signed and sent",
  "doctor.ask": "Doctor asked",
  "doctor.refer": "Doctor referred out",
  "doctor.video": "Video visit started",
  "doctor.order_labs": "Labs ordered",
  "doctor.lab_results": "Lab results entered",
  "doctor.reply_followup": "Doctor replied",
  "doctor.set_priority": "Priority changed",
  "doctor.pcp_report_sent": "PCP report sent",
  "doctor.lab_reviewed": "Lab results reviewed",
  "doctor.rx_signoff": "Prescription approved for sending",
  "patient.accepted_terms": "Patient accepted the terms",
  "patient.accepted_ai_disclosure": "Patient accepted the AI disclosure",
};
const LIKELY = { high: 90, medium: 55, low: 20 } as const;

function Tags({ items, empty, cls }: { items: string[]; empty: ReactNode; cls?: string }) {
  if (items.length === 0) return <>{empty}</>;
  return (
    <div className="tags">
      {items.map((x) => (
        <span key={x} className={`tag ${cls ?? ""}`}>
          {x}
        </span>
      ))}
    </div>
  );
}

async function CaseView({ params }: { params: Promise<{ id: string }> }) {
  await connection(); // always read fresh data at request time
  const { id } = await params;
  // Cases without a draft yet (like the sample cases) get one the first time a doctor opens them.
  await ensureDraft(id);
  const db = await readDb();
  const c = db.cases.find((x) => x.id === id);
  if (!c) notFound();
  const p = db.patients.find((x) => x.id === c.patientId)!;
  const me = await currentStaff();
  await logRecordView("opened a visit", { caseId: c.id, patientId: p.id });
  const load = me?.doctor ? loadOf(db, me.doctor) : undefined;
  const d = c.aiDraft;
  const historyOk = historyCompleteForPrescribing(p);
  const missing = missingHistory(p);
  const visits = db.cases.filter((x) => x.patientId === p.id).length;
  // Repeat patient: their earlier visits, newest first, shown right in this case.
  const earlier = db.cases
    .filter((x) => x.patientId === p.id && x.id !== c.id && x.createdAt < c.createdAt)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  // The middle of the page is a few short tabs instead of one long scroll, so the decision stays near the top.
  const abnormalCount = (c.labs ?? []).flatMap((l) => (l.results ?? []).filter((r) => r.flag !== "normal")).length;
  const tabs: Tab[] = [
    {
      id: "visit",
      label: "Visit",
      content: (
        <>
          <p className="quote">&ldquo;{c.chiefComplaint}&rdquo;</p>
          <div className="qa-grid">
            {c.answers.map((a, i) => (
              <div key={i} className={`qa-item ${a.askedBy === "doctor" ? "doctor" : ""}`}>
                <div className="q">
                  {a.askedBy === "doctor" ? "You asked: " : ""}
                  {a.question}
                </div>
                <div className="a">{a.answer}</div>
              </div>
            ))}
          </div>
        </>
      ),
    },
  ];
  if ((c.attachments?.length ?? 0) > 0)
    tabs.push({
      id: "media",
      label: "Photos",
      count: c.attachments!.length,
      content: (
        <div className="media-grid">
          {c.attachments!.map((m) => {
            const src = `/api/doctor/cases/${c.id}/attachments/${m.id}`;
            const when = new Date(m.at).toLocaleString([], { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
            return (
              <figure key={m.id} className="media-item">
                {m.kind === "video" ? (
                  <video src={src} controls preload="metadata" playsInline />
                ) : (
                  <a href={src} target="_blank" rel="noreferrer" title="Open full size">
                    {/* eslint-disable-next-line @next/next/no-img-element -- private file behind the doctor password */}
                    <img src={src} alt={`Photo from ${p.name}, ${when}`} />
                  </a>
                )}
                <figcaption className="muted">
                  {m.kind === "video" ? "Video" : "Photo"} · {when}
                  {m.mime === "image/heic" && (
                    <>
                      {" "}
                      ·{" "}
                      <a href={src} download>
                        Download
                      </a>{" "}
                      (HEIC opens in Safari or Preview)
                    </>
                  )}
                </figcaption>
              </figure>
            );
          })}
        </div>
      ),
    });
  tabs.push({
    id: "labs",
    label: "Labs",
    count: abnormalCount || (c.labs?.length ?? 0),
    alert: abnormalCount > 0,
    content: <LabWork caseId={c.id} status={c.status} labs={c.labs ?? []} />,
  });
  if (earlier.length > 0)
    tabs.push({ id: "history", label: "Previous visits", count: earlier.length, content: <PreviousVisits visits={earlier} /> });
  if (c.status === "approved" || c.status === "referred")
    tabs.push({
      id: "followups",
      label: "Follow-ups",
      count: c.followUps?.length ?? 0,
      content: <FollowUps caseId={c.id} followUps={c.followUps ?? []} open={followUpOpen(c)} closedAt={c.patientClosedAt} />,
    });
  const trail = trailFor(db, c.id).reverse();

  // Abnormal labs are shown as compact chips; the rest of the AI's notes as a list.
  const abnormal = (c.labs ?? []).flatMap((l) => (l.results ?? []).filter((r) => r.flag !== "normal"));
  const notes = (d?.redFlags ?? []).filter((r) => !/^Lab (high|low|abnormal):/.test(r));

  return (
    <>
      <p style={{ margin: "0 0 14px" }}>
        <Link href="/">← Back to queue</Link>
      </p>

      <section className="card">
        <div className="case-head">
          <span className="avatar lg">{initials(p.name)}</span>
          <div className="title">
            <h1 style={{ margin: 0 }}>{p.name}</h1>
            <div className="sub">
              {ageOf(p)} years · Biological sex at birth: {p.sex ?? "not given"}
              {p.genderIdentity ? ` · Gender identity: ${p.genderIdentity}` : ""} · {p.state}
            </div>
            <div className="chips">
              <UrgencyBadge c={c} /> <StatusBadge c={c} />
              <span className={`badge ${p.allergies.length ? "red" : p.noKnownAllergies ? "ok" : "warn"}`}>
                {p.allergies.length
                  ? `Allergic: ${p.allergies.join(", ")}`
                  : p.noKnownAllergies
                    ? "No known allergies"
                    : "Allergies not answered"}
              </span>
              {historyOk ? null : <span className="badge warn">History missing {missing.length}: can&apos;t prescribe</span>}
              <span className="badge">{SPECIALTY_LABEL[c.specialty]}</span>
              <span className="badge">{c.fee === 0 ? "Free visit" : `$${c.fee} visit`}</span>
              {c.visitType === "video" && <span className="badge neuro">Video visit</span>}
              {c.locationConfirmed && (
                <span className="badge" title={`Confirmed ${new Date(c.locationConfirmed.at).toLocaleString()}`}>
                  In Texas: confirmed
                </span>
              )}
              {c.legalVersion && (
                <span className="badge" title="Terms, telehealth consent and AI disclosure the patient accepted">
                  Consent v{c.legalVersion}
                </span>
              )}
              {c.lastNotice && (
                <span
                  className={`badge dot ${c.lastNotice.result === "sent" ? "ok" : c.lastNotice.result === "no_phone" ? "warn" : "red"}`}
                  title={`"${c.lastNotice.title}" at ${new Date(c.lastNotice.at).toLocaleString()}`}
                >
                  {c.lastNotice.result === "sent"
                    ? `Patient notified on phone · ${new Date(c.lastNotice.at).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}`
                    : c.lastNotice.result === "no_phone"
                      ? "No phone registered: patient sees it only in the app"
                      : "Phone notification failed: check the dashboard's internet"}
                </span>
              )}
            </div>
          </div>
          <div style={{ display: "grid", gap: 10, justifyItems: "end" }}>
            <Link className="button" href={`/patients/${p.id}?from=${c.id}`}>
              Patient history · {visits} {visits === 1 ? "visit" : "visits"}
            </Link>
            {c.status !== "referred" && !c.patientClosedAt && <PriorityControl caseId={c.id} current={c.urgency} />}
          </div>
        </div>
      </section>

      {c.priorityChange && (
        <div className="alert info">
          {c.priorityChange.by} moved this case from {label(c.priorityChange.from)} to {label(c.priorityChange.to)}:{" "}
          {c.priorityChange.reason} ({new Date(c.priorityChange.at).toLocaleString()}).
        </div>
      )}
      {c.escalation && (
        <div className="alert error">
          Moved up from {label(c.escalation.from)} to {label(c.escalation.to)}: {c.escalation.reason} (
          {new Date(c.escalation.at).toLocaleString()}).
        </div>
      )}
      {c.urgency === "neuro" && (
        <div className="alert neuro">
          Neurological symptoms: start a video visit now or refer to in-person care. A text-only result can&apos;t be sent for this case.
        </div>
      )}

      <div className="case-layout">
        {/* ---- Left: who the patient is ---- */}
        <div className="col">
          <section className="card snap">
            <h3>Patient snapshot</h3>
            <dl>
              <dt>Allergies</dt>
              <dd>
                <Tags
                  items={p.allergies}
                  cls="allergy"
                  empty={
                    p.noKnownAllergies ? (
                      <span className="muted">No known drug allergies</span>
                    ) : (
                      <span className="badge warn">Not answered</span>
                    )
                  }
                />
              </dd>
              <dt>Medicines</dt>
              <dd>
                <Tags items={p.medications} empty={<span className="muted">None</span>} />
              </dd>
              <dt>Conditions</dt>
              <dd>
                <Tags items={p.conditions} empty={<span className="muted">None</span>} />
              </dd>
              <dt>Past medical history</dt>
              <dd>{p.pastHistory || <span className="badge warn">Missing</span>}</dd>
              <dt>Prescription history</dt>
              <dd>{p.prescriptionHistory || <span className="badge warn">Missing</span>}</dd>
              <dt>Family history</dt>
              <dd>{p.familyHistory || <span className="badge warn">Missing</span>}</dd>
              <dt>Primary care doctor</dt>
              <dd>
                {p.pcpName ?? <span className="muted">None</span>}
                {p.pcpName && (
                  <div className="muted" style={{ fontSize: 13 }}>
                    {p.pcpShareConsent ? "Consented to a report" : "No consent to share"}
                  </div>
                )}
              </dd>
            </dl>
          </section>
        </div>

        {/* ---- Middle: the visit in tabs, then the decision ---- */}
        <div className="col">
          <section className="card tab-card">
            <Tabs tabs={tabs} initial={followUpOpen(c) && c.followUps?.at(-1)?.from === "patient" ? "followups" : "visit"} />
          </section>

          <section className="card" style={{ borderTop: "3px solid var(--accent)" }}>
            <h3>Your decision</h3>
            {load && !load.takingNew && isNewVisit(c) && (
              <div className="alert warn">
                {load.paused
                  ? "Your queue is paused, so you can read this visit but not take it. Resume your queue on the main page to take it."
                  : `You've finished ${load.done} visits today, your daily cap of ${load.cap}. You can read this visit, but leave it for another doctor or raise your cap on the main page.`}
              </div>
            )}
            <CaseActions
              caseId={c.id}
              status={c.status}
              urgency={c.urgency}
              visitType={c.visitType}
              historyComplete={historyOk}
              allergies={p.allergies}
              patient={p}
              noKnownAllergies={Boolean(p.noKnownAllergies)}
              historyMissing={missing}
              pharmacy={c.pharmacy}
              rxSignoff={c.rxSignoff}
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

          <section className="card">
            <details>
              <summary>
                <h3 style={{ display: "inline" }}>Audit trail</h3>{" "}
                <span className="muted" style={{ fontSize: 13 }}>
                  · {trail.length} {trail.length === 1 ? "entry" : "entries"}, permanent record
                </span>
              </summary>
              {trail.length === 0 ? (
                <p className="muted">No recorded actions yet. Sample cases start their trail when you act on them.</p>
              ) : (
                <ol className="audit">
                  {trail.map((e) => (
                    <li key={e.id}>
                      <span className="when">{new Date(e.at).toLocaleString([], { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}</span>
                      <span className="who">{e.actor.name ?? (e.actor.kind === "system" ? (e.actor.id === "ai" ? "AI" : "Rules") : "Patient")}</span>
                      <span className="what">
                        {AUDIT_LABEL[e.action] ?? e.action}
                        {e.detail && <span className="muted"> · {e.detail}</span>}
                      </span>
                    </li>
                  ))}
                </ol>
              )}
            </details>
          </section>
        </div>

        {/* ---- Right: the AI draft ---- */}
        <div className="col col-ai">
          <section className="card">
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 8 }}>
              <h3 style={{ margin: 0 }}>AI draft · for you only</h3>
              {d && (
                <span className="muted" style={{ fontSize: 11 }}>
                  {d.source === "claude" ? `Claude (${d.model})` : "Stand-in AI"} · {d.promptVersion}
                </span>
              )}
            </div>
            {!d ? (
              <p className="muted">No AI draft for this case.</p>
            ) : (
              <div style={{ marginTop: 12 }}>
                {(notes.length > 0 || abnormal.length > 0) && (
                  <div className="ai-section">
                    <strong>Things to check</strong>
                    <div className="flags">
                      {notes.map((r) => (
                        <div key={r} className={`flag ${/(ER now|Urgent|emergency|911)/i.test(r) ? "urgent" : ""}`}>
                          {r}
                        </div>
                      ))}
                    </div>
                    {abnormal.length > 0 && (
                      <>
                        <div className="muted" style={{ fontSize: 12, margin: "12px 0 6px" }}>
                          Abnormal labs ({abnormal.length})
                        </div>
                        <div className="labchips">
                          {abnormal.map((r) => (
                            <span key={r.test} className={`labchip ${r.flag === "low" ? "low" : ""}`} title={`Reference ${r.range}`}>
                              {r.flag === "low" ? "↓" : r.flag === "high" ? "↑" : "!"} {r.test} {r.value}
                            </span>
                          ))}
                        </div>
                      </>
                    )}
                  </div>
                )}

                <div className="ai-section">
                  <strong>Possible conditions</strong>
                  <div className="ddx">
                    {d.differential.map((x, i) => (
                      <div key={x.condition} className="ddx-item">
                        <div className="ddx-top">
                          <span className="rank">{i + 1}</span>
                          <span className="name">{x.condition}</span>
                          <span className="likely" title={`Likelihood: ${x.likelihood}`}>
                            <span style={{ width: `${LIKELY[x.likelihood]}%` }} />
                          </span>
                          <span className="muted" style={{ fontSize: 12, width: 52 }}>
                            {x.likelihood}
                          </span>
                        </div>
                        <div className="why">{x.reasoning}</div>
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
                      </div>
                    ))}
                  </div>
                  <div className="muted" style={{ fontSize: 12, marginTop: 8 }}>
                    Usual adult doses. Suggestions only: check dose, interactions and history.
                  </div>
                </div>

                <div className="ai-section">
                  <strong>Suggested plan</strong>
                  <div className="plan">{d.suggestedPlan}</div>
                </div>

                <div className="ai-section">
                  <details className="evidence">
                    <summary>Case summary</summary>
                    <p style={{ marginBottom: 0 }}>{d.summary}</p>
                  </details>
                </div>

                <div className="ai-section">
                  <details className="evidence">
                    <summary>Evidence from PubMed ({d.evidence?.reduce((n, g) => n + g.articles.length, 0) ?? 0})</summary>
                    {d.evidence && d.evidence.length > 0 ? (
                      d.evidence.map((g) => (
                        <div key={g.condition} style={{ marginTop: 8 }}>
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
                      <p className="muted" style={{ marginBottom: 0 }}>
                        No PubMed results (or PubMed could not be reached).
                      </p>
                    )}
                  </details>
                </div>
              </div>
            )}
          </section>
        </div>
      </div>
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
