import { connection } from "next/server";
import { Suspense } from "react";
import Link from "next/link";
import { LAB_RESULT_DAYS, REVIEW_HOURS, timeLeft, trackLab, type LabTracking } from "@/lib/labs";
import { readDb } from "@/lib/store";
import type { Case, LabOrder } from "@/lib/types";

const RANK: Record<LabTracking["state"], number> = { overdue: 0, critical: 1, abnormal: 2, pending: 3, normal: 4 };
const LABEL: Record<LabTracking["state"], string> = { overdue: "Overdue", critical: "Critical", abnormal: "Abnormal", normal: "Normal", pending: "Waiting on results" };
const TONE: Record<LabTracking["state"], string> = { overdue: "red", critical: "red", abnormal: "warn", normal: "ok", pending: "info" };

// Every lab order across all visits, so nothing gets lost: results that never came back, and results nobody
// has read yet. Each one has a deadline, and anything past it is overdue at the top.
async function Tracker() {
  await connection();
  const db = await readDb();
  const patients = new Map(db.patients.map((p) => [p.id, p]));
  const now = Date.now();
  const rows: { c: Case; l: LabOrder; t: LabTracking }[] = [];
  const reviewed: { c: Case; l: LabOrder; t: LabTracking }[] = [];
  for (const c of db.cases) {
    for (const l of c.labs ?? []) {
      const t = trackLab(l, now);
      (t.stage === "reviewed" ? reviewed : rows).push({ c, l, t });
    }
  }
  rows.sort((a, b) => RANK[a.t.state] - RANK[b.t.state] || (a.t.deadline ?? "").localeCompare(b.t.deadline ?? ""));
  reviewed.sort((a, b) => (b.l.reviewedAt ?? "").localeCompare(a.l.reviewedAt ?? ""));
  const count = (s: LabTracking["state"]) => rows.filter((r) => r.t.state === s).length;

  const table = (list: typeof rows, done: boolean) => (
    <table>
      <thead>
        <tr>
          <th>State</th>
          <th>Patient</th>
          <th>Tests</th>
          <th>{done ? "Reviewed" : "Deadline"}</th>
          <th />
        </tr>
      </thead>
      <tbody>
        {list.map(({ c, l, t }) => (
          <tr key={l.id}>
            <td>
              <span className={`badge ${TONE[t.state]}`}>{LABEL[t.state]}</span>
              {t.state === "overdue" && <div className="muted" style={{ fontSize: 12 }}>{t.stage === "waiting_results" ? "No results yet" : `${t.severity} results not reviewed`}</div>}
            </td>
            <td>{patients.get(c.patientId)?.name ?? c.patientId}</td>
            <td>{l.tests.join(", ")}</td>
            <td>
              {done ? (
                `${new Date(l.reviewedAt!).toLocaleString()}${l.reviewedBy ? ` · ${l.reviewedBy}` : ""}`
              ) : (
                <>
                  {t.stage === "waiting_results" ? "Results due " : "Review due "}
                  {new Date(t.deadline!).toLocaleString()} <span className="muted">({timeLeft(t.deadline!, now)})</span>
                </>
              )}
            </td>
            <td>
              <Link href={`/cases/${c.id}`}>Open visit →</Link>
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );

  return (
    <>
      <p style={{ margin: "0 0 14px" }}>
        <Link href="/">← Back to queue</Link>
      </p>
      <h1>Lab tracker</h1>
      <p className="muted">
        Results are due within {LAB_RESULT_DAYS} days of the order. Once they&apos;re in, review critical results within{" "}
        {REVIEW_HOURS.critical} hour, abnormal within {REVIEW_HOURS.abnormal} hours and normal within {REVIEW_HOURS.normal} hours.
        Anything past its deadline is overdue and sits at the top.
      </p>
      <div className="stats" style={{ margin: "12px 0" }}>
        {(["overdue", "critical", "abnormal", "normal", "pending"] as const).map((s) => (
          <div key={s} className={`stat ${count(s) && (s === "overdue" || s === "critical") ? "stat-red" : ""}`}>
            <span className="stat-n">{count(s)}</span>
            <span className="stat-k">{LABEL[s].toLowerCase()}</span>
          </div>
        ))}
      </div>
      <section className="card">
        <h3>Needs action ({rows.length})</h3>
        {rows.length === 0 ? <p className="muted">Nothing waiting. Every result is in and reviewed.</p> : table(rows, false)}
      </section>
      {reviewed.length > 0 && (
        <section className="card">
          <h3>Reviewed</h3>
          {table(reviewed.slice(0, 30), true)}
        </section>
      )}
    </>
  );
}

export default function Page() {
  return (
    <Suspense fallback={<p className="muted">Loading…</p>}>
      <Tracker />
    </Suspense>
  );
}
