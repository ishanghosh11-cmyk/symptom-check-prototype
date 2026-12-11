import type { PatientCase } from "./api";

export function statusLabel(c: PatientCase): string {
  switch (c.status) {
    case "submitted":
    case "in_review":
      return c.urgency === "neuro" ? "A doctor will start a video visit soon" : "Waiting for a doctor";
    case "needs_info":
      return "The doctor has a question for you";
    case "awaiting_labs":
      return "Your doctor ordered lab work";
    case "video_requested":
      return "The doctor wants a video visit now";
    case "approved":
      return c.patientClosedAt ? "Visit closed" : "Your doctor's answer is ready";
    case "referred":
      return "Please get seen in person";
  }
}

/** Color for a visit's status pill. */
export function statusTone(c: PatientCase): "info" | "danger" | "neuro" | "ok" | "warn" | "neutral" {
  switch (c.status) {
    case "needs_info":
    case "video_requested":
      return "danger";
    case "approved":
      return c.patientClosedAt ? "neutral" : "ok";
    case "referred":
      return "warn";
    case "awaiting_labs":
      return "neuro";
    default:
      return c.urgency === "neuro" ? "neuro" : "info";
  }
}

/** Short label for the pill on a visit card. */
export function statusShort(c: PatientCase): string {
  switch (c.status) {
    case "submitted":
    case "in_review":
      return c.urgency === "neuro" ? "Video visit soon" : "With your doctor";
    case "needs_info":
      return "Question for you";
    case "awaiting_labs":
      return "Lab work ordered";
    case "video_requested":
      return "Join video now";
    case "approved":
      return c.patientClosedAt ? "Closed" : "Answer ready";
    case "referred":
      return "See someone in person";
  }
}
