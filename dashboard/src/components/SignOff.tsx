"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";

// Prototype: acts as the launch ER doctor. Real app: the signed-in doctor.
const DOCTOR_ID = "doc-er";

/** Approve one prescription, or every one waiting, in a single click. */
export function SignOffButton({ caseIds, label, primary }: { caseIds: string[]; label: string; primary?: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <span style={{ display: "inline-flex", gap: 8, alignItems: "center" }}>
      <button
        className={primary ? "primary" : undefined}
        disabled={busy || caseIds.length === 0}
        onClick={async () => {
          setBusy(true);
          setError(null);
          const res = await fetch("/api/doctor/prescriptions", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ doctorId: DOCTOR_ID, caseIds }),
          });
          setBusy(false);
          if (!res.ok) setError(((await res.json().catch(() => ({}))) as { error?: string }).error ?? "Something went wrong");
          router.refresh();
        }}
      >
        {busy ? "Approving…" : label}
      </button>
      {error && <span className="badge red">{error}</span>}
    </span>
  );
}
