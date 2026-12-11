import { router, useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { Pressable, Text, View } from "react-native";
import { api, type PatientCase } from "../lib/api";
import { statusLabel } from "../lib/status";
import { Banner, Button, Card, H1, P, Screen, colors } from "../lib/ui";
import { useVisit } from "../lib/visit";

export default function Home() {
  const { patient, resetDraft } = useVisit();
  const [cases, setCases] = useState<PatientCase[]>([]);
  const [error, setError] = useState<string | null>(null);

  useFocusEffect(
    useCallback(() => {
      if (!patient) return;
      api
        .casesFor(patient.id)
        .then((c) => {
          setCases(c);
          setError(null);
        })
        .catch((e: Error) => setError(e.message));
    }, [patient]),
  );

  if (!patient) {
    router.replace("/");
    return null;
  }

  return (
    <Screen
      footer={
        <Button
          title="Start a new visit"
          onPress={() => {
            resetDraft();
            router.push("/visit/emergency");
          }}
        />
      }
    >
      <H1>Hi, {patient.name.split(" ")[0]}</H1>
      <P muted>
        {patient.freeVisitsLeft > 0
          ? `${patient.freeVisitsLeft} free visits left, then $15 per visit.`
          : "Visits are $15 each."}
      </P>
      {error && <Banner tone="danger">{error}</Banner>}
      {cases.length === 0 && !error && <P muted>No visits yet.</P>}
      {cases.map((c) => (
        <Pressable key={c.id} onPress={() => router.push(`/case/${c.id}`)}>
          <Card>
            <Text style={{ fontSize: 16, fontWeight: "600", color: colors.ink }}>{c.chiefComplaint}</Text>
            <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
              <Text style={{ color: c.status === "needs_info" ? colors.red : colors.muted }}>{statusLabel(c)}</Text>
              <Text style={{ color: colors.muted }}>{new Date(c.createdAt).toLocaleDateString()}</Text>
            </View>
          </Card>
        </Pressable>
      ))}
      {!patient.historyComplete && (
        <Banner tone="warn">Add your health history so your doctor can prescribe medicine if you need it.</Banner>
      )}
      <Button
        kind="secondary"
        title={patient.historyComplete ? "My health history" : "Add my health history"}
        onPress={() => router.push("/history")}
      />
      <Button kind="secondary" title="Switch test patient" onPress={() => router.replace("/")} />
    </Screen>
  );
}
