// Push notifications through the Expo push service. Each phone registers a token when the patient
// signs in. Messages never contain health details, only "you have an update", because lock screens
// are visible to anyone nearby. Real launch: sign a BAA-compatible setup or keep messages generic like this.
const EXPO_PUSH_URL = "https://exp.host/--/api/v2/push/send";

export const PUSH_MESSAGES = {
  ask: { title: "Your doctor has a question for you", body: "Tap to answer. Answering quickly keeps your visit at the top of the list." },
  video: { title: "Your doctor is ready for a video visit", body: "Tap to join now." },
  order_labs: { title: "Your doctor ordered lab work", body: "Tap to see which tests and find a Quest location." },
  approve: { title: "Your doctor's answer is ready", body: "Tap to read it." },
  refer: { title: "Please get seen in person", body: "Tap for details." },
  reply_followup: { title: "Your doctor replied to your question", body: "Tap to read it." },
  lab_results: { title: "Your lab results are in", body: "Your doctor is reviewing them. Tap to see your visit." },
} as const;

export async function sendPush(tokens: string[] | undefined, msg: { title: string; body: string }, caseId: string): Promise<void> {
  const to = (tokens ?? []).filter((t) => t.startsWith("ExponentPushToken[") || t.startsWith("ExpoPushToken["));
  if (to.length === 0) return;
  try {
    const res = await fetch(EXPO_PUSH_URL, {
      method: "POST",
      headers: { "content-type": "application/json", accept: "application/json" },
      body: JSON.stringify(to.map((t) => ({ to: t, title: msg.title, body: msg.body, sound: "default", data: { caseId } }))),
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) console.error("push: Expo push service returned", res.status);
  } catch (err) {
    console.error("push: could not reach the Expo push service", err);
  }
}
