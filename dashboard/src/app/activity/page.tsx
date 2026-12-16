import { connection } from "next/server";
import { Suspense } from "react";
import { readChain, verifyChain, type ChainLine, type LogName } from "@/lib/chainlog";

const fmt = (iso: string) => (iso ? new Date(iso).toLocaleString("en-US", { dateStyle: "medium", timeStyle: "medium" }) : "");

async function LogTable({ name, limit }: { name: LogName; limit: number }) {
  const [rows, check] = await Promise.all([readChain(name, limit), verifyChain(name)]);
  return (
    <>
      {check.ok ? (
        <div className="alert info">
          Intact: all {check.entries} entries check out, so none has been edited, removed or reordered.
          {check.legacy > 0 && ` (${check.legacy} older lines from before Dec 16, 2026 aren't covered.)`}
        </div>
      ) : (
        <div className="alert error">
          <strong>This log has been changed.</strong> The check fails at line {check.brokenAt}: a line was edited, removed or
          inserted. Keep the file as it is and tell your security contact.
        </div>
      )}
      {rows.length === 0 ? (
        <p className="muted">Nothing yet.</p>
      ) : (
        <table>
          <thead>
            <tr>
              <th>When</th>
              <th>Who</th>
              <th>What</th>
              <th>Details</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r: ChainLine, i) => {
              const { at, who, what, seq: _seq, prev: _prev, hash: _hash, ...rest } = r;
              void _seq;
              void _prev;
              void _hash;
              return (
                <tr key={i}>
                  <td style={{ whiteSpace: "nowrap" }}>{fmt(at)}</td>
                  <td>{who}</td>
                  <td>{what}</td>
                  <td className="muted" style={{ fontSize: 13 }}>
                    {Object.entries(rest)
                      .map(([k, v]) => `${k}: ${Array.isArray(v) ? v.join(", ") : String(v)}`)
                      .join(" · ")}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
    </>
  );
}

// Admins only (src/proxy.ts). Two write-once logs: what people did, and what records they looked at.
async function Activity() {
  await connection();
  return (
    <>
      <h1>Logs</h1>
      <p className="muted">
        Both logs are write-once: each line is locked to the one before it, so any change to an old line shows up below as a
        broken check. Resetting test data doesn&apos;t touch them.
      </p>
      <section className="card">
        <h3>Access log: who opened what</h3>
        <p className="muted" style={{ fontSize: 13 }}>
          Every page, patient record and photo a doctor, founder or staff member opened, plus every dashboard sign-in and failed
          sign-in. The newest 300.
        </p>
        <LogTable name="access.log" limit={300} />
      </section>
      <section className="card">
        <h3>Audit log: who did what</h3>
        <p className="muted" style={{ fontSize: 13 }}>
          Every consent, visit, AI draft, doctor action, prescription approval, lab order, data reset, patient code, account change
          and patient sign-in. The newest 300.
        </p>
        <LogTable name="audit.log" limit={300} />
      </section>
    </>
  );
}

export default function Page() {
  return (
    <Suspense fallback={<p className="muted">Loading…</p>}>
      <Activity />
    </Suspense>
  );
}
