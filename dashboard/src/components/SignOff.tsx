"use client";
import { useRouter } from "next/navigation";
import { createContext, useContext, useState, type ReactNode } from "react";
import { RX_ATTESTATION } from "@/lib/rules";

// The prescription statement, ticked once per visit to this page. Every "Approve" button waits for it.
const Attested = createContext<boolean>(false);

export function RxAttestation({ children }: { children: ReactNode }) {
  const [ok, setOk] = useState(false);
  return (
    <Attested.Provider value={ok}>
      <label className="attest" style={{ display: "flex", gap: 8, alignItems: "flex-start", margin: "12px 0" }}>
        <input type="checkbox" checked={ok} onChange={(e) => setOk(e.target.checked)} />
        <span>
          <strong>Before approving:</strong> {RX_ATTESTATION}
        </span>
      </label>
      {children}
    </Attested.Provider>
  );
}

/** Approve one prescription, or every one waiting, in a single click. The signed-in doctor approves. */
export function SignOffButton({ caseIds, label, primary }: { caseIds: string[]; label: string; primary?: boolean }) {
  const router = useRouter();
  const attested = useContext(Attested);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <span style={{ display: "inline-flex", gap: 8, alignItems: "center" }}>
      <button
        className={primary ? "primary" : undefined}
        disabled={busy || caseIds.length === 0 || !attested}
        title={attested ? undefined : "Tick the prescription statement first"}
        onClick={async () => {
          setBusy(true);
          setError(null);
          const res = await fetch("/api/doctor/prescriptions", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ caseIds, attested }),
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
