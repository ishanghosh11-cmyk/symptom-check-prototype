import { router } from "expo-router";
import { useState } from "react";
import { Text } from "react-native";
import { api, ApiError, type Sex } from "../../lib/api";
import { Banner, Button, Card, Choice, H1, P, Screen, colors } from "../../lib/ui";

const SEX_OPTIONS: { id: Sex; label: string }[] = [
  { id: "female", label: "Female" },
  { id: "male", label: "Male" },
  { id: "intersex", label: "Intersex" },
];
import { useVisit } from "../../lib/visit";

export default function Review() {
  const { patient, setPatient, draft, resetDraft } = useVisit();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sex, setSex] = useState<Sex | null>(patient?.sex ?? null);
  if (!patient) return null;
  const needsSex = !patient.sex;
  const free = patient.freeVisitsLeft > 0;

  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      const c = await api.submit({
        patientId: patient.id,
        chiefComplaint: draft.complaint,
        bodyArea: draft.bodyArea,
        answers: draft.answers,
        sex: sex ?? undefined,
      });
      if (c.status !== "referred") setPatient({ ...patient, sex, freeVisitsLeft: Math.max(0, patient.freeVisitsLeft - 1) });
      else if (sex !== patient.sex) setPatient({ ...patient, sex });
      resetDraft();
      router.dismissAll();
      router.push(`/case/${c.id}`);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Something went wrong.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen
      footer={
        <>
          {error && <Banner tone="danger">{error}</Banner>}
          <Button title="Send to a doctor" busy={busy} disabled={!sex} onPress={submit} />
          <Button kind="secondary" title="Change my answers" onPress={() => router.back()} />
        </>
      }
    >
      <H1>Check your answers</H1>
      {needsSex && (
        <Card>
          <Text style={{ color: colors.muted }}>Sex assigned at birth (required, saved to your profile)</Text>
          {SEX_OPTIONS.map((o) => (
            <Choice key={o.id} label={o.label} selected={sex === o.id} onPress={() => setSex(o.id)} />
          ))}
        </Card>
      )}
      <Card>
        <Text style={{ color: colors.muted }}>What&apos;s bothering you</Text>
        <P>{draft.complaint}</P>
      </Card>
      {draft.answers.map((a) => (
        <Card key={a.question}>
          <Text style={{ color: colors.muted }}>{a.question}</Text>
          <P>{a.answer}</P>
        </Card>
      ))}
      <Banner tone="info">
        {free
          ? `This visit is free. You have ${patient.freeVisitsLeft} free visits left.`
          : "This visit is $15. (Prototype: no payment is taken.)"}
      </Banner>
      {!patient.historyComplete && (
        <Banner tone="warn">
          You haven&apos;t added your medical and prescription history yet. The doctor can still advise you, but
          can&apos;t prescribe until it&apos;s on file.
        </Banner>
      )}
      {!patient.historyComplete && (
        <Button kind="secondary" title="Add my health history now" onPress={() => router.push("/history")} />
      )}
    </Screen>
  );
}
