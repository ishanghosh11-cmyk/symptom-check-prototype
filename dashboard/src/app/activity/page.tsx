import { connection } from "next/server";
import { Suspense } from "react";
import { readAudit } from "@/lib/audit";

const fmt = (iso: string) => new Date(iso).toLocaleString("en-US", { dateStyle: "medium", timeStyle: "medium" });

// Who did what, and when: doctor actions, data resets, code changes and patient sign-ins.
async function Activity() {
  await connection();
  const rows = await readAudit(300);
  return (
    <>
      <h1>Activity log</h1>
      <p className="muted">
        The newest 300 entries. Every doctor action, data reset, new patient code and patient sign-in is recorded here.
        A failed sign-in shows someone typed a wrong patient code.
      </p>
      <section className="card">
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
              {rows.map((r, i) => {
                const { at, who, what, ...rest } = r;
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
