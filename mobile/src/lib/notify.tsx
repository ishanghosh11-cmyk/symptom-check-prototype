// Tells the patient right away when the doctor needs something from them or has sent a result.
// Push: the phone registers an Expo push token with the server, and the server sends a push notification
// for every doctor action, so it arrives even when the app is closed. This needs an EAS project id in
// app.json (run `npx eas-cli init` once). Without one, the app falls back to checking every 10 seconds
// while it is open and showing a local notification.
// Phone notifications never include health details or names, only "you have an update", because lock screens
// are visible and push services aren't covered by a BAA. The detailed wording below is only for the banner
// shown inside the open app.
import * as Notifications from "expo-notifications";
import { router } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { Platform, Pressable, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { api, type CaseStatus, type PatientCase } from "./api";
import { colors } from "./ui";
import { useVisit } from "./visit";

const POLL_MS = 10_000;

const MESSAGES: Partial<Record<CaseStatus, { title: string; body: string }>> = {
  needs_info: { title: "New message from your doctor: a question for you", body: "Tap to answer. Answering quickly keeps your visit at the top of the list." },
  video_requested: { title: "Your doctor is ready for a video visit", body: "Tap to join now." },
  awaiting_labs: { title: "Your doctor ordered lab work", body: "Tap to see which tests and find a Quest location." },
  approved: { title: "Your doctor's answer is ready", body: "Tap to read it." },
  referred: { title: "Please get seen in person", body: "Tap for details." },
};
const DOCTOR_REPLY = { title: "New message from your doctor", body: "Your doctor replied to your question. Tap to read it." };
const RX = { title: "Your doctor sent a prescription", body: "Tap to see your doctor's answer and pharmacy details." };
const LABS_IN = { title: "Your lab results are in", body: "Your doctor is reviewing them. Tap to see your visit." };

const labsIn = (c: PatientCase) => (c.labs ?? []).filter((l) => l.source === "ordered" && l.status === "resulted").length;

const doctorReplies = (c: PatientCase) => (c.followUps ?? []).filter((f) => f.from === "doctor").length;

if (Platform.OS !== "web") {
  // Show the notification even when the app is open.
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: true,
    }),
  });
}

// True once the server can reach this phone by push; then the 10-second check only shows the in-app banner.
let remotePush = false;

export async function askNotificationPermission(patientId: string): Promise<void> {
  if (Platform.OS === "web") {
    if (typeof Notification !== "undefined" && Notification.permission === "default") await Notification.requestPermission();
    return;
  }
  let { status } = await Notifications.getPermissionsAsync();
  if (status !== "granted") status = (await Notifications.requestPermissionsAsync()).status;
  if (status !== "granted") return;
  try {
    const { data: token } = await Notifications.getExpoPushTokenAsync(); // project id comes from app.json
    await api.savePushToken(patientId, token);
    remotePush = true;
  } catch (err) {
    remotePush = false;
    console.warn("Push notifications not set up (run `npx eas-cli init` in the mobile folder). Using in-app checks.", err);
  }
}

// The only words that ever appear on a lock screen or in the browser's notification list.
const LOCK_SCREEN = { title: "Symptom Check", body: "You have a new update. Open the app to see it." };

async function notify(caseId: string) {
  const msg = LOCK_SCREEN;
  if (Platform.OS === "web") {
    if (typeof Notification !== "undefined" && Notification.permission === "granted") {
      const n = new Notification(msg.title, { body: msg.body });
      n.onclick = () => router.push(`/case/${caseId}`);
    }
    return;
  }
  await Notifications.scheduleNotificationAsync({ content: { ...msg, data: { caseId } }, trigger: null });
}

/** Watches the signed-in patient's visits and alerts them when the doctor acts. Mount once, in the root layout. */
export function UpdateWatcher() {
  const { patient, saved, switchTo, setConsented } = useVisit();
  const seen = useRef<Map<string, { status: CaseStatus; replies: number; labs: number }> | null>(null);
  const [banner, setBanner] = useState<{ caseId: string; title: string } | null>(null);
  const insets = useSafeAreaInsets();

  // Tapping a phone notification opens that visit. This also covers the app being fully closed:
  // the tap launches the app, and we sign the test patient back in before opening the visit.
  // Not available in a web browser (it crashes the page there), and Platform never changes while the app runs.
  const lastTap = Platform.OS === "web" ? null : Notifications.useLastNotificationResponse();
  const handled = useRef<string | null>(null);
  useEffect(() => {
    if (Platform.OS === "web" || !lastTap) return;
    const id = lastTap.notification.request.identifier;
    if (handled.current === id) return;
    handled.current = id;
    const data = lastTap.notification.request.content.data ?? {};
    const caseId = typeof data.caseId === "string" ? data.caseId : null;
    if (!caseId) return;
    void (async () => {
      // The notification carries only the visit id (no patient id or name), so find which patient signed in on
      // this phone owns it. Anyone else's alert just opens the sign-in screen.
      const owner = async (): Promise<string | null> => {
        const order = [...(patient ? [patient.id] : []), ...saved.map((x) => x.patient.id).filter((id) => id !== patient?.id)];
        for (const id of order) {
          if (!switchTo(id)) continue;
          try {
            await api.getCase(caseId);
            return id;
          } catch {
            // not this patient's visit
          }
        }
        return null;
      };
      const id = await owner();
      if (!id) {
        router.replace("/");
        Notifications.clearLastNotificationResponse();
        return;
      }
      if (id !== patient?.id) {
        setConsented(true); // they agreed when they first signed in as this patient
        router.replace("/home");
      }
      router.push(`/case/${caseId}`);
      Notifications.clearLastNotificationResponse();
    })();
  }, [lastTap, patient, saved, switchTo, setConsented]);

  useEffect(() => {
    seen.current = null;
    if (!patient) return;
    if (Platform.OS !== "web") void Notifications.setBadgeCountAsync(0); // they've opened the app, clear the red dot
    let stopped = false;
    const check = async () => {
      try {
        const cases = await api.casesFor(patient.id);
        if (stopped) return;
        const prev = seen.current;
        seen.current = new Map(cases.map((c) => [c.id, { status: c.status, replies: doctorReplies(c), labs: labsIn(c) }]));
        if (!prev) return; // first load is the baseline, not news
        for (const c of cases) {
          const before = prev.get(c.id);
          const msg =
            before && doctorReplies(c) > before.replies
              ? DOCTOR_REPLY
              : before && labsIn(c) > before.labs
                ? LABS_IN
                : before?.status !== c.status
                  ? c.status === "approved" && c.result?.prescription
                    ? RX
                    : MESSAGES[c.status]
                  : undefined;
          if (msg) {
            setBanner({ caseId: c.id, title: msg.title });
            if (!remotePush) await notify(c.id); // with push on, the server already sent it
          }
        }
      } catch {
        // Offline or server restarting; try again next time.
      }
    };
    check();
    const t = setInterval(check, POLL_MS);
    return () => {
      stopped = true;
      clearInterval(t);
    };
  }, [patient]);

  if (!banner) return null;
  return (
    <View pointerEvents="box-none" style={{ position: "absolute", top: insets.top + 8, left: 12, right: 12, alignItems: "center" }}>
      <Pressable
        accessibilityRole="button"
        onPress={() => {
          router.push(`/case/${banner.caseId}`);
          setBanner(null);
        }}
        style={{
          width: "100%",
          maxWidth: 640,
          backgroundColor: colors.ink,
          borderRadius: 18,
          paddingVertical: 14,
          paddingHorizontal: 16,
          flexDirection: "row",
          alignItems: "center",
          gap: 12,
          boxShadow: "0px 10px 30px rgba(15, 23, 42, 0.25)",
        }}
      >
        <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: colors.green }} />
        <Text style={{ color: "#fff", fontWeight: "700", flex: 1, fontSize: 15 }}>{banner.title}</Text>
        <Text style={{ color: "#9db4ff", fontWeight: "700" }}>Open</Text>
        <Pressable accessibilityLabel="Dismiss" onPress={() => setBanner(null)} hitSlop={12}>
          <Text style={{ color: "rgba(255,255,255,0.6)", fontSize: 20 }}>×</Text>
        </Pressable>
      </Pressable>
    </View>
  );
}
