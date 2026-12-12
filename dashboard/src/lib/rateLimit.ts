// Simple in-memory limits that slow down password and code guessing and stop someone from running up the
// AI bill. Counts reset when the server restarts, which is fine for one prototype server.
const hits = new Map<string, number[]>();

/** Records one attempt under `key`. Returns true if it's still within `max` attempts per `windowMs`. */
export function allow(key: string, max: number, windowMs: number): boolean {
  const now = Date.now();
  const recent = (hits.get(key) ?? []).filter((t) => now - t < windowMs);
  recent.push(now);
  hits.set(key, recent);
  if (hits.size > 10_000) {
    for (const [k, v] of hits) if (v.every((t) => now - t > windowMs)) hits.delete(k);
  }
  return recent.length <= max;
}

/** How many attempts are already logged under `key` in the window (without adding one). */
export function count(key: string, windowMs: number): number {
  const now = Date.now();
  return (hits.get(key) ?? []).filter((t) => now - t < windowMs).length;
}

// The host (Railway) puts the visitor's real address in X-Real-IP, and adds it as the last X-Forwarded-For entry.
// Earlier X-Forwarded-For entries come from the visitor and can be faked, so they're ignored.
export function clientIp(req: Request): string {
  const forwarded = req.headers.get("x-forwarded-for")?.split(",").map((s) => s.trim()).filter(Boolean);
  return req.headers.get("x-real-ip")?.trim() || forwarded?.at(-1) || "unknown";
}

export const tooMany = () =>
  Response.json({ error: "Too many tries. Please wait a few minutes and try again.", code: "rate_limited" }, { status: 429 });
