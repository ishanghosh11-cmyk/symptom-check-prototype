import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { UpdateWatcher } from "../lib/notify";
import { colors } from "../lib/ui";
import { VisitProvider } from "../lib/visit";

export default function RootLayout() {
  return (
    <VisitProvider>
      <StatusBar style="dark" />
      <Stack
        screenOptions={{
          headerBackButtonDisplayMode: "minimal",
          headerShadowVisible: false,
          headerStyle: { backgroundColor: colors.bg },
          headerTintColor: colors.accent,
          headerTitleStyle: { color: colors.ink, fontWeight: "600" },
          contentStyle: { backgroundColor: colors.bg },
        }}
      >
        <Stack.Screen name="index" options={{ title: "" }} />
        <Stack.Screen name="home" options={{ title: "", headerBackVisible: false }} />
        <Stack.Screen name="visit/emergency" options={{ title: "New visit" }} />
        <Stack.Screen name="visit/complaint" options={{ title: "New visit" }} />
        <Stack.Screen name="visit/questions" options={{ title: "New visit" }} />
        <Stack.Screen name="visit/review" options={{ title: "New visit" }} />
        <Stack.Screen name="stop" options={{ title: "", headerBackVisible: false, gestureEnabled: false }} />
        <Stack.Screen name="case/[id]" options={{ title: "Visit" }} />
        <Stack.Screen name="prescriptions" options={{ title: "Prescriptions" }} />
        <Stack.Screen name="pharmacy/[caseId]" options={{ title: "Pharmacy" }} />
        <Stack.Screen name="history" options={{ title: "Health history" }} />
        <Stack.Screen name="privacy" options={{ title: "Privacy" }} />
        <Stack.Screen name="terms" options={{ title: "Terms and consent" }} />
        <Stack.Screen name="ai-notice" options={{ title: "How we use AI" }} />
        <Stack.Screen name="not-eligible" options={{ title: "", headerBackVisible: false }} />
      </Stack>
      <UpdateWatcher />
    </VisitProvider>
  );
}
