import { router } from "expo-router";
import { useEffect, useState } from "react";
import { ActivityIndicator, Pressable, Text, View } from "react-native";
import { api, ApiError, type TestPatient } from "../lib/api";
import { askNotificationPermission } from "../lib/notify";
import { Avatar, Banner, Card, Choice, Eyebrow, Grid, H1, P, PressableCard, SectionTitle, Screen, colors, initials, useLayout } from "../lib/ui";
import { useVisit } from "../lib/visit";

const STEPS = [
  { n: "1", title: "Tell us your symptoms", body: "A few quick questions, in your own words." },
  { n: "2", title: "A Texas doctor reviews", body: "Every answer is checked and signed by a licensed doctor." },
  { n: "3", title: "Get your plan", body: "Advice, prescriptions or lab work, with follow-up questions open." },
];

export default function Welcome() {
  const { setPatient, consented: consent, setConsented: setConsent } = useVisit();
  const { wide } = useLayout();
  const [patients, setPatients] = useState<TestPatient[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api
      .patients()
      .then(setPatients)
      .catch((e: ApiError) => setError(e.message));
  }, []);

  return (
    <Screen>
      <View style={{ gap: 10, paddingTop: wide ? 16 : 0 }}>
        <Eyebrow>Symptom Check · Texas</Eyebrow>
        <H1>Feel sick? Get a doctor&apos;s answer, fast.</H1>
        <P muted>Your first 5 visits are free, then $15 each.</P>
      </View>

      <Grid columns={3}>
        {STEPS.map((x) => (
          <Card key={x.n} style={{ flexDirection: wide ? "column" : "row", alignItems: wide ? "flex-start" : "center", gap: 14 }}>
            <Avatar text={x.n} size={38} />
            <View style={{ flex: wide ? undefined : 1, gap: 2 }}>
              <Text style={{ fontSize: 16, fontWeight: "700", color: colors.ink }}>{x.title}</Text>
              <P muted small>{x.body}</P>
            </View>
          </Card>
        ))}
      </Grid>

      <Banner tone="danger" title="Not for emergencies">
        Call 911 for an emergency. For a mental health crisis, call or text 988.
      </Banner>

      {consent ? (
        <Banner tone="ok">You agreed to the terms and Privacy Policy. Pick a test patient below.</Banner>
      ) : (
        <Choice
          label="I understand a doctor reviews my visit, AI helps organize my answers, and this is not for emergencies. I have read the Privacy Policy."
          selected={consent}
          onPress={() => setConsent(true)}
        />
      )}
      <Pressable accessibilityRole="link" onPress={() => router.push("/privacy")} hitSlop={8} style={{ alignSelf: "flex-start" }}>
        <Text style={{ color: colors.accent, fontWeight: "600", fontSize: 15 }}>Read the Privacy Policy ›</Text>
      </Pressable>

      <SectionTitle>Choose a test patient</SectionTitle>
      <Banner tone="warn">Prototype: made-up patients only. Do not enter real health information.</Banner>
      {error && <Banner tone="danger">{error}</Banner>}
      {!patients && !error && <ActivityIndicator style={{ marginTop: 12 }} />}
      {patients && (
        <Grid columns={2}>
          {patients.map((p) => (
            <PressableCard
              key={p.id}
              style={{ flexDirection: "row", alignItems: "center", gap: 14, opacity: consent ? 1 : 0.45 }}
              onPress={() => {
                if (!consent) return;
                setPatient(p);
                void askNotificationPermission(p.id); // so we can tell them the moment the doctor replies
                router.replace("/home");
              }}
            >
              <Avatar text={initials(p.name)} />
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={{ fontSize: 16, fontWeight: "700", color: colors.ink }}>{p.name}</Text>
                {p.testScenario && <P muted small>{p.testScenario}</P>}
              </View>
              <Text style={{ color: colors.faint, fontSize: 22 }}>›</Text>
            </PressableCard>
          ))}
        </Grid>
      )}
      {patients && !consent && <P muted small>Tick the box above to continue.</P>}
    </Screen>
  );
}
