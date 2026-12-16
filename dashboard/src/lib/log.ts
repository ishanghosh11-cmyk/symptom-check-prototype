// Error logging without health information. Hosting logs are not covered by a BAA and are read by people who
// should never see patient details, so an error is logged only by its kind and where it happened in the code:
// never its message (messages can quote a patient's answer, a drug name or a name), never request bodies.
// Use this instead of console.error anywhere on the server.

export function logError(where: string, err?: unknown): void {
  const e = err instanceof Error ? err : undefined;
  const code = (e as { code?: unknown } | undefined)?.code;
  const status = (e as { status?: unknown } | undefined)?.status;
  const frames = (e?.stack ?? "")
    .split("\n")
    .filter((l) => l.trim().startsWith("at "))
    .slice(0, 6)
    .join("\n");
  const kind = e ? e.name : err === undefined ? "" : typeof err;
  const extra = [typeof code === "string" || typeof code === "number" ? `code ${code}` : "", typeof status === "number" ? `status ${status}` : ""]
    .filter(Boolean)
    .join(", ");
  console.error(`[${where}] ${kind}${extra ? ` (${extra})` : ""}${frames ? `\n${frames}` : ""}`);
}
