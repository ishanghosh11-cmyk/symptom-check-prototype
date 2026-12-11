import { connection } from "next/server";
import { Suspense } from "react";
import Link from "next/link";
import { StatusBadge, URGENCY, UrgencyBadge, waitText } from "@/components/badges";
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
            Sorted by priority (neuro, urgent, watch, routine), then patients who just answered you, then longest wait. {todayCount} of {DAILY_CASE_LIMIT} visits used today.
          </p>
        </div>
        <ResetButton />
      </div>

      {followUps.length > 0 && (
        <>
          <h2>Follow-up questions ({followUps.length})</h2>
          <section className="tier tier-followup">
            {followUps.map((c) => {
              const p = patients.get(c.patientId)!;
              const last = c.followUps!.at(-1)!;
              return (
                <Link key={c.id} href={`/cases/${c.id}`} className="qrow">
                  <span className="qname">{p.name}</span>
                  <span className="qcomplaint">&ldquo;{last.text}&rdquo;</span>
                  <span className="qmeta">
                    {pendingUrgent(c) && <span className="badge red">Urgent</span>}
                    <span className="muted">{waitText(last.at)}</span>
                  </span>
                </Link>
              );
            })}
          </section>
        </>
      )}

      <h2>Needs a doctor ({queue.length})</h2>
      {queue.length === 0 ? (
        <p className="muted">Nothing waiting. New cases from the phone app show up here.</p>
      ) : (
        (["neuro", "red_flag", "watch", "routine"] as const).map((level) => {
          const rows = queue.filter((c) => c.urgency === level);
          if (rows.length === 0) return null;
          return (
            <section key={level} className={`tier tier-${level}`}>
              <div className="tier-head">
                <UrgencyBadge c={rows[0]} /> <span className="muted">{URGENCY[level].hint}</span>
                <span className="muted" style={{ marginLeft: "auto" }}>
                  {rows.length}
                </span>
              </div>
              {rows.map((c) => {
                const p = patients.get(c.patientId)!;
                return (
                  <Link key={c.id} href={`/cases/${c.id}`} className="qrow">
                    <span className="qname">
                      {p.name}
                      <span className="muted">
                        {" "}
                        · {ageOf(p)}
                        {p.sex ? p.sex[0].toUpperCase() : ""}
                      </span>
                    </span>
                    <span className="qcomplaint">{c.chiefComplaint}</span>
                    <span className="qmeta">
                      {c.priorityChange && !c.escalation && (
                        <span className="badge top" title={`${c.priorityChange.by}: ${c.priorityChange.reason}`}>
                          Set by doctor
                        </span>
                      )}
                      {c.escalation && (
                        <span className="badge red" title={c.escalation.reason}>
                          Moved up
                        </span>
                      )}
                      {c.returnedToTopAt && c.labs?.some((l) => l.resultedAt === c.returnedToTopAt) ? (
                        <span className="badge top">Labs back</span>
                      ) : (
                        c.returnedToTopAt && <span className="badge top">Answered you</span>
                      )}
                      {c.status !== "submitted" && <StatusBadge c={c} />}
                      <span className="muted">{waitText(c.returnedToTopAt ?? c.createdAt)}</span>
                    </span>
                  </Link>
                );
              })}
            </section>
          );
        })
      )}

      <h2>Waiting on the patient or labs ({waiting.length})</h2>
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
                <td className="muted">
                  {c.status === "awaiting_labs"
                    ? `Labs ordered: ${(c.labs ?? []).filter((l) => l.status === "ordered").flatMap((l) => l.tests).join(", ")}`
                    : `You asked: ${c.pendingQuestion}`}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      <h2>Results sent</h2>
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
                <td>
                  {followUpOpen(c) ? (
                    <span className="badge top">Open for follow-up</span>
                  ) : (
                    <span className="badge">Closed by patient</span>
                  )}
                </td>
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
