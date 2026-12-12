"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";

const POLL_MS = 4000;

type Changes = {
  signature: string;
  lastReply: { caseId: string; patientName: string; at: string; kind: "answer" | "followup" | "labs" | "media"; movedTo?: string; abnormal?: number } | null;
};

// Keeps every dashboard page up to date: when a patient answers or a new case arrives, the page
// refreshes on its own, and a banner says who answered.
export function LiveUpdates() {
  const router = useRouter();
  const sig = useRef<string | null>(null);
  const seenReply = useRef<string | null>(null);
  const [notice, setNotice] = useState<Changes["lastReply"]>(null);

  useEffect(() => {
    let stopped = false;
    const tick = async () => {
      try {
        const res = await fetch("/api/changes", { cache: "no-store" });
        const data = (await res.json()) as Changes;
        if (stopped) return;
        if (sig.current !== null && data.signature !== sig.current) router.refresh();
        if (seenReply.current !== null && data.lastReply && data.lastReply.at !== seenReply.current) {
          setNotice(data.lastReply);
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

  if (!notice) return <span className="muted live">● Live</span>;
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
