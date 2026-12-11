import { connection } from "next/server";
import { Suspense } from "react";
import Link from "next/link";
import { SPECIALTY_LABEL, StatusBadge, URGENCY, UrgencyBadge, initials, waitText } from "@/components/badges";
import { ResetButton } from "@/components/ResetButton";
import { ageOf, DAILY_CASE_LIMIT, isOpen, sortQueue } from "@/lib/rules";
import { awaitingFollowUpReply, followUpOpen } from "@/lib/cases";
import { readDb } from "@/lib/store";
import type { Case } from "@/lib/types";

/** Any unanswered patient follow-up that tripped an urgent rule, not just the latest one. */
function pendingUrgent(c: Case): boolean {
  const msgs = c.followUps ?? [];
  const lastDoctor = msgs.map((m) => m.from).lastIndexOf("doctor");
  return msgs.slice(lastDoctor + 1).some((m) => m.urgent);
}

const LEVELS = ["neuro", "red_flag", "watch", "routine"] as const;

async function Queue() {
  await connection(); // always read fresh data at request time
  const db = await readDb();
  const patients = new Map(db.patients.map((p) => [p.id, p]));
  const queue = sortQueue(db.cases.filter(isOpen));
  const waiting = db.cases.filter((c) => c.status === "needs_info" || c.status === "awaiting_labs");
  const followUps = db.cases
    .filter(awaitingFollowUpReply)
    .sort(
      (a, b) =>
        Number(pendingUrgent(b)) - Number(pendingUrgent(a)) ||
        a.followUps!.at(-1)!.at.localeCompare(b.followUps!.at(-1)!.at),
    );
  const closed = db.cases
    .filter((c) => c.status === "approved" || c.status === "referred")
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
    .slice(0, 8);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const todayCount = db.cases.filter((c) => new Date(c.createdAt) >= today && c.status !== "referred").length;

  return (
    <>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", gap: 16, flexWrap: "wrap" }}>
        <div>
          <h1>Queue</h1>
          <p className="muted" style={{ margin: 0 }}>
            Highest priority first, then patients who just answered you, then longest wait.
          </p>
        </div>
        <ResetButton />
      </div>

      <div className="stats">
        {LEVELS.map((l) => (
          <div key={l} className={`stat ${l}`}>
            <div className="n">{queue.filter((c) => c.urgency === l).length}</div>
            <div className="l">{URGENCY[l].label}</div>
          </div>
        ))}
        <div className="stat followup">
          <div className="n">{followUps.length}</div>
          <div className="l">Follow-up questions</div>
        </div>
        <div className="stat">
          <div className="n">{waiting.length}</div>
          <div className="l">Waiting on patient or labs</div>
        </div>
        <div className="stat">
          <div className="n">
            {todayCount}
            <span className="muted" style={{ fontSize: 16, fontWeight: 600 }}>
              {" "}
              / {DAILY_CASE_LIMIT}
            </span>
          </div>
          <div className="l">Visits today</div>
        </div>
      </div>

      <div className="queue-layout">
        <div>
          <h2>
            Needs a doctor <span className="badge">{queue.length}</span>
          </h2>
          {queue.length === 0 ? (
            <div className="card muted">Nothing waiting. New cases from the phone app show up here.</div>
          ) : (
            LEVELS.map((level) => {
              const rows = queue.filter((c) => c.urgency === level);
              if (rows.length === 0) return null;
              return (
                <section key={level} className={`tier tier-${level}`}>
                  <div className="tier-head">
                    <UrgencyBadge c={rows[0]} /> <span className="muted">{URGENCY[level].hint}</span>
                    <span className="count">{rows.length}</span>
                  </div>
                  <div className="tier-cols">
                    <span>Patient</span>
                    <span>What they said</span>
                    <span>Specialty</span>
                    <span>Status</span>
                    <span style={{ textAlign: "right" }}>Waiting</span>
                  </div>
                  {rows.map((c) => {
                    const p = patients.get(c.patientId)!;
                    const abnormalLabs = c.labs?.some((l) => l.results?.some((r) => r.flag !== "normal"));
                    const labsBack = c.returnedToTopAt && c.labs?.some((l) => l.resultedAt === c.returnedToTopAt);
                    return (
                      <Link key={c.id} href={`/cases/${c.id}`} className="qrow">
                        <span className="who">
                          <span className="avatar">{initials(p.name)}</span>
                          <span style={{ minWidth: 0 }}>
                            <div className="qname">{p.name}</div>
                            <div className="qsub">
                              {ageOf(p)} y{p.sex ? ` · ${p.sex}` : ""}
                              {c.fee > 0 ? ` · $${c.fee}` : ""}
                            </div>
                          </span>
                        </span>
                        <span className="qcomplaint">{c.chiefComplaint}</span>
                        <span className="spec">
                          <span className="badge">{SPECIALTY_LABEL[c.specialty]}</span>
                        </span>
                        <span className="qmeta">
                          {c.escalation && (
                            <span className="badge red" title={c.escalation.reason}>
                              Moved up
                            </span>
                          )}
                          {c.priorityChange && !c.escalation && (
                            <span className="badge top" title={`${c.priorityChange.by}: ${c.priorityChange.reason}`}>
                              Set by doctor
                            </span>
                          )}
                          {labsBack ? (
                            <span className="badge top">Labs back</span>
                          ) : (
                            c.returnedToTopAt && <span className="badge top">Answered you</span>
                          )}
                          {abnormalLabs && !labsBack && <span className="badge warn">Abnormal labs</span>}
                          {c.status !== "submitted" && <StatusBadge c={c} />}
                        </span>
                        <span className="qwait">{waitText(c.returnedToTopAt ?? c.createdAt)}</span>
                      </Link>
                    );
                  })}
                </section>
              );
            })
          )}
        </div>

        <aside className="side">
          <h2>
            Follow-up questions <span className="badge top">{followUps.length}</span>
          </h2>
          <div className="mini">
            {followUps.length === 0 && <div className="empty">No questions waiting.</div>}
            {followUps.map((c) => {
              const p = patients.get(c.patientId)!;
              const last = c.followUps!.at(-1)!;
              return (
                <Link key={c.id} href={`/cases/${c.id}`} className="item">
                  <div className="item-top">
                    <strong>{p.name}</strong>
                    <span style={{ display: "flex", gap: 6, alignItems: "center" }}>
                      {pendingUrgent(c) && <span className="badge red">Urgent</span>}
                      <span className="muted" style={{ fontSize: 12 }}>
                        {waitText(last.at)}
                      </span>
                    </span>
                  </div>
                  <div className="item-text">&ldquo;{last.text}&rdquo;</div>
                </Link>
              );
            })}
          </div>

          <h2>
            Waiting on the patient or labs <span className="badge">{waiting.length}</span>
          </h2>
          <div className="mini">
            {waiting.length === 0 && <div className="empty">No open questions to patients.</div>}
            {waiting.map((c) => (
              <Link key={c.id} href={`/cases/${c.id}`} className="item">
                <div className="item-top">
                  <strong>{patients.get(c.patientId)!.name}</strong>
                  <StatusBadge c={c} />
                </div>
                <div className="item-text">
                  {c.status === "awaiting_labs"
                    ? `Labs: ${(c.labs ?? [])
                        .filter((l) => l.status === "ordered")
                        .flatMap((l) => l.tests)
                        .join(", ")}`
                    : `You asked: ${c.pendingQuestion}`}
                </div>
              </Link>
            ))}
          </div>

          <h2>Recently sent</h2>
          <div className="mini">
            {closed.length === 0 && <div className="empty">None yet.</div>}
            {closed.map((c) => (
              <Link key={c.id} href={`/cases/${c.id}`} className="item">
                <div className="item-top">
                  <strong>{patients.get(c.patientId)!.name}</strong>
                  <StatusBadge c={c} />
                </div>
                <div className="item-text">
                  {c.chiefComplaint}
                  <br />
                  {c.result?.doctorName ?? "Automatic rule"} · {followUpOpen(c) ? "Open for follow-up" : "Closed by patient"}
                </div>
              </Link>
            ))}
          </div>
        </aside>
      </div>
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
