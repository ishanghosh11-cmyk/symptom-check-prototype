"use client";
import { useSearchParams } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";

type Step =
  | { next: "loading" }
  | { next: "setup"; needsKey: boolean }
  | { next: "password" }
  | { next: "change_password"; ticket: string; name: string }
  | { next: "enroll"; ticket: string; name: string; secret: string; uri: string; qr: string }
  | { next: "mfa"; ticket: string; name: string };

async function post<T>(url: string, body: object): Promise<T> {
  const res = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  const out = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) throw new Error(out.error ?? "Something went wrong. Try again.");
  return out;
}

// Doctor and staff sign-in: password, then a 6-digit code from an authenticator app. The first time, the person
// scans a QR code to add the dashboard to their authenticator app.
export function LoginFlow() {
  const params = useSearchParams();
  const [step, setStep] = useState<Step>({ next: "loading" });
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [f, setF] = useState({ name: "", username: "", password: "", password2: "", code: "", setupKey: "", role: "doctor", credentials: "" });
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });

  useEffect(() => {
    void fetch("/api/staff/setup")
      .then((r) => r.json())
      .then((x: { needsSetup: boolean; needsKey: boolean }) => setStep(x.needsSetup ? { next: "setup", needsKey: x.needsKey } : { next: "password" }))
      .catch(() => setStep({ next: "password" }));
  }, []);

  const go = (fn: () => Promise<Step | { next: "done"; role: string }>) => async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const out = await fn();
      if (out.next === "done") {
        const next = params.get("next");
        window.location.href = next && next.startsWith("/") && !next.startsWith("//") ? next : out.role === "doctor" ? "/" : "/codes";
        return;
      }
      setF((x) => ({ ...x, code: "", password: "", password2: "" }));
      setStep(out);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setBusy(false);
    }
  };

  const samePasswords = f.password.length >= 12 && f.password === f.password2;

  return (
    <div className="login card">
      <h1>{step.next === "setup" ? "Set up the dashboard" : "Doctor and staff sign-in"}</h1>
      {error && <div className="alert error">{error}</div>}

      {step.next === "loading" && <p className="muted">Loading…</p>}

      {step.next === "setup" && (
        <form onSubmit={go(() => post("/api/staff/setup", { ...f }))}>
          <p className="muted">
            Nobody has an account yet. Make the first one: it becomes the admin, who adds everyone else on the Team page. Every
            person gets their own sign-in, so the records show who did what.
          </p>
          {step.needsKey && (
            <>
              <label>Setup key</label>
              <input type="password" value={f.setupKey} onChange={set("setupKey")} autoComplete="off" />
              <span className="muted" style={{ fontSize: 13 }}>The old shared dashboard password (DASHBOARD_PASSWORD on Railway).</span>
            </>
          )}
          <label>Your name</label>
          <input value={f.name} onChange={set("name")} placeholder="Dr. Jane Lee" />
          <label>Are you a doctor?</label>
          <select value={f.role} onChange={set("role")}>
            <option value="doctor">Yes: I review visits and sign results</option>
            <option value="staff">No: founder or staff (no access to patient records)</option>
          </select>
          {f.role === "doctor" && (
            <>
              <label>Credentials (shown on signed results)</label>
              <input value={f.credentials} onChange={set("credentials")} placeholder="MD, Emergency Medicine (TX license)" />
            </>
          )}
          <label>Username</label>
          <input value={f.username} onChange={set("username")} autoComplete="username" placeholder="jlee" />
          <label>Password (at least 12 characters)</label>
          <input type="password" value={f.password} onChange={set("password")} autoComplete="new-password" />
          <label>Password again</label>
          <input type="password" value={f.password2} onChange={set("password2")} autoComplete="new-password" />
          <button className="primary" disabled={busy || !f.name || !f.username || !samePasswords}>
            Create account
          </button>
        </form>
      )}

      {step.next === "password" && (
        <form onSubmit={go(() => post("/api/staff/login", { username: f.username, password: f.password }))}>
          <label>Username</label>
          <input value={f.username} onChange={set("username")} autoComplete="username" autoFocus />
          <label>Password</label>
          <input type="password" value={f.password} onChange={set("password")} autoComplete="current-password" />
          <button className="primary" disabled={busy || !f.username || !f.password}>
            Next
          </button>
        </form>
      )}

      {step.next === "change_password" && (
        <form onSubmit={go(() => post("/api/staff/mfa", { ticket: step.ticket, newPassword: f.password }))}>
          <p>Welcome, {step.name}. Choose your own password to replace the temporary one.</p>
          <label>New password (at least 12 characters)</label>
          <input type="password" value={f.password} onChange={set("password")} autoComplete="new-password" autoFocus />
          <label>New password again</label>
          <input type="password" value={f.password2} onChange={set("password2")} autoComplete="new-password" />
          <button className="primary" disabled={busy || !samePasswords}>
            Save password
          </button>
        </form>
      )}

      {step.next === "enroll" && (
        <form onSubmit={go(() => post("/api/staff/mfa", { ticket: step.ticket, code: f.code }))}>
          <p>
            <strong>Turn on two-step sign-in.</strong> Open an authenticator app on your phone (the iPhone Passwords app, Google
            Authenticator or Microsoft Authenticator all work) and scan this code.
          </p>
          <div className="qr" dangerouslySetInnerHTML={{ __html: step.qr }} />
          <p className="muted" style={{ fontSize: 13 }}>
            Can&apos;t scan? Type this key into the app instead: <code>{step.secret.match(/.{1,4}/g)!.join(" ")}</code>
          </p>
          <label>The 6-digit code the app shows</label>
          <input value={f.code} onChange={set("code")} inputMode="numeric" autoComplete="one-time-code" maxLength={7} autoFocus />
          <button className="primary" disabled={busy || f.code.replace(/\D/g, "").length !== 6}>
            Turn on and sign in
          </button>
        </form>
      )}

      {step.next === "mfa" && (
        <form onSubmit={go(() => post("/api/staff/mfa", { ticket: step.ticket, code: f.code }))}>
          <p>Hi {step.name}. Enter the 6-digit code from your authenticator app.</p>
          <input value={f.code} onChange={set("code")} inputMode="numeric" autoComplete="one-time-code" maxLength={7} autoFocus />
          <button className="primary" disabled={busy || f.code.replace(/\D/g, "").length !== 6}>
            Sign in
          </button>
          <button type="button" onClick={() => setStep({ next: "password" })}>
            Start over
          </button>
        </form>
      )}
    </div>
  );
}
