import { CaseError } from "./cases";
import type { Case } from "./types";

/** What a patient may see: never the unreviewed AI draft. */
export function patientView(c: Case) {
  const { aiDraft: _hidden, ...rest } = c;
  void _hidden;
  return rest;
}

export function errorResponse(err: unknown): Response {
  if (err instanceof CaseError) {
    return Response.json({ error: err.message, code: err.code }, { status: err.status });
  }
  console.error(err);
  return Response.json({ error: "Something went wrong" }, { status: 500 });
}
