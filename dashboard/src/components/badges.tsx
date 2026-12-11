import type { Case } from "@/lib/types";

export function UrgencyBadge({ c }: { c: Case }) {
  if (c.urgency === "neuro") return <span className="badge neuro">Neurological: video or refer</span>;
  if (c.urgency === "red_flag") return <span className="badge red">Red flag</span>;
  return <span className="badge">Routine</span>;
}

const STATUS_LABEL: Record<Case["status"], string> = {
  submitted: "Waiting",
  in_review: "In review",
  needs_info: "Waiting on patient",
  video_requested: "Video visit requested",
  approved: "Sent to patient",
  referred: "Referred out",
};

export function StatusBadge({ c }: { c: Case }) {
  const cls = c.status === "approved" ? "ok" : c.status === "referred" ? "warn" : "";
  return <span className={`badge ${cls}`}>{STATUS_LABEL[c.status]}</span>;
}

export const SPECIALTY_LABEL: Record<Case["specialty"], string> = {
  general: "General",
  allergy_immunology: "Allergy / immunology",
  pediatrics: "Pediatrics",
  cardiology: "Cardiology",
};

export function waitText(iso: string): string {
  const mins = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  if (mins < 60) return `${mins} min`;
  const h = Math.floor(mins / 60);
  return h < 24 ? `${h} h ${mins % 60} min` : `${Math.floor(h / 24)} d`;
}
