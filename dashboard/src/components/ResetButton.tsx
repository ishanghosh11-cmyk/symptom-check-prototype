"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";

export function ResetButton() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  return (
    <button
      disabled={busy}
      onClick={async () => {
        setBusy(true);
        await fetch("/api/reset", { method: "POST" });
        setBusy(false);
        router.refresh();
      }}
    >
      Reset test data
    </button>
  );
}
