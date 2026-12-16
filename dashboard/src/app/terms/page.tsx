import type { Metadata } from "next";
import { LEGAL_DOCS, LEGAL_VERSION_LABEL, type LegalBlock } from "@/lib/legal";

export const metadata: Metadata = {
  title: "Terms, telehealth consent and AI notice · Symptom Check",
  description: "The agreements every Symptom Check patient accepts before a visit, and how to file a complaint with the Texas Medical Board.",
};

function BlockView({ b }: { b: LegalBlock }) {
  if (typeof b === "string") return <p>{b}</p>;
  return (
    <ul>
      {b.bullets.map((x) => (
        <li key={x}>{x}</li>
      ))}
    </ul>
  );
}

// Public page with the same text the app shows before a patient's first visit.
export default function TermsPage() {
  return (
    <article className="privacy">
      <p className="muted">{LEGAL_VERSION_LABEL}</p>
      <h1>Terms, telehealth consent and AI notice</h1>
      <p className="alert warn">Draft for the prototype. A Texas healthcare attorney must review it before launch.</p>
      <nav className="card">
        <strong>Contents</strong>
        <ol>
          {LEGAL_DOCS.map((d) => (
            <li key={d.id}>
              <a href={`#${d.id}`}>{d.title}</a>
            </li>
          ))}
        </ol>
      </nav>
      {LEGAL_DOCS.map((d) => (
        <section key={d.id} id={d.id}>
          <h2>{d.title}</h2>
          {d.blocks.map((b, i) => (
            <BlockView key={i} b={b} />
          ))}
        </section>
      ))}
    </article>
  );
}
