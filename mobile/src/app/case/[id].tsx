import { useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, Linking, Text, TextInput, View } from "react-native";
import { api, type PatientCase } from "../../lib/api";
import { statusLabel } from "../../lib/status";
import { Banner, Button, Card, H1, P, Screen, colors, s } from "../../lib/ui";

const QUEST_LOCATOR = "https://appointment.questdiagnostics.com/patient/find-location";

// Shows a visit's status and, once a doctor signs it, the result. The AI draft is never shown here.
export default function CaseScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [c, setC] = useState<PatientCase | null>(null);
  const [answer, setAnswer] = useState("");
  const [followUp, setFollowUp] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => {
    api
      .getCase(id)
      .then((x) => {
        setC(x);
        setError(null);
      })
      .catch((e: Error) => setError(e.message));
  }, [id]);

  // Prototype: poll every 5 seconds. The real app uses push notifications ("You have an update"), with no health details in them.
  useEffect(() => {
    load();
    const t = setInterval(load, 5000);
    return () => clearInterval(t);
  }, [load]);

  if (!c) return <Screen>{error ? <Banner tone="danger">{error}</Banner> : <ActivityIndicator />}</Screen>;

  return (
    <Screen>
      <P muted>{c.chiefComplaint}</P>
      <H1>{statusLabel(c)}</H1>

      {((c.escalation && (c.escalation.to === "red_flag" || c.escalation.to === "neuro") && !c.patientClosedAt) ||
        (c.followUps?.at(-1)?.from === "patient" && c.followUps.at(-1)?.urgent)) && (
        <Banner tone="danger">
          What you told us may need care soon. Your doctor has been alerted and your visit moved up. If it is severe or getting
          worse, call 911 or go to the nearest ER now.
        </Banner>
      )}

      {(c.status === "submitted" || c.status === "in_review") &&
        (c.urgency === "neuro" ? (
          <Banner tone="neuro">Because you mentioned a nerve-related symptom, a doctor will start a video visit with you as soon as possible. If symptoms get worse, or you notice face drooping, arm weakness or slurred speech, call 911.</Banner>
        ) : (
          <Banner tone="info">A licensed doctor will review your visit. We&apos;ll let you know when there&apos;s an update.</Banner>
        ))}

      {c.status === "needs_info" && (
        <Card>
          <Text style={{ color: colors.muted }}>Your doctor asks</Text>
          <P>{c.pendingQuestion}</P>
          <TextInput style={[s.input, { minHeight: 80, textAlignVertical: "top" }]} multiline value={answer} onChangeText={setAnswer} placeholder="Your answer" />
          <Button
            title="Send answer"
            busy={busy}
            disabled={!answer.trim()}
            onPress={async () => {
              setBusy(true);
              try {
                setC(await api.answer(c.id, answer.trim()));
                setAnswer("");
              } catch (e) {
                setError((e as Error).message);
              } finally {
                setBusy(false);
              }
            }}
          />
          <P muted>Your visit goes back to the top of the doctor&apos;s list as soon as you answer.</P>
        </Card>
      )}

      {c.status === "video_requested" && (
        <Card>
          <P>Your doctor is ready to see you on video.</P>
          <Button title="Join video visit" onPress={() => setError("Prototype: video calls aren't connected yet.")} />
        </Card>
      )}

      {(c.labs ?? []).filter((l) => l.source === "ordered").map((l) => (
        <Card key={l.id}>
          <Text style={{ color: colors.muted }}>Lab work at {l.lab}</Text>
          {l.tests.map((t) => (
            <P key={t}>• {t}</P>
          ))}
          {l.instructions && <P muted>{l.instructions}</P>}
          {l.status === "ordered" ? (
            <>
              <P muted>Bring a photo ID. Your doctor will review the results as soon as they come in.</P>
              <Button kind="secondary" title="Find a Quest location" onPress={() => Linking.openURL(QUEST_LOCATOR)} />
            </>
          ) : l.results ? (
            l.results.map((x, i) => (
              <P key={i}>
                {x.test}: {x.value} {x.unit}
                {x.flag !== "normal" ? ` (${x.flag})` : ""}
              </P>
            ))
          ) : (
            <P muted>Results are in. Your doctor is reviewing them.</P>
          )}
        </Card>
      ))}

      {c.status === "approved" && c.result && (
        <>
          <Card>
            <Text style={{ color: colors.muted }}>From {c.result.doctorName}</Text>
            <P>{c.result.patientMessage}</P>
          </Card>
          <Card>
            <Text style={{ color: colors.muted }}>Assessment</Text>
            <P>{c.result.assessment}</P>
            <Text style={{ color: colors.muted }}>What to do</Text>
            <P>{c.result.plan}</P>
            {c.result.prescription && (
              <>
                <Text style={{ color: colors.muted }}>Prescription</Text>
                <P>{c.result.prescription}</P>
              </>
            )}
          </Card>
          <Banner tone="warn">Get seen in person or call 911 if you get worse, have trouble breathing, or develop new symptoms.</Banner>
        </>
      )}

      {c.status === "referred" && (
        <Banner tone="warn">{c.result?.patientMessage ?? c.referralReason ?? "Please get seen in person."}</Banner>
      )}

      {(c.status === "approved" || c.status === "referred") && (
        <Card>
          <Text style={{ color: colors.muted }}>Follow-up questions</Text>
          {(c.followUps ?? []).map((f, i) => (
            <View
              key={i}
              style={{
                alignSelf: f.from === "patient" ? "flex-end" : "flex-start",
                backgroundColor: f.from === "patient" ? colors.accent : colors.bg,
                borderRadius: 12,
                padding: 10,
                maxWidth: "85%",
              }}
            >
              {f.from === "doctor" && <Text style={{ color: colors.muted, fontSize: 12 }}>{f.doctorName}</Text>}
              <Text style={{ color: f.from === "patient" ? "#fff" : colors.ink, fontSize: 16 }}>{f.text}</Text>
            </View>
          ))}
          {c.patientClosedAt ? (
            <P muted>You closed this visit. For a new problem, start a new visit.</P>
          ) : (
            <>
              {c.followUps?.at(-1)?.from === "patient" && <P muted>Your doctor will reply here. We&apos;ll notify you.</P>}
              <TextInput
                style={[s.input, { minHeight: 70, textAlignVertical: "top" }]}
                multiline
                value={followUp}
                onChangeText={setFollowUp}
                placeholder="Questions about your result? Ask your doctor here."
              />
              <Button
                title="Send question"
                busy={busy}
                disabled={!followUp.trim()}
                onPress={async () => {
                  setBusy(true);
                  try {
                    setC(await api.followUp(c.id, followUp.trim()));
                    setFollowUp("");
                  } catch (e) {
                    setError((e as Error).message);
                  } finally {
                    setBusy(false);
                  }
                }}
              />
              <Button
                kind="secondary"
                title="I'm all set, close this visit"
                onPress={async () => {
                  try {
                    setC(await api.close(c.id));
                  } catch (e) {
                    setError((e as Error).message);
                  }
                }}
              />
              <P muted>This visit stays open for questions until you close it.</P>
            </>
          )}
        </Card>
      )}

      {error && <Banner tone="danger">{error}</Banner>}
    </Screen>
  );
}
