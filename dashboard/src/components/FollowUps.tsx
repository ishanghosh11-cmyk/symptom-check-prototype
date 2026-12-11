"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import type { FollowUp } from "@/lib/types";

const DOCTOR_ID = "doc-er";

// The conversation after a result. Stays open until the patient closes the visit.
export function FollowUps({
  caseId,
  followUps,
  open,
  closedAt,
}: {
  caseId: string;
  followUps: FollowUp[];
  open: boolean;
  closedAt?: string;
}) {
  const router = useRouter();
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const send = async () => {
    setBusy(true);
    setError(null);
    const res = await fetch(`/api/doctor/cases/${caseId}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ doctorId: DOCTOR_ID, action: { kind: "reply_followup", text } }),
    });
    setBusy(false);
    if (!res.ok) return setError(((await res.json()) as { error: string }).error);
    setText("");
    router.refresh();
  };

  return (
    <div>
      {followUps.length === 0 && (
        <p className="muted">{open ? "No follow-up questions yet. The patient can ask until they close the visit." : "No follow-up questions."}</p>
      )}
      {followUps.map((f, i) => (
        <div key={i} className={`bubble ${f.from}`}>
          <div className="muted" style={{ fontSize: 12 }}>
            {f.from === "patient" ? "Patient" : f.doctorName} · {new Date(f.at).toLocaleString()}
          </div>
          {f.urgent && <span className="badge red" style={{ marginRight: 6 }}>Urgent</span>}
          {f.text}
        </div>
      ))}
      {error && <div className="alert error">{error}</div>}
      {open ? (
        <>
          <label>Reply to the patient</label>
          <textarea value={text} onChange={(e) => setText(e.target.value)} placeholder="Your answer to their follow-up question" />
          <div className="actions">
            <button className="primary" disabled={busy || !text.trim()} onClick={send}>
              Send reply
            </button>
          </div>
        </>
      ) : (
        <p className="muted">The patient closed this visit{closedAt ? ` on ${new Date(closedAt).toLocaleString()}` : ""}.</p>
      )}
    </div>
  );
}
