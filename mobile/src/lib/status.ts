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
