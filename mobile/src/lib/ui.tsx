import type { ReactNode } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View, type ViewStyle } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

// On iPad and desktop, keep text and buttons at a comfortable reading width instead of stretching.
const MAX_WIDTH = 640;

export const colors = {
  bg: "#f6f7f9",
  card: "#ffffff",
  ink: "#16191d",
  muted: "#5d6670",
  line: "#e2e5e9",
  accent: "#1f6feb",
  red: "#cf222e",
  redBg: "#ffebe9",
  purple: "#8250df",
  purpleBg: "#f3ecfd",
  green: "#1a7f37",
  greenBg: "#dafbe1",
  amberBg: "#fff8c5",
};

/**
 * A scrolling screen. `footer` stays pinned at the bottom, within thumb reach, for the main action.
 * contentInsetAdjustmentBehavior keeps content out from under the iOS navigation bar.
 */
export function Screen({ children, footer }: { children: ReactNode; footer?: ReactNode }) {
  const insets = useSafeAreaInsets();
  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScrollView
        style={{ flex: 1 }}
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={{ padding: 20, gap: 14, paddingBottom: 32, width: "100%", maxWidth: MAX_WIDTH, alignSelf: "center" }}
        keyboardShouldPersistTaps="handled"
      >
        {children}
      </ScrollView>
      {footer && (
        <View
          style={{
            paddingHorizontal: 20,
            paddingTop: 12,
            alignItems: "center",
            paddingBottom: Math.max(insets.bottom, 16),
            gap: 10,
            backgroundColor: colors.card,
            borderTopWidth: 1,
            borderTopColor: colors.line,
          }}
        >
          <View style={{ width: "100%", maxWidth: MAX_WIDTH, gap: 10 }}>{footer}</View>
        </View>
      )}
    </View>
  );
}

export function Card({ children, style }: { children: ReactNode; style?: ViewStyle }) {
  return <View style={[s.card, style]}>{children}</View>;
}

export function H1({ children }: { children: ReactNode }) {
  return <Text style={s.h1}>{children}</Text>;
}

export function P({ children, muted }: { children: ReactNode; muted?: boolean }) {
  return <Text style={[s.p, muted && { color: colors.muted }]}>{children}</Text>;
}

export function Button({
  title,
  onPress,
  kind = "primary",
  disabled,
  busy,
}: {
  title: string;
  onPress: () => void;
  kind?: "primary" | "secondary" | "danger";
  disabled?: boolean;
  busy?: boolean;
}) {
  const bg = kind === "primary" ? colors.accent : kind === "danger" ? colors.red : colors.card;
  const fg = kind === "secondary" ? colors.ink : "#fff";
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      disabled={disabled || busy}
      style={({ pressed }) => [
        s.btn,
        { backgroundColor: bg, opacity: disabled ? 0.45 : pressed ? 0.8 : 1 },
        kind === "secondary" && { borderWidth: 1, borderColor: colors.line },
      ]}
    >
      {busy ? <ActivityIndicator color={fg} /> : <Text style={[s.btnText, { color: fg }]}>{title}</Text>}
    </Pressable>
  );
}

export function Choice({ label, selected, onPress }: { label: string; selected: boolean; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityState={{ checked: selected }}
      onPress={onPress}
      style={[s.choice, selected && { borderColor: colors.accent, backgroundColor: "#ddf4ff" }]}
    >
      <Text style={{ fontSize: 16, color: colors.ink }}>
        {selected ? "☑ " : "☐ "}
        {label}
      </Text>
    </Pressable>
  );
}

export function Banner({ children, tone }: { children: ReactNode; tone: "info" | "danger" | "neuro" | "ok" | "warn" }) {
  const bg = {
    info: "#ddf4ff",
    danger: colors.redBg,
    neuro: colors.purpleBg,
    ok: colors.greenBg,
    warn: colors.amberBg,
  }[tone];
  return (
    <View style={{ backgroundColor: bg, borderRadius: 10, padding: 12 }}>
      <Text style={{ fontSize: 15, color: colors.ink, lineHeight: 21 }}>{children}</Text>
    </View>
  );
}

export const s = StyleSheet.create({
  card: {
    backgroundColor: colors.card,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.line,
    padding: 16,
    gap: 8,
  },
  h1: { fontSize: 24, fontWeight: "700", color: colors.ink },
  p: { fontSize: 16, color: colors.ink, lineHeight: 23 },
  label: { fontSize: 13, color: colors.muted, textTransform: "uppercase", letterSpacing: 0.5 },
  input: {
    backgroundColor: "#fff",
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 10,
    padding: 12,
    fontSize: 16,
    minHeight: 48,
  },
  btn: { borderRadius: 10, paddingVertical: 14, alignItems: "center" },
  btnText: { fontSize: 17, fontWeight: "600" },
  choice: { borderWidth: 1, borderColor: colors.line, backgroundColor: "#fff", borderRadius: 10, padding: 14 },
});
