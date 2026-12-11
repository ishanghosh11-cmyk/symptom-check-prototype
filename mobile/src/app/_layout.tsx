import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { UpdateWatcher } from "../lib/notify";
import { VisitProvider } from "../lib/visit";

export default function RootLayout() {
  return (
    <VisitProvider>
      <StatusBar style="dark" />
      <Stack screenOptions={{ headerBackButtonDisplayMode: "minimal" }}>
        <Stack.Screen name="index" options={{ title: "Welcome" }} />
        <Stack.Screen name="home" options={{ title: "My visits", headerBackVisible: false }} />
        <Stack.Screen name="visit/emergency" options={{ title: "Safety check" }} />
        <Stack.Screen name="visit/complaint" options={{ title: "What's wrong?" }} />
        <Stack.Screen name="visit/questions" options={{ title: "A few questions" }} />
        <Stack.Screen name="visit/review" options={{ title: "Review" }} />
        <Stack.Screen name="stop" options={{ title: "", headerBackVisible: false, gestureEnabled: false }} />
        <Stack.Screen name="case/[id]" options={{ title: "Visit" }} />
        <Stack.Screen name="history" options={{ title: "Health history" }} />
      </Stack>
      <UpdateWatcher />
    </VisitProvider>
  );
}
