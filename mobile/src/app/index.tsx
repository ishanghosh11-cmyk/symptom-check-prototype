import { router } from "expo-router";
import { useState } from "react";
import { Pressable, Text, View } from "react-native";
import { api, ApiError } from "../lib/api";
import { LEGAL_DOCS, LEGAL_VERSION } from "../lib/legal";
import { askNotificationPermission } from "../lib/notify";
import { Avatar, Banner, Button, Card, Choice, Eyebrow, Field, Grid, H1, P, PressableCard, SectionTitle, Screen, colors, initials, useLayout } from "../lib/ui";
import { useVisit } from "../lib/visit";

const STEPS = [
  { n: "1", title: "Tell us your symptoms", body: "A few quick questions, in your own words." },
  { n: "2", title: "A Texas doctor reviews", body: "Every answer is checked and signed by a licensed doctor." },
  { n: "3", title: "Get your plan", body: "Advice, prescriptions or lab work, with follow-up questions open." },
];

export default function Welcome() {
  const { saved, signIn, switchTo, forget, consented: consent, setConsented: setConsent } = useVisit();
  const { wide } = useLayout();
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const enter = (patientId: string) => {
    // Record on the server what this patient agreed to, with the version and time. Sending a visit checks it too.
    void api.acceptTerms(patientId, LEGAL_VERSION).catch(() => undefined);
    void askNotificationPermission(patientId); // so we can tell them the moment the doctor replies
    router.replace("/home");
  };

  const submit = async () => {
    if (!consent) return;
    setBusy(true);
    setError(null);
    try {
      const p = await signIn(code);
      setCode("");
      enter(p.id);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Something went wrong. Try again.");
    } finally {
      setBusy(false);
    }
  };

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
        <Banner tone="ok">You agreed to the terms, telehealth consent, AI notice and Privacy Policy. Sign in below.</Banner>
      ) : (
        <Card>
          <SectionTitle>Before your first visit</SectionTitle>
          {LEGAL_DOCS.map((d) => (
            <View key={d.id} style={{ gap: 2 }}>
              <Text style={{ fontSize: 15, fontWeight: "700", color: colors.ink }}>{d.title}</Text>
              <P muted small>{d.short}</P>
            </View>
          ))}
          <Choice
            label="I am 18 or older. I agree to the Terms of Use and Telehealth Consent. I understand an AI tool helps the doctor, and a licensed Texas doctor reviews and decides everything. I have read the Privacy Policy."
            selected={consent}
            onPress={() => setConsent(true)}
          />
        </Card>
      )}
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 18 }}>
        <Pressable accessibilityRole="link" onPress={() => router.push("/terms")} hitSlop={8}>
          <Text style={{ color: colors.accent, fontWeight: "600", fontSize: 15 }}>Read the terms and consent ›</Text>
        </Pressable>
        <Pressable accessibilityRole="link" onPress={() => router.push("/privacy")} hitSlop={8}>
          <Text style={{ color: colors.accent, fontWeight: "600", fontSize: 15 }}>Read the Privacy Policy ›</Text>
        </Pressable>
      </View>

      <Banner tone="warn">Prototype: made-up patients only. Do not enter real health information.</Banner>

      {saved.length > 0 && (
        <>
          <SectionTitle>Signed in on this phone</SectionTitle>
          <Grid columns={2}>
            {saved.map(({ patient: p }) => (
              <PressableCard
                key={p.id}
                style={{ flexDirection: "row", alignItems: "center", gap: 14, opacity: consent ? 1 : 0.45 }}
                onPress={() => {
                  if (!consent || !switchTo(p.id)) return;
                  enter(p.id);
                }}
              >
                <Avatar text={initials(p.name)} />
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={{ fontSize: 16, fontWeight: "700", color: colors.ink }}>{p.name}</Text>
                  {p.testScenario && <P muted small>{p.testScenario}</P>}
                </View>
                <Pressable accessibilityRole="button" accessibilityLabel={`Sign ${p.name} out of this phone`} onPress={() => forget(p.id)} hitSlop={10}>
                  <Text style={{ color: colors.muted, fontSize: 14 }}>Sign out</Text>
                </Pressable>
              </PressableCard>
            ))}
          </Grid>
        </>
      )}

      <SectionTitle>{saved.length > 0 ? "Sign in as another patient" : "Sign in"}</SectionTitle>
      <Card style={{ gap: 12 }}>
        <Field
          label="Your private patient code"
          hint="Your doctor's office gives you this code. It looks like K7QX-3MPA."
          value={code}
          onChangeText={setCode}
          placeholder="XXXX-XXXX"
          autoCapitalize="characters"
          autoCorrect={false}
          autoComplete="off"
          returnKeyType="go"
          onSubmitEditing={() => void submit()}
        />
        {error && <Banner tone="danger">{error}</Banner>}
        <Button title="Sign in" busy={busy} disabled={!consent || code.replace(/[^a-z0-9]/gi, "").length < 8} onPress={() => void submit()} />
      </Card>
      {!consent && <P muted small>Tick the box above to continue.</P>}
    </Screen>
  );
}
