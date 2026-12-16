import { logError } from "./log";
import { CaseError } from "./cases";
import type { Case } from "./types";

/** What a patient may see: never the unreviewed AI draft. */
export function patientView(c: Case) {
  const { aiDraft: _hidden, ...rest } = c;
  void _hidden;
  // Lab values reach the patient only with the doctor's signed result, so they come with an explanation.
  const labs = c.labs?.map(({ results, ...l }) => (c.status === "approved" ? { ...l, results } : l));
  return { ...rest, labs };
}

export function errorResponse(err: unknown): Response {
  if (err instanceof CaseError) {
    return Response.json({ error: err.message, code: err.code }, { status: err.status });
  }
  logError("api", err);
  return Response.json({ error: "Something went wrong" }, { status: 500 });
}
