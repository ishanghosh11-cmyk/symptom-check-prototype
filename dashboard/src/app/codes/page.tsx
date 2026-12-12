import { connection } from "next/server";
import { Suspense } from "react";
import Link from "next/link";
import { NewCodeButton } from "@/components/NewCodeButton";
import { readDb } from "@/lib/store";

// Private sign-in codes for the phone app. Give each tester only the code for the patient they're testing.
async function Codes() {
  await connection();
  const db = await readDb();
  return (
    <>
      <h1>Patient codes</h1>
      <p className="muted">
        Each test patient signs in to the phone app with their own private code, and then sees only their own visits,
        health history and prescriptions. Give a tester only the code for the patient they&apos;re testing. If a code
        gets out, make a new one: every phone using the old code is signed out.
      </p>
      <section className="card">
        <table>
          <thead>
            <tr>
              <th>Patient</th>
              <th>Code</th>
              <th>Phones signed up for alerts</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {db.patients.map((p) => (
              <tr key={p.id}>
                <td>
                  <Link href={`/patients/${p.id}`}>{p.name}</Link>
                  {p.testScenario && (
                    <div className="muted" style={{ fontSize: 13 }}>
                      {p.testScenario}
                    </div>
                  )}
                </td>
                <td>
                  <code style={{ fontSize: 17, fontWeight: 700, letterSpacing: 1 }}>{p.accessCode}</code>
                </td>
                <td>{p.pushTokens?.length ?? 0}</td>
                <td style={{ textAlign: "right" }}>
                  <NewCodeButton patientId={p.id} name={p.name} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </>
  );
}

export default function Page() {
  return (
    <Suspense fallback={<p className="muted">Loading…</p>}>
      <Codes />
    </Suspense>
  );
}
