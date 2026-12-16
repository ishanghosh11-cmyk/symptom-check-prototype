import { router } from "expo-router";
import { Linking, Text, View } from "react-native";
import { Banner, Button, H1, P, Screen, colors } from "../lib/ui";

// Adults only (18+) at launch. Texas SB 1188 gives a parent full access to a minor's records, which the app
// doesn't support yet, so younger patients are pointed elsewhere before any intake question.
export default function NotEligible() {
  return (
    <Screen
      narrow
      footer={
        <>
          <Button kind="danger" title="Call 911" onPress={() => Linking.openURL("tel:911")} />
          <Button kind="ghost" title="Back" onPress={() => router.replace("/home")} />
        </>
      }
    >
      <View style={{ alignItems: "center", gap: 14, paddingTop: 24 }}>
        <View style={{ width: 72, height: 72, borderRadius: 36, backgroundColor: colors.amber, alignItems: "center", justifyContent: "center" }}>
          <Text style={{ color: "#fff", fontSize: 30, fontWeight: "900" }}>18+</Text>
        </View>
        <H1>Symptom Check is for adults</H1>
        <P muted>You need to be 18 or older to start a visit. Please see a pediatrician, your family doctor or an urgent care clinic.</P>
      </View>
      <Banner tone="danger">If you might be having an emergency, call 911. For a mental health crisis, call or text 988.</Banner>
    </Screen>
  );
}
