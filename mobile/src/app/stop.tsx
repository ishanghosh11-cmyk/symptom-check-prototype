import { router, useLocalSearchParams } from "expo-router";
import { Linking } from "react-native";
import { Banner, Button, H1, P, Screen } from "../lib/ui";

// Shown when a fixed rule stops the visit. No AI, no waiting for a doctor.
export default function Stop() {
  const { kind } = useLocalSearchParams<{ kind: "emergency" | "crisis" | "injury" }>();

  if (kind === "injury") {
    return (
      <Screen>
        <H1>Please get seen in person</H1>
        <P>Falls and bone, joint or muscle injuries need a hands-on exam, so we can&apos;t treat them in the app.</P>
        <Banner tone="warn">Go to urgent care or your doctor today. If you can&apos;t move or put weight on it, the pain is severe, or you hit your head, go to the ER or call 911.</Banner>
        <Button kind="danger" title="Call 911" onPress={() => Linking.openURL("tel:911")} />
        <Button kind="secondary" title="Back to my visits" onPress={() => router.replace("/home")} />
      </Screen>
    );
  }

  const crisis = kind === "crisis";
  return (
    <Screen>
      <H1>{crisis ? "Please reach out now" : "Call 911 now"}</H1>
      <Banner tone="danger">
        {crisis
          ? "You don't have to go through this alone. Call or text 988 to reach the Suicide and Crisis Lifeline any time. If you are in danger right now, call 911."
          : "What you described may be an emergency. Call 911 or go to the nearest emergency room now. Don't wait for an answer in this app."}
      </Banner>
      {crisis && <Button kind="danger" title="Call or text 988" onPress={() => Linking.openURL("tel:988")} />}
      <Button kind={crisis ? "secondary" : "danger"} title="Call 911" onPress={() => Linking.openURL("tel:911")} />
      <Button kind="secondary" title="Back to my visits" onPress={() => router.replace("/home")} />
    </Screen>
  );
}
