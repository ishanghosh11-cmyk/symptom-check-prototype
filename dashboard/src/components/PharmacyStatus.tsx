import type { PharmacyChoice } from "@/lib/types";

const when = (iso: string) => new Date(iso).toLocaleString([], { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });

/** Where the patient asked for a prescription to go, as chosen in their app. */
export function PharmacyStatus({ pharmacy }: { pharmacy?: PharmacyChoice }) {
  if (!pharmacy) {
    return <span className="badge warn">Waiting for the patient to choose a pharmacy in the app</span>;
  }
  return (
    <span>
      <strong>{pharmacy.name}</strong>
      {pharmacy.kind === "mail" ? " (mail order)" : ""} · {pharmacy.address} · {pharmacy.phone}
      <br />
      <span className="muted">
        {pharmacy.how === "usual_pharmacy" ? "Sent to the patient's usual pharmacy" : "Chosen by the patient"} on {when(pharmacy.chosenAt)}
        {pharmacy.previous ? ` (moved from ${pharmacy.previous})` : ""}. Prototype: not sent to a real pharmacy.
      </span>
    </span>
  );
}
