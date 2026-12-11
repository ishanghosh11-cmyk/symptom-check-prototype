import { router } from "expo-router";
import { useEffect, useState } from "react";
import { ActivityIndicator } from "react-native";
import { api, ApiError, type TestPatient } from "../lib/api";
import { Banner, Button, Card, Choice, H1, P, Screen } from "../lib/ui";
import { askNotificationPermission } from "../lib/notify";
import { useVisit } from "../lib/visit";

export default function Welcome() {
  const { setPatient } = useVisit();
  const [consent, setConsent] = useState(false);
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
      <H1>Feel sick? Get a doctor&apos;s answer.</H1>
      <P>Tell us your symptoms. A licensed Texas doctor reviews every visit before you get an answer. The first 5 visits are free, then $15 each.</P>
      <Banner tone="danger">This app is not for emergencies. If you think you are having an emergency, call 911. For a mental health crisis, call or text 988.</Banner>
      <Banner tone="warn">Prototype: use a made-up test patient below. Do not enter real health information.</Banner>
      <Card>
        <Choice
          label="I understand a doctor reviews my visit, AI helps organize my answers, and this is not for emergencies."
          selected={consent}
          onPress={() => setConsent(!consent)}
        />
      </Card>
      <P muted>Continue as a test patient:</P>
      {error && <Banner tone="danger">{error}</Banner>}
      {!patients && !error && <ActivityIndicator />}
      {patients?.map((p) => (
        <Button
          key={p.id}
          kind="secondary"
          disabled={!consent}
          title={`${p.name}${p.testScenario ? ` · ${p.testScenario}` : ""}`}
          onPress={() => {
            setPatient(p);
            void askNotificationPermission(p.id); // so we can tell them the moment the doctor replies
            router.replace("/home");
          }}
        />
      ))}
    </Screen>
  );
}
