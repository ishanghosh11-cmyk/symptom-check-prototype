import { Stack, router, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useState, type ReactNode } from "react";
import { ActivityIndicator, Linking, Modal, Platform, Pressable, Text, View } from "react-native";
import { api, type PatientCase, type PickedMedia } from "../../lib/api";
import { TMB_COMPLAINT_NOTICE } from "../../lib/legal";
import { AddMediaButtons, MAX_PER_VISIT, PickedGrid, SavedGrid, pickMedia } from "../../lib/media";
import { rxStatus } from "../../lib/rx";
import { statusLabel, statusShort, statusTone } from "../../lib/status";
import { Avatar, Banner, Button, Card, Divider, Field, H1, H2, P, Pill, Screen, colors, initials, s, useLayout } from "../../lib/ui";

const QUEST_LOCATOR = "https://appointment.questdiagnostics.com/patient/find-location";

const FLAG_TONE = { high: colors.redInk, low: colors.amberInk, abnormal: colors.redInk, critical: colors.redInk, normal: colors.ink } as const;

// Shows a visit's status and, once a doctor signs it, the result. The AI draft is never shown here.
export default function CaseScreen() {
  const { id, mediaFailed } = useLocalSearchParams<{ id: string; mediaFailed?: string }>();
  const { wide } = useLayout();
  const [c, setC] = useState<PatientCase | null>(null);
  const [answer, setAnswer] = useState("");
  const [followUp, setFollowUp] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [uploading, setUploading] = useState<string | null>(null);
  const [confirmEnd, setConfirmEnd] = useState(false); // the "End this visit?" pop-up
  const [pending, setPending] = useState<PickedMedia[]>([]); // picked, not sent until the patient taps Upload
  const [mediaError, setMediaError] = useState<string | null>(
    mediaFailed ? `${mediaFailed === "1" ? "One photo or video" : `${mediaFailed} photos or videos`} didn't send. You can add them again below.` : null,
  );

  const load = useCallback(() => {
    api
      .getCase(id)
      .then((x) => {
        setC(x);
        setError(null);
      })
      .catch((e: Error) => setError(e.message));
  }, [id]);

  // Poll every 5 seconds while open; push notifications cover the time the app is closed.
  useEffect(() => {
    load();
    const t = setInterval(load, 5000);
    return () => clearInterval(t);
  }, [load]);

  if (!c) return <Screen>{error ? <Banner tone="danger">{error}</Banner> : <ActivityIndicator />}</Screen>;

  const run = async (fn: () => Promise<PatientCase>, after?: () => void) => {
    setBusy(true);
    try {
      setC(await fn());
      after?.();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const urgentNow =
    (c.escalation && (c.escalation.to === "red_flag" || c.escalation.to === "neuro") && !c.patientClosedAt) ||
    (c.followUps?.at(-1)?.from === "patient" && c.followUps.at(-1)?.urgent);
  const labs = (c.labs ?? []).filter((l) => l.source === "ordered");
  const done = c.status === "approved" || c.status === "referred";

  // ---- Main column: status, what the doctor needs, the result and follow-ups.
  const main: ReactNode[] = [];

  if (c.status === "needs_info")
    main.push(
      <Card key="ask" style={{ borderWidth: 2, borderColor: colors.accent }}>
        <Pill label="Your doctor asks" tone="info" />
        <H2>{c.pendingQuestion}</H2>
        <Field multiline value={answer} onChangeText={setAnswer} placeholder="Your answer" />
        <Button title="Send answer" busy={busy} disabled={!answer.trim()} onPress={() => run(() => api.answer(c.id, answer.trim()), () => setAnswer(""))} />
        <P muted small>Your visit goes back to the top of the doctor&apos;s list as soon as you answer.</P>
      </Card>,
    );

  if (c.status === "video_requested")
    main.push(
      <Card key="video" tone="danger">
        <H2>Your doctor is ready to see you on video</H2>
        <Button kind="danger" title="Join video visit" onPress={() => setError("Prototype: video calls aren't connected yet.")} />
      </Card>,
    );

  if (c.status === "approved" && c.result)
    main.push(
      <Card key="result">
        <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
          <Avatar text={initials(c.result.doctorName.replace(/^Dr\.?\s*/, ""))} tone="ok" />
          <View style={{ flex: 1 }}>
            <Text style={{ fontSize: 16, fontWeight: "700", color: colors.ink }}>{c.result.doctorName}</Text>
            <P muted small>Signed {new Date(c.result.signedAt).toLocaleString(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}</P>
          </View>
        </View>
        <P>{c.result.patientMessage}</P>
        <Divider />
        <Text style={s.label}>Assessment</Text>
        <P>{c.result.assessment}</P>
        <Text style={s.label}>What to do</Text>
        <P>{c.result.plan}</P>
        {c.result.prescription && (
          <View style={{ backgroundColor: colors.accentSoft, borderRadius: 14, padding: 14, gap: 4 }}>
            <Text style={[s.label, { color: colors.accentInk }]}>Prescription</Text>
            <P>{c.result.prescription}</P>
            {(() => {
              const st = rxStatus({ status: !c.pharmacy ? "needs_pharmacy" : !c.rxSignoff ? "awaiting_signoff" : "sent", pharmacy: c.pharmacy ?? null });
              return (
                <View style={{ gap: 8, marginTop: 6 }}>
                  <Pill label={st.label} tone={st.tone} />
                  {c.pharmacy && (
                    <P small>
                      {c.pharmacy.name} · {c.pharmacy.address}
                    </P>
                  )}
                  <P muted small>{st.detail}</P>
                  <Button
                    kind={c.pharmacy ? "secondary" : "primary"}
                    title={c.pharmacy ? "Change pharmacy" : "Choose a pharmacy"}
                    onPress={() => router.push(`/pharmacy/${c.id}`)}
                  />
                </View>
              );
            })()}
          </View>
        )}
      </Card>,
      <Banner key="worse" tone="warn" title="Follow-up and when to get help">
        Follow your doctor&apos;s plan above. If you are not better in the time your doctor gave, start a new visit or see your primary care doctor. Get seen in person or call 911 if you get worse, have trouble breathing, or develop new symptoms.
      </Banner>,
    );

  if (c.status === "referred")
    main.push(
      <Banner key="ref" tone="warn" title="Please get seen in person">
        {c.result?.patientMessage ?? c.referralReason ?? "Your doctor recommends an in-person visit."}
      </Banner>,
    );

  if (done)
    main.push(
      <Card key="fu">
        <H2>Questions for your doctor</H2>
        {(c.followUps ?? []).length === 0 && <P muted small>Ask anything about your result. Your doctor replies here.</P>}
        {(c.followUps ?? []).map((f, i) => (
          <View
            key={i}
            style={{
              alignSelf: f.from === "patient" ? "flex-end" : "flex-start",
              backgroundColor: f.from === "patient" ? colors.accent : colors.bg,
              borderRadius: 18,
              borderBottomRightRadius: f.from === "patient" ? 6 : 18,
              borderBottomLeftRadius: f.from === "patient" ? 18 : 6,
              paddingVertical: 10,
              paddingHorizontal: 14,
              maxWidth: "85%",
              gap: 2,
            }}
          >
            {f.from === "doctor" && <Text style={{ color: colors.muted, fontSize: 12, fontWeight: "600" }}>{f.doctorName}</Text>}
            <Text style={{ color: f.from === "patient" ? "#fff" : colors.ink, fontSize: 16, lineHeight: 22 }}>{f.text}</Text>
          </View>
        ))}
        {c.patientClosedAt ? (
          <P muted small>You ended this visit. For a new problem, start a new visit. In an emergency, call 911.</P>
        ) : (
          <>
            {c.followUps?.at(-1)?.from === "patient" && <P muted small>Your doctor will reply here. We&apos;ll notify you.</P>}
            <Field multiline value={followUp} onChangeText={setFollowUp} placeholder="Type a question" style={{ minHeight: 70 }} />
            <Button title="Send question" busy={busy} disabled={!followUp.trim()} onPress={() => run(() => api.followUp(c.id, followUp.trim()), () => setFollowUp(""))} />
          </>
        )}
      </Card>,
    );

  // ---- Photos and videos: the patient can add more until they close the visit.
  const attachments = c.attachments ?? [];
  const room = MAX_PER_VISIT - attachments.length - pending.length;
  const canRemove = c.status === "submitted" || c.status === "needs_info";
  // Picking only adds to the "ready to upload" list. Nothing reaches the doctor until the patient taps Upload.
  const addMedia = async (from: "camera" | "library") => {
    const out = await pickMedia(from, room);
    setMediaError(out.error ?? null);
    if (out.picked.length) setPending((p) => [...p, ...out.picked]);
  };
  const uploadPending = async () => {
    const left: PickedMedia[] = [];
    let lastError: string | null = null;
    for (let i = 0; i < pending.length; i++) {
      setUploading(`Uploading ${i + 1} of ${pending.length}…`);
      try {
        await api.upload(c.id, pending[i]);
      } catch (e) {
        left.push(pending[i]);
        lastError = (e as Error).message;
      }
    }
    setUploading(null);
    setPending(left); // anything that failed stays, so the patient can tap Upload again
    setMediaError(left.length > 1 ? `${left.length} didn't upload. Check your internet and tap Upload again.` : lastError);
    load();
  };
  const removeMedia = async (attId: string) => {
    try {
      await api.removeAttachment(c.id, attId);
      load();
    } catch (e) {
      setMediaError((e as Error).message);
    }
  };
  const mediaCard =
    attachments.length > 0 || !c.patientClosedAt ? (
      <Card key="media">
        <H2>Photos and videos</H2>
        <P muted small>
          {c.patientClosedAt
            ? "Sent with this visit."
            : attachments.length === 0
              ? "Add a photo or short video if it helps your doctor see what's going on. Only you and your doctor can see them."
              : "Only you and your doctor can see these."}
        </P>
        <SavedGrid caseId={c.id} items={attachments} onRemove={canRemove && !c.patientClosedAt ? removeMedia : undefined} />
        {pending.length > 0 && (
          <View style={{ gap: 8 }}>
            <Text style={s.label}>Ready to upload</Text>
            <PickedGrid items={pending} onRemove={(i) => setPending((p) => p.filter((_, j) => j !== i))} />
            <Button
              title={pending.length === 1 ? "Upload to my doctor" : `Upload ${pending.length} to my doctor`}
              busy={!!uploading}
              onPress={uploadPending}
            />
          </View>
        )}
        {uploading && <P muted small>{uploading}</P>}
        {mediaError && <Banner tone="danger">{mediaError}</Banner>}
        {!c.patientClosedAt && <AddMediaButtons onPick={addMedia} room={room} busy={!!uploading} />}
      </Card>
    ) : null;
  if (mediaCard) main.push(mediaCard);

  // ---- Side column: lab work.
  const side = labs.map((l) => (
    <Card key={l.id}>
      <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
        <H2>Lab work</H2>
        <Pill label={l.status === "ordered" ? "To do" : l.results ? "Results in" : "Being reviewed"} tone={l.status === "ordered" ? "neuro" : "ok"} />
      </View>
      <P muted small>{l.lab}</P>
      {l.status === "ordered" ? (
        <>
          {l.tests.map((t) => (
            <P key={t}>• {t}</P>
          ))}
          {l.instructions && <Banner tone="info">{l.instructions}</Banner>}
          <P muted small>Bring a photo ID. Your doctor reviews results as soon as they come in.</P>
          <Button kind="secondary" title="Find a Quest location" onPress={() => Linking.openURL(QUEST_LOCATOR)} />
        </>
      ) : l.results ? (
        l.results.map((x, i) => (
          <View key={i} style={{ flexDirection: "row", justifyContent: "space-between", gap: 8, paddingVertical: 4 }}>
            <Text style={{ flex: 1, color: colors.ink, fontSize: 15 }}>{x.test}</Text>
            <Text style={{ color: FLAG_TONE[x.flag], fontWeight: x.flag === "normal" ? "400" : "700", fontSize: 15 }}>
              {x.value} {x.unit}
              {x.flag !== "normal" ? ` · ${x.flag}` : ""}
            </Text>
          </View>
        ))
      ) : (
        <P muted>Results are in. Your doctor is reviewing them.</P>
      )}
    </Card>
  ));

  // The patient can end the visit once the doctor has answered: top right, and at the very bottom of the page.
  const canEnd = done && !c.patientClosedAt;
  const endVisit = () => run(() => api.close(c.id), () => setConfirmEnd(false));

  return (
    <Screen>
      <Stack.Screen
        options={{
          headerRight: canEnd
            ? () => (
                <Pressable accessibilityRole="button" onPress={() => setConfirmEnd(true)} hitSlop={10} style={{ paddingRight: Platform.OS === "web" ? 16 : 0 }}>
                  <Text style={{ color: colors.redInk, fontSize: 16, fontWeight: "600" }}>End visit</Text>
                </Pressable>
              )
            : undefined,
        }}
      />
      <Modal visible={confirmEnd} transparent animationType="fade" onRequestClose={() => setConfirmEnd(false)}>
        <View style={{ flex: 1, backgroundColor: "rgba(15,23,42,0.45)", justifyContent: "center", padding: 24 }}>
          <Card style={{ gap: 12, maxWidth: 420, width: "100%", alignSelf: "center" }}>
            <H2>End this visit?</H2>
            <P>
              Your visit is being ended. You won&apos;t be able to send more questions or photos on it. For a new problem, start a
              new visit.
            </P>
            <Banner tone="danger" title="In an emergency, call 911">
              If you have chest pain, trouble breathing, signs of a stroke, or feel much worse, call 911 or go to the nearest ER
              now.
            </Banner>
            <Button kind="danger" title="End visit" busy={busy} onPress={endVisit} />
            <Button kind="ghost" title="Keep my visit open" onPress={() => setConfirmEnd(false)} />
          </Card>
        </View>
      </Modal>
      <Card style={{ gap: 12 }}>
        <Pill label={statusShort(c)} tone={statusTone(c)} />
        <H1>{statusLabel(c)}</H1>
        <P muted>{c.chiefComplaint}</P>
        {(c.status === "submitted" || c.status === "in_review") && (
          <P muted small>
            {c.urgency === "neuro"
              ? "Because you mentioned a nerve-related symptom, a doctor will start a video visit with you as soon as possible."
              : "A licensed doctor will review your visit. We'll notify you when there's an update."}
          </P>
        )}
      </Card>

      {urgentNow && (
        <Banner tone="danger" title="Your visit was moved up">
          What you told us may need care soon, and your doctor has been alerted. If it is severe or getting worse, call 911 or go to
          the nearest ER now.
        </Banner>
      )}
      {(c.status === "submitted" || c.status === "in_review") && c.urgency === "neuro" && (
        <Banner tone="neuro">If symptoms get worse, or you notice face drooping, arm weakness or slurred speech, call 911.</Banner>
      )}

      {wide && side.length > 0 ? (
        <View style={{ flexDirection: "row", gap: 16, alignItems: "flex-start" }}>
          <View style={{ flex: 3, gap: 16 }}>{main}</View>
          <View style={{ flex: 2, gap: 16 }}>{side}</View>
        </View>
      ) : (
        <>
          {main}
          {side}
        </>
      )}

      {error && <Banner tone="danger">{error}</Banner>}
      {canEnd && <Button kind="secondary" title="End visit" onPress={() => setConfirmEnd(true)} />}
      {(c.status === "approved" || c.status === "referred") && (
        <View style={{ gap: 6 }}>
          <P muted small>An AI tool helped your doctor prepare this visit. Your doctor reviewed everything and made every decision.</P>
          <P muted small>{TMB_COMPLAINT_NOTICE}</P>
        </View>
      )}
    </Screen>
  );
}
