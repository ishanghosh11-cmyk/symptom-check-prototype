import Link from "next/link";
import { StatusBadge } from "@/components/badges";
import type { Case } from "@/lib/types";

function fmt(iso: string) {
  return new Date(iso).toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short" });
}

/**
 * A repeat patient's earlier visits, right in the new case: what they had, what was prescribed, and the
 * back-and-forth with the doctor. The most recent one starts open.
 */
export function PreviousVisits({ visits }: { visits: Case[] }) {
  return (
    <div className="prev-visits">
      {visits.map((c, i) => {
        const talk = [
          ...c.answers.filter((a) => a.askedBy === "doctor").map((a) => [
            { who: "Doctor", text: a.question, at: a.at },
            { who: "Patient", text: a.answer, at: a.at },
          ]).flat(),
          ...(c.followUps ?? []).map((f) => ({ who: f.from === "doctor" ? f.doctorName ?? "Doctor" : "Patient", text: f.text, at: f.at })),
        ];
        return (
          <details key={c.id} className="prev-visit" open={i === 0}>
            <summary>
              <span className="when">{fmt(c.createdAt)}</span>
              <span className="what">{c.chiefComplaint}</span>
              {c.result?.prescription && <span className="badge ok">Prescription</span>}
              <StatusBadge c={c} />
            </summary>
            <dl className="qa">
              {c.result ? (
                <>
                  <dt>Assessment</dt>
                  <dd>{c.result.assessment}</dd>
                  <dt>Plan</dt>
                  <dd>{c.result.plan}</dd>
                  <dt>Prescribed</dt>
                  <dd>{c.result.prescription || <span className="muted">Nothing prescribed</span>}</dd>
                  <dt>Signed</dt>
                  <dd>
                    {c.result.doctorName}, {fmt(c.result.signedAt)}
                  </dd>
                </>
              ) : c.referralReason ? (
                <>
                  <dt>Referred</dt>
                  <dd>{c.referralReason}</dd>
                </>
              ) : (
                <>
                  <dt>Result</dt>
                  <dd className="muted">No result yet</dd>
                </>
              )}
              {(c.labs ?? []).map((l) => (
                <div key={l.id} style={{ display: "contents" }}>
                  <dt>Labs ({l.lab})</dt>
                  <dd>
                    {l.results
                      ? l.results.map((x) => `${x.test} ${x.value}${x.unit ? ` ${x.unit}` : ""}${x.flag !== "normal" ? ` (${x.flag})` : ""}`).join("; ")
                      : `${l.tests.join(", ")}: waiting on results`}
                  </dd>
                </div>
              ))}
              {(c.attachments?.length ?? 0) > 0 && (
                <>
                  <dt>Photos and videos</dt>
                  <dd>{c.attachments!.length} (open the visit to see them)</dd>
                </>
              )}
            </dl>
            {talk.length > 0 && (
              <div className="prev-talk">
                <div className="muted" style={{ fontSize: 12, fontWeight: 600, margin: "10px 0 6px" }}>
                  Conversation
                </div>
                {talk.map((m, j) => (
                  <div key={j} className={`msg ${m.who === "Patient" ? "patient" : "doctor"}`}>
                    <span className="who">{m.who}:</span> {m.text}
                  </div>
                ))}
              </div>
            )}
            <Link href={`/cases/${c.id}`}>Open this visit</Link>
          </details>
        );
      })}
    </div>
  );
}
