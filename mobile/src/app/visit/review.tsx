import { router } from "expo-router";
import { useState } from "react";
import { Text } from "react-native";
import { api, ApiError } from "../../lib/api";
import { Banner, Button, Card, H1, P, Screen, colors } from "../../lib/ui";
import { useVisit } from "../../lib/visit";

export default function Review() {
  const { patient, setPatient, draft, resetDraft } = useVisit();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (!patient) return null;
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
      });
      if (c.status !== "referred") setPatient({ ...patient, freeVisitsLeft: Math.max(0, patient.freeVisitsLeft - 1) });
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
          <Button title="Send to a doctor" busy={busy} onPress={submit} />
          <Button kind="secondary" title="Change my answers" onPress={() => router.back()} />
        </>
      }
    >
      <H1>Check your answers</H1>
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
    </Screen>
  );
}
