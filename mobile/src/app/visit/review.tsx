import { router } from "expo-router";
import { useState } from "react";
import { Text, View } from "react-native";
import { api, ApiError, type Sex } from "../../lib/api";
import { LEGAL_VERSION } from "../../lib/legal";
import { Banner, Button, Card, Choice, Divider, H2, Header, P, Progress, Row, Screen, Segmented, colors, s } from "../../lib/ui";
import { AddMediaButtons, MAX_PER_VISIT, PickedGrid, pickMedia } from "../../lib/media";
import { useVisit } from "../../lib/visit";

const SEX_OPTIONS: { value: Sex; label: string }[] = [
  { value: "female", label: "Female" },
  { value: "male", label: "Male" },
  { value: "intersex", label: "Intersex" },
];

export default function Review() {
  const { patient, setPatient, draft, setDraft, resetDraft } = useVisit();
  const [busy, setBusy] = useState(false);
  const [sending, setSending] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [sex, setSex] = useState<Sex | null>(patient?.sex ?? null);
  const [inTexas, setInTexas] = useState(false);
  if (!patient) return null;
  const needsSex = !patient.sex;
  const free = patient.freeVisitsLeft > 0;
  const media = draft.media ?? [];

  const addMedia = async (from: "camera" | "library") => {
    const out = await pickMedia(from, MAX_PER_VISIT - media.length);
    setError(out.error ?? null);
    if (out.picked.length) setDraft({ ...draft, media: [...media, ...out.picked] });
  };

  const submit = async () => {
    setBusy(true);
    setError(null);
    const send = () =>
      api.submit({
        patientId: patient.id,
        chiefComplaint: draft.complaint,
        bodyArea: draft.bodyArea,
        answers: draft.answers,
        sex: sex ?? undefined,
        inTexas,
      });
    try {
      let c;
      try {
        c = await send();
      } catch (e) {
        // The AI disclosure is new or changed: show its screen again before anything is sent.
        if (e instanceof ApiError && e.code === "ai_disclosure_required") {
          setPatient({ ...patient, aiDisclosureAccepted: false });
          router.push("/ai-notice?then=review");
          return;
        }
        if (e instanceof ApiError && e.code === "under_18") {
          router.push("/not-eligible");
          return;
        }
        // The terms changed (or this test patient was reset) since they were accepted in this session: record it again.
        if (!(e instanceof ApiError && e.code === "terms_required")) throw e;
        await api.acceptTerms(patient.id, LEGAL_VERSION);
        c = await send();
      }
      if (c.status !== "referred") setPatient({ ...patient, sex, freeVisitsLeft: Math.max(0, patient.freeVisitsLeft - 1) });
      else if (sex !== patient.sex) setPatient({ ...patient, sex });
      // The visit is saved. Now send the photos and videos one at a time.
      let failed = 0;
      for (let i = 0; i < media.length; i++) {
        setSending(`Sending ${media[i].kind} ${i + 1} of ${media.length}…`);
        await api.upload(c.id, media[i]).catch(() => failed++);
      }
      resetDraft();
      router.dismissAll();
      router.push(failed ? `/case/${c.id}?mediaFailed=${failed}` : `/case/${c.id}`);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Something went wrong.");
    } finally {
      setBusy(false);
      setSending(null);
    }
  };

  return (
    <Screen
      narrow
      footer={
        <>
          {error && <Banner tone="danger">{error}</Banner>}
          {sending && <P muted small>{sending}</P>}
          <Button title={free ? "Send to a doctor · Free" : "Send to a doctor · $15"} busy={busy} disabled={!sex || !inTexas} onPress={submit} />
          <Button kind="ghost" title="Change my answers" onPress={() => router.back()} />
        </>
      }
    >
      <Progress step={4} total={4} label="Step 4 of 4 · Review" />
      <Header title="Check your answers" subtitle="Your doctor sees exactly this." />

      {needsSex && (
        <Card>
          <H2>Biological sex at birth</H2>
          <P muted small>
            Required, and saved to your profile so you only answer once. Your doctor uses it for medical reasons, like which
            conditions and warning signs to check. You can add your gender identity separately in your health history.
          </P>
          <Segmented options={SEX_OPTIONS} value={sex} onChange={setSex} />
        </Card>
      )}

      <Card>
        <Text style={s.label}>What&apos;s bothering you</Text>
        <P>{draft.complaint}</P>
        {draft.answers.map((a) => (
          <View key={a.question} style={{ gap: 6 }}>
            <Divider />
            <Text style={s.label}>{a.question}</Text>
            <P>{a.answer}</P>
          </View>
        ))}
      </Card>

      <Card>
        <H2>Photos or videos (optional)</H2>
        <P muted small>A picture helps with things like a rash, a cut or swelling. They're sent with your visit when you tap Send to a doctor. Only you and your doctor can see them.</P>
        <PickedGrid items={media} onRemove={(i) => setDraft({ ...draft, media: media.filter((_, j) => j !== i) })} />
        <AddMediaButtons onPick={addMedia} room={MAX_PER_VISIT - media.length} busy={busy} />
      </Card>
      <Choice
        label="I am in Texas right now."
        hint="Our doctors are licensed in Texas, so they can only see you while you are physically in Texas."
        selected={inTexas}
        onPress={() => setInTexas(!inTexas)}
      />

      <Banner tone={free ? "ok" : "info"}>
        {free
          ? `This visit is free. You have ${patient.freeVisitsLeft} free ${patient.freeVisitsLeft === 1 ? "visit" : "visits"} left.`
          : "This visit is $15. (Prototype: no payment is taken.)"}
      </Banner>

      {!patient.historyComplete && (
        <Card tone="warn">
          <Row
            title="Add your health history"
            subtitle="Your doctor can still advise you, but can't prescribe until it's on file."
            onPress={() => router.push("/history")}
          />
        </Card>
      )}
      <Text style={{ color: colors.faint, fontSize: 13, textAlign: "center" }}>A licensed Texas doctor reviews every visit.</Text>
    </Screen>
  );
}
