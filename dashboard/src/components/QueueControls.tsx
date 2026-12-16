"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";

// The doctor's own caseload: pause new visits at any time, and set how many visits they finish in a day.
export function QueueControls({ paused, done, cap, max }: { paused: boolean; done: number; cap: number; max: number }) {
  const router = useRouter();
  const [value, setValue] = useState(String(cap));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const send = async (body: object) => {
    setBusy(true);
    setError(null);
    const res = await fetch("/api/staff/me", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
    setBusy(false);
    if (!res.ok) return setError(((await res.json().catch(() => ({}))) as { error?: string }).error ?? "Something went wrong");
    router.refresh();
  };
  return (
    <div className={`alert ${paused || done >= cap ? "warn" : "info"} queue-controls`}>
      <strong>
        {paused ? "Your queue is paused: you aren't taking new visits." : done >= cap ? `Daily cap reached: ${done} of ${cap} visits done today.` : `${done} of ${cap} visits done today.`}
      </strong>
      <button className={paused ? "primary" : undefined} disabled={busy} onClick={() => send({ action: paused ? "resume" : "pause" })}>
        {paused ? "Resume my queue" : "Pause my queue"}
      </button>
      <span>
        Daily cap{" "}
        <input type="number" min={1} max={max} value={value} onChange={(e) => setValue(e.target.value)} />{" "}
        <button disabled={busy || value === String(cap)} onClick={() => send({ action: "set_cap", cap: Number(value) })}>
          Save
        </button>
      </span>
      <span className="muted" style={{ fontSize: 13 }}>
        Visits you already started stay with you. When no doctor is taking new visits, patients are told before they start one.
      </span>
      {error && <span className="badge red">{error}</span>}
    </div>
  );
}
