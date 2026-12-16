import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Text, View } from "react-native";
import { api, ApiError } from "../lib/api";
import { AI_DISCLOSURE_VERSION, LEGAL_DOCS, LEGAL_VERSION_LABEL } from "../lib/legal";
import { Banner, Button, Card, Header, P, Screen, colors } from "../lib/ui";
import { useVisit } from "../lib/visit";

// The AI disclosure on its own screen, before the patient's first visit (Texas SB 1188 § 183.005 and Business &
// Commerce Code § 552.051: tell the patient about AI use, in plain language, no later than the date of care).
// The server stores which version they accepted; a new version shows this screen again.
export default function AiNotice() {
  const { then } = useLocalSearchParams<{ then?: string }>();
  const { patient, setPatient } = useVisit();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const doc = LEGAL_DOCS.find((d) => d.id === "ai")!;
  if (!patient) return null;

  const accept = async () => {
    setBusy(true);
    setError(null);
    try {
      await api.acceptAiDisclosure(patient.id, AI_DISCLOSURE_VERSION);
      setPatient({ ...patient, aiDisclosureAccepted: true });
      if (then === "review") router.back();
      else router.replace("/visit/emergency");
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Something went wrong. Try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen
      narrow
      footer={
        <>
          {error && <Banner tone="danger">{error}</Banner>}
          <Button title="I understand" busy={busy} onPress={accept} />
          <Button kind="ghost" title="Not now" onPress={() => router.back()} />
        </>
      }
    >
      <Header eyebrow={`Before your visit · ${LEGAL_VERSION_LABEL}`} title={doc.title} subtitle={doc.short} />
      <Card>
        {doc.blocks.map((b, i) =>
          typeof b === "string" ? (
            <P key={i}>{b}</P>
          ) : (
            <View key={i} style={{ gap: 8 }}>
              {b.bullets.map((x) => (
                <View key={x} style={{ flexDirection: "row", gap: 10 }}>
                  <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: colors.accent, marginTop: 9 }} />
                  <Text style={{ flex: 1, fontSize: 16, lineHeight: 23, color: colors.ink }}>{x}</Text>
                </View>
              ))}
            </View>
          ),
        )}
      </Card>
      <P muted small>Tapping &quot;I understand&quot; records that you read this notice. We ask again if it changes.</P>
    </Screen>
  );
}
