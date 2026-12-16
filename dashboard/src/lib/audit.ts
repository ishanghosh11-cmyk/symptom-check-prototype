// Who did what, and when. Every doctor action, data reset, code change, sign-in and account change is one line
// in the write-once audit.log (chainlog.ts). Health privacy rules expect a record like this, and it is what
// defends a doctor in a claim or a board complaint.
import { appendChained, readChain } from "./chainlog";

export async function audit(who: string, what: string, details: Record<string, unknown> = {}): Promise<void> {
  await appendChained("audit.log", { who, what, ...details });
}

export async function readAudit(limit = 300) {
  return readChain("audit.log", limit);
}
