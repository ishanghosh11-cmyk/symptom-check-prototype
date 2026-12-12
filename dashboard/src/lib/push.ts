// Push notifications through the Expo push service. Each phone registers a token when the patient
// signs in. Messages never contain health details, only "you have an update", because lock screens
// are visible to anyone nearby. Real launch: sign a BAA-compatible setup or keep messages generic like this.
/**
 * Prototype only: set TEST_PHONE_GETS_ALL=true to send every test patient's notifications to any tester's phone,
 * labeled with the patient's name. Off by default, so a phone only hears about patients it signed in as.
 */
export const TEST_PHONE_GETS_ALL = process.env.TEST_PHONE_GETS_ALL === "true";

const EXPO_PUSH_URL = "https://exp.host/--/api/v2/push/send";

export const PUSH_MESSAGES = {
  ask: { title: "New message from your doctor: a question for you", body: "Tap to answer. Answering quickly keeps your visit at the top of the list." },
  video: { title: "Your doctor is ready for a video visit", body: "Tap to join now." },
  order_labs: { title: "Your doctor ordered lab work", body: "Tap to see what to do next and find a Quest location near you." },
  approve: { title: "Your doctor's answer is ready", body: "Tap to read it." },
  approve_rx: { title: "Your doctor sent a prescription", body: "Tap to see it and check which pharmacy it goes to." },
  rx_sent: { title: "Your prescription was sent to your pharmacy", body: "Tap to see where to pick it up." },
  refer: { title: "Please get seen in person", body: "Tap for details." },
  reply_followup: { title: "New message from your doctor", body: "Your doctor replied to your question. Tap to read it." },
  lab_results: { title: "Your lab results are in", body: "Your doctor is reviewing them. Tap to see your visit." },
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
  patientId: string,
  patientName?: string,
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
          // With one test phone for everyone, say which test patient it's for. Never do this for real patients.
          title: TEST_PHONE_GETS_ALL && patientName ? `${patientName}: ${msg.title}` : msg.title,
          body: msg.body,
          sound: "default",
          badge: 1,
          priority: "high", // wake the phone now, not batched for later
          ttl: 60 * 60 * 24 * 3, // keep trying for 3 days if the phone is off
          data: { caseId, patientId },
        })),
      ),
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) {
      console.error("push: Expo push service returned", res.status);
      return { result: "failed", phones: 0, dead: [] };
    }
    const out = (await res.json()) as { data?: { status: string; message?: string; details?: { error?: string } }[] };
    const dead: string[] = [];
    let ok = 0;
    (out.data ?? []).forEach((ticket, i) => {
      if (ticket.status === "ok") ok++;
      if (ticket.status === "error") {
        console.error("push: not sent to", to[i], ticket.details?.error ?? "", ticket.message ?? "");
        if (ticket.details?.error === "DeviceNotRegistered") dead.push(to[i]);
      }
    });
    return { result: ok > 0 ? "sent" : "failed", phones: ok, dead };
  } catch (err) {
    console.error("push: could not reach the Expo push service", err);
    return { result: "failed", phones: 0, dead: [] };
  }
}
