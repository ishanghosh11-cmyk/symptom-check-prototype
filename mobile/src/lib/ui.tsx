import { cloneElement, isValidElement, useEffect, useRef, useState, type ComponentRef, type ReactElement, type ReactNode } from "react";
import {
  ActivityIndicator,
  Keyboard,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions,
  type TextInputProps,
  type ViewStyle,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

/*
 * Design system for the patient app.
 * One place for color, type, spacing and the building blocks every screen uses,
 * so the look stays consistent and changes in one file.
 */

export const colors = {
  bg: "#f3f5fa",
  card: "#ffffff",
  ink: "#0f172a",
  muted: "#64748b",
  faint: "#94a3b8",
  line: "#e6eaf2",
  accent: "#2f5bff",
  accentSoft: "#eaf0ff",
  accentInk: "#1d3fd1",
  red: "#e5484d",
  redBg: "#fff0f0",
  redInk: "#b42318",
  purple: "#7c4dff",
  purpleBg: "#f3eeff",
  purpleInk: "#5b2fd6",
  green: "#12a150",
  greenBg: "#eafaf0",
  greenInk: "#0b7a3b",
  amber: "#f5a524",
  amberBg: "#fff7e6",
  amberInk: "#92590a",
};

export const radius = { sm: 10, md: 14, lg: 20, pill: 999 };

const shadow = "0px 1px 2px rgba(15, 23, 42, 0.04), 0px 6px 20px rgba(15, 23, 42, 0.06)";

/** Phone, iPad and desktop all use the same screens; these break points widen the layout. */
export function useLayout() {
  const { width } = useWindowDimensions();
  const wide = width >= 768;
  return { width, wide, gutter: wide ? 32 : 20, maxWidth: wide ? 920 : 640 };
}

/**
 * A scrolling screen. `footer` stays pinned at the bottom, within thumb reach, for the main action.
 * On wide screens the content gets a roomier, centered column.
 */
export function Screen({ children, footer, narrow }: { children: ReactNode; footer?: ReactNode; narrow?: boolean }) {
  const insets = useSafeAreaInsets();
  const { gutter, maxWidth } = useLayout();
  const width = narrow ? Math.min(maxWidth, 640) : maxWidth;
  const keyboard = useKeyboardHeight();
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const scrollY = useRef(0);

  // When the keyboard opens, scroll the box being typed in so it sits just above the keyboard.
  useEffect(() => {
    if (Platform.OS === "web" || keyboard === 0) return;
    const t = setTimeout(() => {
      const input = TextInput.State.currentlyFocusedInput();
      const view = scroll.current;
      if (!input || !view) return;
      input.measureInWindow((_x, y, _w, h) => {
        view.measureInWindow((_sx: number, sy: number, _sw: number, sh: number) => {
          const visibleBottom = sy + sh - 16;
          if (y + h > visibleBottom) view.scrollTo({ y: scrollY.current + (y + h - visibleBottom), animated: true });
        });
      });
    }, 60);
    return () => clearTimeout(t);
  }, [keyboard]);

  return (
    // On iPhone the keyboard slides over the screen, so leave room for it at the bottom.
    <View style={{ flex: 1, backgroundColor: colors.bg, paddingBottom: Platform.OS === "ios" ? keyboard : 0 }}>
      <ScrollView
        ref={scroll}
        onScroll={(e) => {
          scrollY.current = e.nativeEvent.contentOffset.y;
        }}
        scrollEventThrottle={32}
        style={{ flex: 1 }}
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={{ padding: gutter, gap: 16, paddingBottom: 40, width: "100%", maxWidth: width, alignSelf: "center" }}
        keyboardShouldPersistTaps="handled"
      >
        {children}
      </ScrollView>
      {footer && (
        <View
          style={{
            paddingHorizontal: gutter,
            paddingTop: 12,
            alignItems: "center",
            paddingBottom: keyboard > 0 ? 12 : Math.max(insets.bottom, 16),
            backgroundColor: "rgba(255,255,255,0.96)",
            borderTopWidth: StyleSheet.hairlineWidth,
            borderTopColor: colors.line,
          }}
        >
          <View style={{ width: "100%", maxWidth: Math.min(width, 640), gap: 10 }}>{footer}</View>
        </View>
      )}
    </View>
  );
}

/** How tall the on-screen keyboard is right now (0 when it's closed). */
function useKeyboardHeight(): number {
  const [height, setHeight] = useState(0);
  useEffect(() => {
    if (Platform.OS === "web") return;
    const showEvent = Platform.OS === "ios" ? "keyboardWillShow" : "keyboardDidShow";
    const hideEvent = Platform.OS === "ios" ? "keyboardWillHide" : "keyboardDidHide";
    const show = Keyboard.addListener(showEvent, (e) => setHeight(e.endCoordinates.height));
    const hide = Keyboard.addListener(hideEvent, () => setHeight(0));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);
  return height;
}

/** Lays children out in 1 column on phones and `columns` columns on iPad and desktop. */
export function Grid({ children, columns = 2 }: { children: ReactNode[]; columns?: number }) {
  const { wide } = useLayout();
  const cols = wide ? columns : 1;
  if (cols === 1) return <View style={{ gap: 12 }}>{children}</View>;
  // Build rows so every cell is the same width, even when the last row is not full.
  const rows: ReactNode[][] = [];
  children.forEach((child, i) => {
    if (i % cols === 0) rows.push([]);
    rows[rows.length - 1].push(child);
  });
  return (
    <View style={{ gap: 12 }}>
      {rows.map((row, r) => (
        <View key={r} style={{ flexDirection: "row", gap: 12, alignItems: "stretch" }}>
          {Array.from({ length: cols }, (_, i) => (
            <View key={i} style={{ flex: 1 }}>
              {stretch(row[i])}
            </View>
          ))}
        </View>
      ))}
    </View>
  );
}

// Let a card in a grid cell fill the cell, so cards in a row line up.
function stretch(child: ReactNode) {
  if (!isValidElement(child)) return child ?? null;
  const el = child as ReactElement<{ style?: ViewStyle }>;
  return cloneElement(el, { style: [{ flex: 1 }, el.props.style] as unknown as ViewStyle });
}

export function Card({ children, style, tone }: { children: ReactNode; style?: ViewStyle; tone?: Tone }) {
  return <View style={[s.card, tone && { backgroundColor: TONES[tone].bg, boxShadow: "none" }, style]}>{children}</View>;
}

/** A card you can tap, with a gentle press effect. */
export function PressableCard({ children, onPress, style }: { children: ReactNode; onPress: () => void; style?: ViewStyle }) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [s.card, pressed && { transform: [{ scale: 0.985 }], opacity: 0.92 }, style]}
    >
      {children}
    </Pressable>
  );
}

export function Eyebrow({ children, color }: { children: ReactNode; color?: string }) {
  return <Text style={[s.eyebrow, color ? { color } : null]}>{children}</Text>;
}

export function H1({ children }: { children: ReactNode }) {
  const { wide } = useLayout();
  return <Text style={[s.h1, wide && { fontSize: 34, lineHeight: 40 }]}>{children}</Text>;
}

export function H2({ children }: { children: ReactNode }) {
  return <Text style={s.h2}>{children}</Text>;
}

export function P({ children, muted, small }: { children: ReactNode; muted?: boolean; small?: boolean }) {
  return <Text style={[s.p, muted && { color: colors.muted }, small && { fontSize: 14, lineHeight: 20 }]}>{children}</Text>;
}

/** Small uppercase heading above a group of cards. */
export function SectionTitle({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: 8 }}>
      <Text style={s.section}>{children}</Text>
      {action}
    </View>
  );
}

/** Title + subtitle block at the top of a screen. */
export function Header({ eyebrow, title, subtitle }: { eyebrow?: string; title: string; subtitle?: string }) {
  return (
    <View style={{ gap: 6, marginBottom: 4 }}>
      {eyebrow && <Eyebrow>{eyebrow}</Eyebrow>}
      <H1>{title}</H1>
      {subtitle && <P muted>{subtitle}</P>}
    </View>
  );
}

export function Button({
  title,
  onPress,
  kind = "primary",
  disabled,
  busy,
  icon,
}: {
  title: string;
  onPress: () => void;
  kind?: "primary" | "secondary" | "ghost" | "danger";
  disabled?: boolean;
  busy?: boolean;
  icon?: string;
}) {
  const bg = { primary: colors.accent, danger: colors.red, secondary: colors.accentSoft, ghost: "transparent" }[kind];
  const fg = { primary: "#fff", danger: "#fff", secondary: colors.accentInk, ghost: colors.muted }[kind];
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: !!(disabled || busy), busy: !!busy }}
      onPress={onPress}
      disabled={disabled || busy}
      style={({ pressed }) => [
        s.btn,
        { backgroundColor: bg },
        kind === "ghost" && { minHeight: 44 },
        disabled && { opacity: 0.4 },
        pressed && { opacity: 0.85, transform: [{ scale: 0.98 }] },
      ]}
    >
      {busy ? (
        <ActivityIndicator color={fg} />
      ) : (
        <Text style={[s.btnText, { color: fg }, kind === "ghost" && { fontSize: 16, fontWeight: "500" }]}>
          {icon ? `${icon}  ` : ""}
          {title}
        </Text>
      )}
    </Pressable>
  );
}

/** A selectable row. `radio` shows a round marker for one-of-many choices. */
export function Choice({
  label,
  selected,
  onPress,
  radio,
  hint,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
  radio?: boolean;
  hint?: string;
}) {
  return (
    <Pressable
      accessibilityRole={radio ? "radio" : "checkbox"}
      accessibilityState={{ checked: selected }}
      onPress={onPress}
      style={({ pressed }) => [
        s.choice,
        selected && { borderColor: colors.accent, backgroundColor: colors.accentSoft },
        pressed && { opacity: 0.85 },
      ]}
    >
      <View
        style={[
          s.mark,
          radio && { borderRadius: radius.pill },
          selected && { backgroundColor: colors.accent, borderColor: colors.accent },
        ]}
      >
        {selected && (radio ? <View style={s.radioDot} /> : <Text style={s.tick}>✓</Text>)}
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={{ fontSize: 16, lineHeight: 22, color: colors.ink, fontWeight: selected ? "600" : "400" }}>{label}</Text>
        {hint && <Text style={{ fontSize: 13, color: colors.muted }}>{hint}</Text>}
      </View>
    </Pressable>
  );
}

/** Side-by-side pill options, for short one-of-many answers like Yes / No. */
export function Segmented<T extends string | boolean>({
  options,
  value,
  onChange,
}: {
  options: { value: T; label: string }[];
  value: T | null;
  onChange: (v: T) => void;
}) {
  return (
    <View style={s.segment}>
      {options.map((o) => {
        const on = o.value === value;
        return (
          <Pressable
            key={String(o.value)}
            accessibilityRole="radio"
            accessibilityState={{ checked: on }}
            onPress={() => onChange(o.value)}
            style={[s.segmentItem, on && { backgroundColor: colors.card, boxShadow: shadow }]}
          >
            <Text style={{ fontSize: 16, fontWeight: on ? "700" : "500", color: on ? colors.accentInk : colors.muted }}>{o.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export type Tone = "info" | "danger" | "neuro" | "ok" | "warn" | "neutral";

const TONES: Record<Tone, { bg: string; fg: string; dot: string; icon: string }> = {
  info: { bg: colors.accentSoft, fg: colors.accentInk, dot: colors.accent, icon: "ℹ︎" },
  danger: { bg: colors.redBg, fg: colors.redInk, dot: colors.red, icon: "!" },
  neuro: { bg: colors.purpleBg, fg: colors.purpleInk, dot: colors.purple, icon: "!" },
  ok: { bg: colors.greenBg, fg: colors.greenInk, dot: colors.green, icon: "✓" },
  warn: { bg: colors.amberBg, fg: colors.amberInk, dot: colors.amber, icon: "!" },
  neutral: { bg: "#eef1f6", fg: colors.muted, dot: colors.faint, icon: "•" },
};

export function Banner({ children, tone, title }: { children: ReactNode; tone: Tone; title?: string }) {
  const t = TONES[tone];
  return (
    <View style={{ backgroundColor: t.bg, borderRadius: radius.md, padding: 14, flexDirection: "row", gap: 12 }}>
      <View style={[s.bannerIcon, { backgroundColor: t.dot }]}>
        <Text style={{ color: "#fff", fontWeight: "800", fontSize: 13 }}>{t.icon}</Text>
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        {title && <Text style={{ fontSize: 15, fontWeight: "700", color: t.fg }}>{title}</Text>}
        <Text style={{ fontSize: 15, color: title ? colors.ink : t.fg, lineHeight: 21 }}>{children}</Text>
      </View>
    </View>
  );
}

/** A small colored status label, e.g. "Answer ready". */
export function Pill({ label, tone = "neutral" }: { label: string; tone?: Tone }) {
  const t = TONES[tone];
  return (
    <View style={[s.pill, { backgroundColor: t.bg }]}>
      <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: t.dot }} />
      <Text style={{ fontSize: 13, fontWeight: "600", color: t.fg }}>{label}</Text>
    </View>
  );
}

/** Round badge with initials or a glyph. */
export function Avatar({ text, size = 44, tone = "info" }: { text: string; size?: number; tone?: Tone }) {
  const t = TONES[tone];
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: t.bg, alignItems: "center", justifyContent: "center" }}>
      <Text style={{ color: t.fg, fontWeight: "700", fontSize: size * 0.36 }}>{text}</Text>
    </View>
  );
}

export const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join("");

/** A tappable row inside a card: leading badge, title, subtitle, chevron. */
export function Row({
  title,
  subtitle,
  leading,
  trailing,
  onPress,
}: {
  title: string;
  subtitle?: string;
  leading?: ReactNode;
  trailing?: ReactNode;
  onPress?: () => void;
}) {
  const body = (
    <>
      {leading}
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={{ fontSize: 16, fontWeight: "600", color: colors.ink }}>{title}</Text>
        {subtitle && <Text style={{ fontSize: 14, color: colors.muted, lineHeight: 19 }}>{subtitle}</Text>}
      </View>
      {trailing}
      {onPress && <Text style={{ color: colors.faint, fontSize: 22, marginLeft: 4 }}>›</Text>}
    </>
  );
  if (!onPress) return <View style={s.row}>{body}</View>;
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [s.row, pressed && { opacity: 0.6 }]}>
      {body}
    </Pressable>
  );
}

/** Thin progress bar for multi-step flows. */
export function Progress({ step, total, label }: { step: number; total: number; label?: string }) {
  return (
    <View style={{ gap: 8 }}>
      <View style={{ flexDirection: "row", gap: 6 }}>
        {Array.from({ length: total }, (_, i) => (
          <View key={i} style={{ flex: 1, height: 5, borderRadius: 3, backgroundColor: i < step ? colors.accent : colors.line }} />
        ))}
      </View>
      {label && <Eyebrow>{label}</Eyebrow>}
    </View>
  );
}

/** Labeled text box with a visible focus state. */
export function Field({ label, hint, style, multiline, ...props }: TextInputProps & { label?: string; hint?: string }) {
  const [focused, setFocused] = useState(false);
  return (
    <View style={{ gap: 6 }}>
      {label && <Text style={s.fieldLabel}>{label}</Text>}
      <TextInput
        placeholderTextColor={colors.faint}
        {...props}
        multiline={multiline}
        onFocus={(e) => {
          setFocused(true);
          props.onFocus?.(e);
        }}
        onBlur={(e) => {
          setFocused(false);
          props.onBlur?.(e);
        }}
        style={[
          s.input,
          multiline && { minHeight: 96, textAlignVertical: "top", paddingTop: 14 },
          focused && { borderColor: colors.accent, backgroundColor: "#fff", boxShadow: `0px 0px 0px 3px ${colors.accentSoft}` },
          style,
        ]}
      />
      {hint && <Text style={{ fontSize: 13, color: colors.muted }}>{hint}</Text>}
    </View>
  );
}

export function Divider() {
  return <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: colors.line, marginVertical: 4 }} />;
}

export const s = StyleSheet.create({
  card: {
    backgroundColor: colors.card,
    borderRadius: radius.lg,
    padding: 18,
    gap: 10,
    boxShadow: shadow,
  },
  eyebrow: { fontSize: 13, fontWeight: "700", color: colors.accent, letterSpacing: 0.6, textTransform: "uppercase" },
  h1: { fontSize: 28, lineHeight: 34, fontWeight: "800", color: colors.ink, letterSpacing: -0.5 },
  h2: { fontSize: 19, lineHeight: 25, fontWeight: "700", color: colors.ink, letterSpacing: -0.2 },
  p: { fontSize: 16, color: colors.ink, lineHeight: 23 },
  section: { fontSize: 13, fontWeight: "700", color: colors.muted, letterSpacing: 0.6, textTransform: "uppercase" },
  label: { fontSize: 13, color: colors.muted, fontWeight: "600" },
  fieldLabel: { fontSize: 14, fontWeight: "600", color: colors.ink },
  input: {
    backgroundColor: "#f8fafc",
    borderWidth: 1.5,
    borderColor: colors.line,
    borderRadius: radius.md,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 16,
    color: colors.ink,
    minHeight: 50,
  },
  btn: { borderRadius: radius.md, minHeight: 54, paddingHorizontal: 18, alignItems: "center", justifyContent: "center" },
  btnText: { fontSize: 17, fontWeight: "700", letterSpacing: -0.1 },
  choice: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    borderWidth: 1.5,
    borderColor: colors.line,
    backgroundColor: colors.card,
    borderRadius: radius.md,
    paddingHorizontal: 14,
    paddingVertical: 14,
  },
  mark: {
    width: 24,
    height: 24,
    borderRadius: 7,
    borderWidth: 2,
    borderColor: "#cbd3e1",
    alignItems: "center",
    justifyContent: "center",
  },
  tick: { color: "#fff", fontSize: 14, fontWeight: "900", lineHeight: 16 },
  radioDot: { width: 9, height: 9, borderRadius: 5, backgroundColor: "#fff" },
  segment: { flexDirection: "row", backgroundColor: "#e8ecf4", borderRadius: radius.md, padding: 4, gap: 4 },
  segmentItem: { flex: 1, minHeight: 46, borderRadius: radius.sm, alignItems: "center", justifyContent: "center" },
  bannerIcon: { width: 22, height: 22, borderRadius: 11, alignItems: "center", justifyContent: "center", marginTop: 0 },
  pill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    alignSelf: "flex-start",
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: radius.pill,
  },
  row: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 6 },
});
