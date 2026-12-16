import { Suspense } from "react";
import { LoginFlow } from "@/components/LoginFlow";

export default function Page() {
  return (
    <Suspense fallback={<p className="muted">Loading…</p>}>
      <LoginFlow />
    </Suspense>
  );
}
