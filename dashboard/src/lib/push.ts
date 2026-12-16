import { logError } from "./log";
// Push notifications through the Expo push service. Each phone registers a token when the patient
// signs in. Messages never contain health details or names, only "you have an update", because lock screens
// are visible to anyone nearby and push services are not covered by a BAA. The data sent along is only the
// visit id, which means nothing outside the app.
/**
 * Prototype only: set TEST_PHONE_GETS_ALL=true to send every test patient's notifications to any tester's phone.
 * Off by default, so a phone only hears about patients it signed in as. Never labeled with a name.
 */
export const TEST_PHONE_GETS_ALL = process.env.TEST_PHONE_GETS_ALL === "true";

const EXPO_PUSH_URL = "https://exp.host/--/api/v2/push/send";

// No health information on a lock screen, in Apple's or Google's push servers, or in Expo's: not the
// diagnosis, not a drug, not that labs or a prescription exist, not even that a doctor is involved. Every
// message is the same generic line; the app shows the details after the patient opens it and is signed in.
const GENERIC = { title: "Symptom Check", body: "You have a new update. Open the app to see it." } as const;

export const PUSH_MESSAGES = {
  ask: GENERIC,
  video: GENERIC,
  order_labs: GENERIC,
  approve: GENERIC,
  approve_rx: GENERIC,
  rx_sent: GENERIC,
  refer: GENERIC,
  reply_followup: GENERIC,
  lab_results: GENERIC,
} as const;

/**
 * Sends a push to every phone registered for the patient. Delivered by Apple/Google even when the app is
 * closed or swiped away. Returns tokens Expo says are dead (app deleted or notifications turned off) so the
 * caller can forget them.
 */
export async function sendPush(
  tokens: string[] | undefined,
  msg: { title: string; body: string },
  caseId: string,
): Promise<{ result: "sent" | "no_phone" | "failed"; phones: number; dead: string[] }> {
  const to = (tokens ?? []).filter((t) => t.startsWith("ExponentPushToken[") || t.startsWith("ExpoPushToken["));
  if (to.length === 0) return { result: "no_phone", phones: 0, dead: [] };
  try {
    const res = await fetch(EXPO_PUSH_URL, {
      method: "POST",
      headers: { "content-type": "application/json", accept: "application/json" },
      body: JSON.stringify(
        to.map((t) => ({
          to: t,
          title: msg.title,
          body: msg.body,
          sound: "default",
          badge: 1,
          priority: "high", // wake the phone now, not batched for later
          ttl: 60 * 60 * 24 * 3, // keep trying for 3 days if the phone is off
          data: { caseId },
        })),
      ),
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) {
      logError("push", Object.assign(new Error(), { name: "ExpoPushError", status: res.status }));
      return { result: "failed", phones: 0, dead: [] };
    }
    const out = (await res.json()) as { data?: { status: string; message?: string; details?: { error?: string } }[] };
    const dead: string[] = [];
    let ok = 0;
    (out.data ?? []).forEach((ticket, i) => {
      if (ticket.status === "ok") ok++;
      if (ticket.status === "error") {
        logError("push", Object.assign(new Error(), { name: "ExpoPushTicketError", code: ticket.details?.error ?? "unknown" }));
        if (ticket.details?.error === "DeviceNotRegistered") dead.push(to[i]);
      }
    });
    return { result: ok > 0 ? "sent" : "failed", phones: ok, dead };
  } catch (err) {
    logError("push: could not reach the Expo push service", err);
    return { result: "failed", phones: 0, dead: [] };
  }
}
