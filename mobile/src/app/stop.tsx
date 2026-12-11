import { router, useLocalSearchParams } from "expo-router";
import { Linking, Text, View } from "react-native";
import { Banner, Button, H1, P, Screen, colors } from "../lib/ui";

function Icon({ glyph, bg }: { glyph: string; bg: string }) {
  return (
    <View style={{ width: 72, height: 72, borderRadius: 36, backgroundColor: bg, alignItems: "center", justifyContent: "center" }}>
      <Text style={{ color: "#fff", fontSize: 34, fontWeight: "900" }}>{glyph}</Text>
    </View>
  );
}

// Shown when a fixed rule stops the visit. No AI, no waiting for a doctor.
export default function Stop() {
  const { kind } = useLocalSearchParams<{ kind: "emergency" | "crisis" | "injury" }>();
  const back = <Button kind="ghost" title="Back to my visits" onPress={() => router.replace("/home")} />;

  if (kind === "injury") {
    return (
      <Screen
        narrow
        footer={
          <>
            <Button kind="danger" title="Call 911" onPress={() => Linking.openURL("tel:911")} />
            {back}
          </>
        }
      >
        <View style={{ alignItems: "center", gap: 14, paddingTop: 24 }}>
          <Icon glyph="!" bg={colors.amber} />
          <H1>Please get seen in person</H1>
          <P muted>Falls and bone, joint or muscle injuries need a hands-on exam, so we can&apos;t treat them in the app.</P>
        </View>
        <Banner tone="warn">
          Go to urgent care or your doctor today. If you can&apos;t move or put weight on it, the pain is severe, or you hit your
          head, go to the ER or call 911.
        </Banner>
      </Screen>
    );
  }

  const crisis = kind === "crisis";
  return (
    <Screen
      narrow
      footer={
        <>
          {crisis && <Button kind="danger" title="Call or text 988" onPress={() => Linking.openURL("tel:988")} />}
          <Button kind={crisis ? "secondary" : "danger"} title="Call 911" onPress={() => Linking.openURL("tel:911")} />
          {back}
        </>
      }
    >
      <View style={{ alignItems: "center", gap: 14, paddingTop: 24 }}>
        <Icon glyph={crisis ? "♥" : "!"} bg={crisis ? colors.purple : colors.red} />
        <H1>{crisis ? "Please reach out now" : "Call 911 now"}</H1>
      </View>
      <Banner tone={crisis ? "neuro" : "danger"}>
        {crisis
          ? "You don't have to go through this alone. Call or text 988 to reach the Suicide and Crisis Lifeline any time. If you are in danger right now, call 911."
          : "What you described may be an emergency. Call 911 or go to the nearest emergency room now. Don't wait for an answer in this app."}
      </Banner>
    </Screen>
  );
}
