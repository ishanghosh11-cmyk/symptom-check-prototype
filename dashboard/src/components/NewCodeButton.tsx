"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";

/** Makes a new private code for a patient. Phones signed in with the old code are signed out. */
export function NewCodeButton({ patientId, name }: { patientId: string; name: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [sure, setSure] = useState(false);
  if (!sure) return <button onClick={() => setSure(true)}>New code</button>;
  return (
    <span style={{ display: "inline-flex", gap: 8, alignItems: "center" }}>
      <span className="muted" style={{ fontSize: 13 }}>
        Sign {name.split(" ")[0]}&apos;s phones out?
      </span>
      <button
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          await fetch(`/api/doctor/patients/${patientId}/code`, { method: "POST" });
          setBusy(false);
          setSure(false);
          router.refresh();
        }}
      >
        Yes, new code
      </button>
      <button disabled={busy} onClick={() => setSure(false)}>
        Cancel
      </button>
    </span>
  );
}
