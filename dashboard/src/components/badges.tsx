import type { Case } from "@/lib/types";

export const URGENCY: Record<Case["urgency"], { label: string; cls: string; hint: string }> = {
  neuro: { label: "Neuro", cls: "neuro", hint: "Video visit or refer now" },
  red_flag: { label: "Urgent", cls: "red", hint: "Could be dangerous today" },
  watch: { label: "Watch", cls: "warn", hint: "Needs a closer look, not an emergency" },
  routine: { label: "Routine", cls: "", hint: "Standard review" },
};

export function UrgencyBadge({ c }: { c: Case }) {
  return <span className={`badge ${URGENCY[c.urgency].cls}`}>{URGENCY[c.urgency].label}</span>;
}

const STATUS_LABEL: Record<Case["status"], string> = {
  submitted: "Waiting",
  in_review: "In review",
  needs_info: "Waiting on patient",
  video_requested: "Video visit requested",
  awaiting_labs: "Waiting on labs",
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

export const initials = (name: string) =>
  name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join("");
