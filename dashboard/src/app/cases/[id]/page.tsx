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
import { ageOf, historyCompleteForPrescribing, missingHistory } from "@/lib/rules";
import { ensureDraft, followUpOpen } from "@/lib/cases";
import { prescriptionConflicts } from "@/lib/allergies";
import { safetyWarnings } from "@/lib/interactions";
import { readDb } from "@/lib/store";

const label = (u: string) => ({ neuro: "Neuro", red_flag: "Urgent", watch: "Watch", routine: "Routine" })[u] ?? u;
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
  const d = c.aiDraft;
  const historyOk = historyCompleteForPrescribing(p);
  const missing = missingHistory(p);
  const visits = db.cases.filter((x) => x.patientId === p.id).length;
  // Repeat patient: their earlier visits, newest first, shown right in this case.
  const earlier = db.cases
    .filter((x) => x.patientId === p.id && x.id !== c.id && x.createdAt < c.createdAt)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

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
              {ageOf(p)} years · {p.sex ?? "sex not given"} · {p.state}
            </div>
            <div className="chips">
              <UrgencyBadge c={c} /> <StatusBadge c={c} />
              <span className="badge">{SPECIALTY_LABEL[c.specialty]}</span>
              <span className="badge">{c.fee === 0 ? "Free visit" : `$${c.fee} visit`}</span>
              {c.visitType === "video" && <span className="badge neuro">Video visit</span>}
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
        <div className="facts">
          <div className={`fact ${p.allergies.length ? "alert-fact" : ""}`}>
            <div className="k">Allergies</div>
            <div className="v">{p.allergies.join(", ") || (p.noKnownAllergies ? "None known" : "Not answered")}</div>
          </div>
          <div className="fact">
            <div className="k">Current medicines</div>
            <div className="v">{p.medications.length ? `${p.medications.length}: ${p.medications.map((m) => m.split(" ")[0]).join(", ")}` : "None"}</div>
          </div>
          <div className="fact">
            <div className="k">Conditions</div>
            <div className="v">{p.conditions.join(", ") || "None"}</div>
          </div>
          <div className="fact">
            <div className="k">Prescribing</div>
            <div className="v">
              {historyOk ? <span className="badge ok dot">History complete</span> : <span className="badge warn dot">Missing {missing.length}</span>}
            </div>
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
          Neurological symptoms: start a video visit now or refer to in-person care. A text-only result can&apos;t be sent for
          this case.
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
                  empty={p.noKnownAllergies ? <span className="muted">No known drug allergies</span> : <span className="badge warn">Not answered</span>}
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
                {p.pcpName && <div className="muted" style={{ fontSize: 13 }}>{p.pcpShareConsent ? "Consented to a report" : "No consent to share"}</div>}
              </dd>
            </dl>
          </section>
        </div>

        {/* ---- Middle: what they said, labs, and the decision ---- */}
        <div className="col">
          <section className="card">
            <h3>In the patient&apos;s words</h3>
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
          </section>

          {earlier.length > 0 && (
            <section className="card">
              <h3>
                Repeat patient · {earlier.length} previous {earlier.length === 1 ? "visit" : "visits"}
              </h3>
              <PreviousVisits visits={earlier} />
            </section>
          )}

          {(c.attachments?.length ?? 0) > 0 && (
            <section className="card">
              <h3>Photos and videos from the patient ({c.attachments!.length})</h3>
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
                            · <a href={src} download>Download</a> (HEIC opens in Safari or Preview)
                          </>
                        )}
                      </figcaption>
                    </figure>
                  );
                })}
              </div>
            </section>
          )}

          {(c.status === "approved" || c.status === "referred") && (
            <section className="card">
              <h3>Follow-up questions</h3>
              <FollowUps caseId={c.id} followUps={c.followUps ?? []} open={followUpOpen(c)} closedAt={c.patientClosedAt} />
            </section>
          )}

          <section className="card">
            <h3>Lab work</h3>
            <LabWork caseId={c.id} status={c.status} labs={c.labs ?? []} />
          </section>

          <section className="card" style={{ borderTop: "3px solid var(--accent)" }}>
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
