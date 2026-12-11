import type { Metadata } from "next";
import { PRIVACY_EFFECTIVE, PRIVACY_INTRO, PRIVACY_SECTIONS, PRIVACY_VERSION, type Block } from "@/lib/privacy";

export const metadata: Metadata = {
  title: "Privacy Policy and Notice of Privacy Practices · Symptom Check",
  description: "How Symptom Check collects, uses and protects your health information, and your rights in every state.",
};

function BlockView({ b }: { b: Block }) {
  if (typeof b === "string") return <p>{b}</p>;
  if ("bullets" in b)
    return (
      <ul>
        {b.bullets.map((x) => (
          <li key={x}>{x}</li>
        ))}
      </ul>
    );
  return (
    <p>
      <strong>{b.term}.</strong> {b.text}
    </p>
  );
}

// Public page for the App Store privacy policy link. Same text as the app's Privacy screen.
export default function PrivacyPage() {
  return (
    <article className="privacy">
      <p className="muted">{PRIVACY_VERSION}</p>
      <h1>Privacy Policy and HIPAA Notice of Privacy Practices</h1>
      <p className="alert warn">Draft for the prototype. It must be reviewed by a healthcare privacy lawyer before launch.</p>
      <p>{PRIVACY_INTRO}</p>
      <nav className="card">
        <strong>Contents</strong>
        <ol>
          {PRIVACY_SECTIONS.map((s) => (
            <li key={s.id}>
              <a href={`#${s.id}`}>{s.title}</a>
            </li>
          ))}
        </ol>
      </nav>
      {PRIVACY_SECTIONS.map((s) => (
        <section key={s.id} id={s.id}>
          <h2>{s.title}</h2>
          {s.blocks.map((b, i) => (
            <BlockView key={i} b={b} />
          ))}
        </section>
      ))}
      <p className="muted">{PRIVACY_EFFECTIVE}</p>
    </article>
  );
}
