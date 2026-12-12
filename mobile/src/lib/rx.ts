import type { Prescription } from "./api";
import type { Tone } from "./ui";

/** Short label and color for where a prescription is. */
export function rxStatus(rx: Pick<Prescription, "status" | "pharmacy">): { label: string; tone: Tone; detail: string } {
  if (rx.status === "needs_pharmacy")
    return { label: "Choose a pharmacy", tone: "warn", detail: "Pick where you want to get this medicine." };
  if (rx.status === "awaiting_signoff")
    return {
      label: "Being approved",
      tone: "info",
      detail: `Your doctor gives prescriptions a final approval at the end of the day. Then it goes to ${rx.pharmacy?.name ?? "your pharmacy"}.`,
    };
  return {
    label: "Sent to pharmacy",
    tone: "ok",
    detail: rx.pharmacy?.kind === "mail" ? `Sent to ${rx.pharmacy.name}. It will be mailed to you.` : `Sent to ${rx.pharmacy?.name}. Call ahead to check it's ready.`,
  };
}
