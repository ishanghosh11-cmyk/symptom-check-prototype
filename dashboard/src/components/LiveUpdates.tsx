"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";

const POLL_MS = 4000;

type Changes = {
  signature: string;
  lastReply: { caseId: string; patientName: string; at: string; kind: "answer" | "followup" | "labs" | "media"; movedTo?: string; abnormal?: number } | null;
};

/**
 * Pop-up on the doctor's computer. It shows in the computer's notification list, where others may see it, so it
 * carries no name and no health details: only that a photo arrived.
 */
function alertDoctor(caseId: string, open: (href: string) => void) {
  if (typeof Notification === "undefined" || Notification.permission !== "granted") return;
  const n = new Notification("New photo from a patient", {
    body: "A patient uploaded a photo or video. Click to open the visit.",
    tag: `media-${caseId}`, // several photos at once show as one alert
  });
  n.onclick = () => {
    window.focus();
    open(`/cases/${caseId}`);
    n.close();
  };
}

// Keeps every dashboard page up to date: when a patient answers or a new case arrives, the page
// refreshes on its own, and a banner says who answered.
export function LiveUpdates() {
  const router = useRouter();
  const sig = useRef<string | null>(null);
  const seenReply = useRef<string | null>(null);
  const [notice, setNotice] = useState<Changes["lastReply"]>(null);
  // Computer alerts (the pop-up in the corner of the screen) for new patient photos. They show while a dashboard
  // tab is open, even if it's in the background. The browser asks the doctor once.
  const [alerts, setAlerts] = useState<NotificationPermission | "unsupported" | null>(null);

  useEffect(() => {
    let stopped = false;
    const tick = async () => {
      try {
        const res = await fetch("/api/changes", { cache: "no-store" });
        const data = (await res.json()) as Changes;
        if (stopped) return;
        setAlerts(typeof Notification === "undefined" ? "unsupported" : Notification.permission);
        if (sig.current !== null && data.signature !== sig.current) router.refresh();
        if (seenReply.current !== null && data.lastReply && data.lastReply.at !== seenReply.current) {
          setNotice(data.lastReply);
          if (data.lastReply.kind === "media") alertDoctor(data.lastReply.caseId, (href) => router.push(href));
        }
        sig.current = data.signature;
        seenReply.current = data.lastReply?.at ?? "";
      } catch {
        // Server restarting; try again on the next tick.
      }
    };
    tick();
    const id = setInterval(tick, POLL_MS);
    return () => {
      stopped = true;
      clearInterval(id);
    };
  }, [router]);

  const turnOn =
    alerts === "default" ? (
      <button onClick={() => void Notification.requestPermission().then(setAlerts)} title="Get a pop-up when a patient uploads a photo">
        Turn on photo alerts
      </button>
    ) : null;

  if (!notice)
    return (
      <span style={{ display: "inline-flex", gap: 10, alignItems: "center" }}>
        {turnOn}
        <span className="muted live">● Live</span>
      </span>
    );
  return (
    <span className="badge live-notice">
      {notice.kind === "labs"
        ? `Lab results are in for ${notice.patientName}${notice.abnormal ? ` (${notice.abnormal} abnormal)` : ""}.`
        : notice.kind === "media"
          ? `${notice.patientName} added a photo or video.`
          : `${notice.patientName} ${notice.kind === "followup" ? "sent a follow-up question" : "answered your question"}.`}
      {notice.movedTo && ` Moved up to ${notice.movedTo === "red_flag" ? "Urgent" : notice.movedTo === "neuro" ? "Neuro" : "Watch"}.`}{" "}
      <Link href={`/cases/${notice.caseId}`} onClick={() => setNotice(null)}>
        Open case
      </Link>{" "}
      <button onClick={() => setNotice(null)} aria-label="Dismiss" style={{ padding: "0 6px" }}>
        ×
      </button>
    </span>
  );
}
