import { connection } from "next/server";
import { Suspense, type ReactNode } from "react";
import Link from "next/link";
import { SPECIALTY_LABEL, StatusBadge, URGENCY, initials, waitText } from "@/components/badges";
import { ResetButton } from "@/components/ResetButton";
import { ageOf, countsTowardDailyLimit, DAILY_CASE_LIMIT, isOpen, sortQueue } from "@/lib/rules";
import { awaitingFollowUpReply, followUpOpen } from "@/lib/cases";
import { currentStaff } from "@/lib/staffSession";
import { loadOf, MAX_DAILY_CAP } from "@/lib/caseload";
import { QueueControls } from "@/components/QueueControls";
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
  const staff = await currentStaff();
  if (!staff?.doctor) return <p>Only doctor accounts see the patient queue.</p>;
  const { db } = staff;
  const load = loadOf(db, staff.doctor);
  const patients = new Map(db.patients.map((p) => [p.id, p]));
  const queue = sortQueue(db.cases.filter(isOpen));
  const waiting = db.cases.filter((c) => c.status === "needs_info" || c.status === "awaiting_labs");
  const followUps = db.cases
    .filter(awaitingFollowUpReply)
    .sort((a, b) => Number(pendingUrgent(b)) - Number(pendingUrgent(a)) || a.followUps!.at(-1)!.at.localeCompare(b.followUps!.at(-1)!.at));
  const closed = db.cases
    .filter((c) => c.status === "approved" || c.status === "referred")
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
    .slice(0, 8);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const todayCount = db.cases.filter((c) => countsTowardDailyLimit(c, today)).length;
  // The queue is already sorted: neuro, urgent, patients who answered you, then longest wait. A paused doctor or
  // one at their daily cap only gets visits they already started (a patient answered their question).
  const next = load.takingNew ? queue[0] : queue.find((c) => c.returnedToTopAt);
  const nextPatient = next ? patients.get(next.patientId) : undefined;
  const urgentCount = queue.filter((c) => c.urgency === "neuro" || c.urgency === "red_flag").length;

  return (
    <>
      {/* ---- At a glance: who's next, and how the day is going ---- */}
      <QueueControls paused={load.paused} done={load.done} cap={load.cap} max={MAX_DAILY_CAP} />
      <div className="glance">
        {next ? (
          <Link href={`/cases/${next.id}`} className={`next-up next-${next.urgency}`}>
            <span className="avatar">{initials(nextPatient!.name)}</span>
            <span className="next-body">
              <span className="next-label">
                Up next · {URGENCY[next.urgency].label} · waiting {waitText(next.returnedToTopAt ?? next.createdAt)}
              </span>
              <span className="next-name">
                {nextPatient!.name}{" "}
                <span className="muted">
                  · {ageOf(nextPatient!)} y{nextPatient!.sex ? ` · ${nextPatient!.sex} at birth` : ""}
                </span>
              </span>
              <span className="next-text">{next.chiefComplaint}</span>
            </span>
            <span className="next-go">Start next case →</span>
          </Link>
        ) : (
          <div className="next-up next-empty">
            <span className="next-body">
              <span className="next-name">{load.takingNew ? "All caught up" : load.paused ? "Queue paused" : "Daily cap reached"}</span>
              <span className="next-text muted">
                {load.takingNew ? "No patients waiting for you right now." : "You're not taking new visits. Visits you started still come back to you."}
              </span>
            </span>
          </div>
        )}
        <div className="stats">
          <div className="stat">
            <span className="stat-n">{queue.length}</span>
            <span className="stat-k">waiting for you</span>
          </div>
          <div className={`stat ${urgentCount ? "stat-red" : ""}`}>
            <span className="stat-n">{urgentCount}</span>
            <span className="stat-k">urgent or neuro</span>
          </div>
          <div className={`stat ${followUps.length ? "stat-blue" : ""}`}>
            <span className="stat-n">{followUps.length}</span>
            <span className="stat-k">follow-up questions</span>
          </div>
          <div className="stat">
            <span className="stat-n">
              {todayCount}
              <small> / {DAILY_CASE_LIMIT}</small>
            </span>
            <span className="stat-k">visits today</span>
          </div>
        </div>
      </div>

      <div className="queue-main">
        <div className="board">
          {LEVELS.map((level) => {
            const rows = queue.filter((c) => c.urgency === level);
            return (
              <Column key={level} kind={level} title={URGENCY[level].label} hint={URGENCY[level].hint} count={rows.length}>
                {rows.length === 0 && <div className="empty">Nobody here.</div>}
                {rows.map((c) => {
                  const p = patients.get(c.patientId)!;
                  const abnormalLabs = c.labs?.some((l) => l.results?.some((r) => r.flag !== "normal"));
                  const labsBack = c.returnedToTopAt && c.labs?.some((l) => l.resultedAt === c.returnedToTopAt);
                  const hasTags = c.escalation || c.priorityChange || c.returnedToTopAt || abnormalLabs || c.status !== "submitted";
                  return (
                    <Link key={c.id} href={`/cases/${c.id}`} className="bcard">
                      <div className="bcard-top">
                        <span className="qname">{p.name}</span>
                        <span className="qwait">{waitText(c.returnedToTopAt ?? c.createdAt)}</span>
                      </div>
                      <div className="qsub">
                        {ageOf(p)} y{p.sex ? ` · ${p.sex}` : ""} · {SPECIALTY_LABEL[c.specialty]}
                        {c.fee > 0 ? ` · $${c.fee}` : ""}
                      </div>
                      <div className="bcard-text">{c.chiefComplaint}</div>
                      {hasTags && (
                        <div className="qmeta">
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
                          {(c.attachments?.length ?? 0) > 0 && (
                            <span className="badge">
                              {c.attachments!.length} {c.attachments!.length === 1 ? "photo/video" : "photos/videos"}
                            </span>
                          )}
                          {c.status !== "submitted" && <StatusBadge c={c} />}
                        </div>
                      )}
                    </Link>
                  );
                })}
              </Column>
            );
          })}
        </div>

        <aside className="rail">
          <Column kind="followup" title="Follow-ups" hint="Patients asked you something" count={followUps.length}>
            {followUps.length === 0 && <div className="empty">No questions waiting.</div>}
            {followUps.map((c) => {
              const p = patients.get(c.patientId)!;
              const last = c.followUps!.at(-1)!;
              return (
                <Link key={c.id} href={`/cases/${c.id}`} className="bcard">
                  <div className="bcard-top">
                    <span className="qname">{p.name}</span>
                    <span className="qwait">{waitText(last.at)}</span>
                  </div>
                  {pendingUrgent(c) && (
                    <div className="qmeta">
                      <span className="badge red">Urgent</span>
                    </div>
                  )}
                  <div className="bcard-text">&ldquo;{last.text}&rdquo;</div>
                </Link>
              );
            })}
          </Column>

          <Column kind="waiting" title="Waiting" hint="On the patient or on labs" count={waiting.length}>
            {waiting.length === 0 && <div className="empty">No open questions to patients.</div>}
            {waiting.map((c) => (
              <Link key={c.id} href={`/cases/${c.id}`} className="bcard">
                <div className="bcard-top">
                  <span className="qname">{patients.get(c.patientId)!.name}</span>
                </div>
                <div className="qmeta">
                  <StatusBadge c={c} />
                </div>
                <div className="bcard-text">
                  {c.status === "awaiting_labs"
                    ? `Labs: ${(c.labs ?? [])
                        .filter((l) => l.status === "ordered")
                        .flatMap((l) => l.tests)
                        .join(", ")}`
                    : `You asked: ${c.pendingQuestion}`}
                </div>
              </Link>
            ))}
          </Column>

          <Column kind="sent" title="Recently sent" hint="Last 8 finished" count={closed.length}>
            {closed.length === 0 && <div className="empty">None yet.</div>}
            {closed.map((c) => (
              <Link key={c.id} href={`/cases/${c.id}`} className="bcard">
                <div className="bcard-top">
                  <span className="qname">{patients.get(c.patientId)!.name}</span>
                </div>
                <div className="qmeta">
                  <StatusBadge c={c} />
                </div>
                <div className="bcard-text">{c.chiefComplaint}</div>
                <div className="qsub">
                  {c.result?.doctorName ?? "Automatic rule"} · {followUpOpen(c) ? "Open for follow-up" : "Closed by patient"}
                </div>
              </Link>
            ))}
          </Column>
        </aside>
      </div>

      <div className="queue-foot">
        <span className="muted">Inside each column: patients who just answered you first, then longest wait.</span>
        <ResetButton />
      </div>
    </>
  );
}

function Column(props: { kind: string; title: string; hint: string; count: number; children: ReactNode }) {
  return (
    <section className={`bcol bcol-${props.kind}`}>
      <header className="bcol-head">
        <div className="bcol-title">
          <span>{props.title}</span>
          <span className="count">{props.count}</span>
        </div>
        <div className="bcol-hint">{props.hint}</div>
      </header>
      <div className="bcol-list">{props.children}</div>
    </section>
  );
}

export default function QueuePage() {
  return (
    <Suspense fallback={<p className="muted">Loading…</p>}>
      <Queue />
    </Suspense>
  );
}
