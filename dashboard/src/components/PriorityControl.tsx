"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import type { Urgency } from "@/lib/types";

const DOCTOR_ID = "doc-er";
const LEVELS: { id: Urgency; label: string; cls: string }[] = [
  { id: "neuro", label: "Neuro", cls: "neuro" },
  { id: "red_flag", label: "Urgent", cls: "red" },
  { id: "watch", label: "Watch", cls: "warn" },
  { id: "routine", label: "Routine", cls: "" },
];

// Lets the doctor move a case up or down the queue by hand, with a short reason for the record.
export function PriorityControl({ caseId, current }: { caseId: string; current: Urgency }) {
  const router = useRouter();
  const [picked, setPicked] = useState<Urgency | null>(null);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const save = async () => {
    if (!picked) return;
    setBusy(true);
    setError(null);
    const res = await fetch(`/api/doctor/cases/${caseId}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ doctorId: DOCTOR_ID, action: { kind: "set_priority", urgency: picked, reason } }),
    });
    setBusy(false);
    if (!res.ok) return setError(((await res.json()) as { error: string }).error);
    setPicked(null);
    setReason("");
    router.refresh();
  };

  return (
    <div className="priority">
      <span className="muted" style={{ fontSize: 13 }}>Priority:</span>
      {LEVELS.map((l) => (
        <button
          key={l.id}
          className={`pill ${l.cls} ${(picked ?? current) === l.id ? "on" : ""}`}
          onClick={() => setPicked(l.id === current ? null : l.id)}
          aria-pressed={(picked ?? current) === l.id}
        >
          {l.label}
        </button>
      ))}
      {picked && (
        <>
          <input
            type="text"
            value={reason}
            autoFocus
            onChange={(e) => setReason(e.target.value)}
            placeholder={`Why ${LEVELS.findIndex((l) => l.id === picked) < LEVELS.findIndex((l) => l.id === current) ? "more" : "less"} urgent?`}
            style={{ width: 260 }}
          />
          <button className="primary" disabled={busy || !reason.trim()} onClick={save}>
            Move to {LEVELS.find((l) => l.id === picked)!.label}
          </button>
          <button onClick={() => setPicked(null)}>Cancel</button>
        </>
      )}
      {error && <span className="alert error" style={{ margin: 0 }}>{error}</span>}
    </div>
  );
}
