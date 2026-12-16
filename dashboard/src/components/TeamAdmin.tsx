"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";

async function post(url: string, body: object): Promise<{ error?: string; temporaryPassword?: string; username?: string }> {
  const res = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  const out = await res.json().catch(() => ({}));
  return res.ok ? out : { error: out.error ?? "Something went wrong" };
}

export function AddAccount() {
  const router = useRouter();
  const [f, setF] = useState({ name: "", username: "", role: "doctor", admin: false, credentials: "" });
  const [made, setMade] = useState<{ username: string; temporaryPassword: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  return (
    <div style={{ display: "grid", gap: 8, maxWidth: 480 }}>
      {made && (
        <div className="alert info">
          Account made. Give <strong>{made.username}</strong> this temporary password in person or by phone (not by email):{" "}
          <code>{made.temporaryPassword}</code>. They choose their own password and set up their authenticator app the first time
          they sign in. You won&apos;t see this password again.
        </div>
      )}
      {error && <div className="alert error">{error}</div>}
      <label>Name</label>
      <input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} placeholder="Dr. Sam Ortiz" />
      <label>Username</label>
      <input value={f.username} onChange={(e) => setF({ ...f, username: e.target.value })} placeholder="sortiz" />
      <label>Role</label>
      <select value={f.role} onChange={(e) => setF({ ...f, role: e.target.value })}>
        <option value="doctor">Doctor: reviews visits and signs results</option>
        <option value="staff">Staff: patient codes only, no patient records</option>
      </select>
      {f.role === "doctor" && (
        <>
          <label>Credentials (shown on signed results)</label>
          <input value={f.credentials} onChange={(e) => setF({ ...f, credentials: e.target.value })} placeholder="MD, Family Medicine (TX license)" />
        </>
      )}
      <label className="check">
        <input type="checkbox" checked={f.admin} onChange={(e) => setF({ ...f, admin: e.target.checked })} />
        <span>Admin: can add people and read the logs</span>
      </label>
      <div className="actions">
        <button
          className="primary"
          disabled={busy || !f.name || !f.username}
          onClick={async () => {
            setBusy(true);
            setError(null);
            const out = await post("/api/staff/accounts", f);
            setBusy(false);
            if (out.error) return setError(out.error);
            setMade({ username: out.username!, temporaryPassword: out.temporaryPassword! });
            setF({ name: "", username: "", role: "doctor", admin: false, credentials: "" });
            router.refresh();
          }}
        >
          Add account
        </button>
      </div>
    </div>
  );
}

export function AccountActions({ id, disabled }: { id: string; disabled: boolean }) {
  const router = useRouter();
  const [note, setNote] = useState<string | null>(null);
  const act = async (action: string) => {
    const out = await post(`/api/staff/accounts/${id}`, { action });
    setNote(out.error ?? (out.temporaryPassword ? `New temporary password: ${out.temporaryPassword}` : "Done"));
    router.refresh();
  };
  return (
    <span style={{ display: "inline-flex", gap: 6, flexWrap: "wrap", alignItems: "center" }}>
      <button onClick={() => act(disabled ? "enable" : "disable")}>{disabled ? "Turn on" : "Turn off"}</button>
      {!disabled && <button onClick={() => act("reset_password")}>New password</button>}
      {!disabled && <button onClick={() => act("reset_mfa")}>Reset authenticator</button>}
      {note && <span className="muted" style={{ fontSize: 13 }}>{note}</span>}
    </span>
  );
}
