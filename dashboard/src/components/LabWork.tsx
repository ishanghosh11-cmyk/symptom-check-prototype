"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { blankResults, LAB_CATALOG, LAB_LOCATOR_URL, LAB_NAME, REVIEW_HOURS, sampleResults, timeLeft, trackLab } from "@/lib/labs";
import { LAB_ATTESTATION } from "@/lib/rules";
import type { Case, LabOrder, LabResult } from "@/lib/types";


async function post(caseId: string, action: object): Promise<string | null> {
  const res = await fetch(`/api/doctor/cases/${caseId}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ action }),
  });
  return res.ok ? null : ((await res.json()) as { error: string }).error;
}

function ResultsTable({ results }: { results: LabResult[] }) {
  return (
    <table className="labs">
      <thead>
        <tr>
          <th>Test</th>
          <th>Result</th>
          <th>Reference</th>
        </tr>
      </thead>
      <tbody>
        {results.map((x, i) => (
          <tr key={i} className={x.flag !== "normal" ? "abn" : undefined} style={x.flag === "critical" ? { background: "#fde2e2" } : undefined}>
            <td>{x.test}</td>
            <td>
              <strong>{x.value}</strong> {x.unit} {x.flag !== "normal" && <span className="badge red">{x.flag.toUpperCase()}</span>}
            </td>
            <td className="muted">{x.range}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function ResultsEditor({
  initial,
  onSave,
  onCancel,
  busy,
}: {
  initial: LabResult[];
  onSave: (r: LabResult[]) => void;
  onCancel: () => void;
  busy: boolean;
}) {
  const [rows, setRows] = useState<LabResult[]>(initial);
  const set = (i: number, patch: Partial<LabResult>) => setRows(rows.map((r, j) => (i === j ? { ...r, ...patch } : r)));
  return (
    <div className="lab-editor">
      {rows.map((r, i) => (
        <div key={i} className="lab-row">
          <input type="text" value={r.test} placeholder="Test" onChange={(e) => set(i, { test: e.target.value })} />
          <input type="text" value={r.value} placeholder="Value" onChange={(e) => set(i, { value: e.target.value })} />
          <input type="text" value={r.unit} placeholder="Unit" onChange={(e) => set(i, { unit: e.target.value })} />
          <input type="text" value={r.range} placeholder="Reference range" onChange={(e) => set(i, { range: e.target.value })} />
          <select value={r.flag} onChange={(e) => set(i, { flag: e.target.value as LabResult["flag"] })}>
            <option value="normal">Normal</option>
            <option value="high">High</option>
            <option value="low">Low</option>
            <option value="abnormal">Abnormal</option>
            <option value="critical">Critical (panic value)</option>
          </select>
        </div>
      ))}
      <div className="actions">
        <button className="primary" disabled={busy} onClick={() => onSave(rows)}>
          Save results
        </button>
        <button onClick={() => setRows([...rows, { test: "", value: "", unit: "", range: "", flag: "normal" }])}>Add a row</button>
        <button onClick={onCancel}>Cancel</button>
      </div>
    </div>
  );
}

/** Where this order stands, with its deadline: waiting on results, or results the doctor still has to review. */
function LabStateBadge({ l }: { l: LabOrder }) {
  const t = trackLab(l);
  if (t.stage === "reviewed") {
    return (
      <span className={`badge ${t.severity === "normal" ? "ok" : "warn"}`}>
        {t.severity === "normal" ? "Normal" : t.severity === "critical" ? "Critical" : "Abnormal"} · reviewed{l.reviewedBy ? ` by ${l.reviewedBy}` : ""}
      </span>
    );
  }
  if (t.stage === "waiting_results") {
    return <span className={`badge ${t.overdue ? "red" : "warn"}`}>{t.overdue ? "Overdue: no results" : "Waiting on results"} · {timeLeft(t.deadline!)}</span>;
  }
  const label = t.severity === "critical" ? "Critical" : t.severity === "abnormal" ? "Abnormal" : "Normal";
  return (
    <span className={`badge ${t.overdue || t.severity === "critical" ? "red" : t.severity === "abnormal" ? "warn" : "ok"}`}>
      {t.overdue ? `Overdue review · ${label}` : `${label} · review within ${REVIEW_HOURS[t.severity!]} h`} · {timeLeft(t.deadline!)}
    </span>
  );
}

export function LabWork({ caseId, status, labs }: { caseId: string; status: Case["status"]; labs: LabOrder[] }) {
  const router = useRouter();
  const [picked, setPicked] = useState<string[]>([]);
  const [instructions, setInstructions] = useState("");
  const [editing, setEditing] = useState<{ labId?: string; rows: LabResult[]; tests?: string[] } | null>(null);
  const [outside, setOutside] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [attested, setAttested] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const run = async (action: object) => {
    setBusy(true);
    setError(null);
    const err = await post(caseId, action);
    setBusy(false);
    if (err) return setError(err);
    setEditing(null);
    setPicked([]);
    setOutside([]);
    setInstructions("");
    setAttested(false);
    router.refresh();
  };
  const toggle = (list: string[], set: (v: string[]) => void, name: string) =>
    set(list.includes(name) ? list.filter((x) => x !== name) : [...list, name]);
  const canOrder = status !== "approved" && status !== "referred";

  return (
    <div>
      {error && <div className="alert error">{error}</div>}

      {labs.length === 0 && <p className="muted">No lab work on this visit.</p>}
      {labs.map((l) => (
        <div key={l.id} className="lab-order">
          <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
            <strong>{l.source === "outside" ? "Outside results" : "Ordered"}</strong>
            <span className="muted">
              {l.lab} · {new Date(l.orderedAt).toLocaleString()}
              {l.orderedBy ? ` · ${l.orderedBy}` : ""}
            </span>
            <LabStateBadge l={l} />
          </div>
          <div>{l.tests.join(", ")}</div>
          {l.instructions && <div className="muted">Instructions: {l.instructions}</div>}
          {l.results && <ResultsTable results={l.results} />}
          {l.status === "resulted" && !l.reviewedAt && (
            <div className="actions">
              <button className="primary" disabled={busy} onClick={() => run({ kind: "lab_reviewed", labId: l.id })}>
                Mark results reviewed
              </button>
            </div>
          )}
          {l.attestation && (
            <div className="muted" style={{ fontSize: 12 }}>
              Ordered with the lab order statement by {l.attestation.by}, {new Date(l.attestation.at).toLocaleString()}.
            </div>
          )}
          {l.status === "ordered" && editing?.labId !== l.id && (
            <div className="actions">
              <button onClick={() => setEditing({ labId: l.id, rows: blankResults(l.tests) })}>Enter results</button>
              <button onClick={() => setEditing({ labId: l.id, rows: sampleResults(l.tests) })}>Fill sample results (prototype)</button>
              <button
                disabled={busy}
                onClick={async () => {
                  setBusy(true);
                  const res = await fetch("/api/labs/feed", {
                    method: "POST",
                    headers: { "content-type": "application/json" },
                    body: JSON.stringify({ caseId, labId: l.id }),
                  });
                  setBusy(false);
                  if (!res.ok) return setError(((await res.json()) as { error: string }).error);
                  router.refresh();
                }}
              >
                Simulate Quest sending results
              </button>
            </div>
          )}
          {editing && editing.labId === l.id && (
            <ResultsEditor
              initial={editing.rows}
              busy={busy}
              onCancel={() => setEditing(null)}
              onSave={(results) => run({ kind: "lab_results", labId: l.id, results })}
            />
          )}
        </div>
      ))}

      {canOrder && (
        <details className="lab-box">
          <summary>Order labs at {LAB_NAME}</summary>
          <div className="lab-grid">
            {LAB_CATALOG.map((t) => (
              <label key={t.name} className="check">
                <input type="checkbox" checked={picked.includes(t.name)} onChange={() => toggle(picked, setPicked, t.name)} />
                <span>
                  {t.name}
                  <span className="muted"> · {t.why}</span>
                </span>
              </label>
            ))}
          </div>
          <label>Instructions for the patient (optional)</label>
          <input type="text" value={instructions} onChange={(e) => setInstructions(e.target.value)} placeholder="e.g. No food after midnight" />
          <p className="muted" style={{ fontSize: 13 }}>
            The visit moves to &ldquo;Waiting on labs&rdquo; and comes back to the top of your queue when results are in. The
            patient is told which tests to get and how to find a Quest location. Prototype: no order is sent to Quest.
          </p>
          <label className="attest" style={{ display: "flex", gap: 8, alignItems: "flex-start" }}>
            <input type="checkbox" checked={attested} onChange={(e) => setAttested(e.target.checked)} />
            <span>{LAB_ATTESTATION}</span>
          </label>
          <div className="actions">
            <button
              className="primary"
              disabled={busy || picked.length === 0 || !attested}
              onClick={() => run({ kind: "order_labs", tests: picked, instructions, attested })}
            >
              Order {picked.length || ""} test{picked.length === 1 ? "" : "s"}
            </button>
          </div>
        </details>
      )}

      <details className="lab-box">
        <summary>Enter lab results the patient already has</summary>
        {editing && !editing.labId ? (
          <ResultsEditor
            initial={editing.rows}
            busy={busy}
            onCancel={() => setEditing(null)}
            onSave={(results) => run({ kind: "lab_results", tests: editing.tests, results })}
          />
        ) : (
          <>
            <div className="lab-grid">
              {LAB_CATALOG.map((t) => (
                <label key={t.name} className="check">
                  <input type="checkbox" checked={outside.includes(t.name)} onChange={() => toggle(outside, setOutside, t.name)} />
                  <span>{t.name}</span>
                </label>
              ))}
            </div>
            <div className="actions">
              <button disabled={outside.length === 0} onClick={() => setEditing({ rows: blankResults(outside), tests: outside })}>
                Type in results
              </button>
              <button
                disabled={outside.length === 0}
                onClick={() => setEditing({ rows: [{ test: "", value: "", unit: "", range: "", flag: "normal" }], tests: outside }) }
              >
                Blank form
              </button>
            </div>
          </>
        )}
      </details>
      <p className="muted" style={{ fontSize: 12 }}>
        Patients find a location at <a href={LAB_LOCATOR_URL} target="_blank" rel="noreferrer">Quest&apos;s location finder</a>.
      </p>
    </div>
  );
}
