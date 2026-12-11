import { useRef, useState } from "react";
import { Pressable, ScrollView, Text, View, type ScrollViewInstance } from "react-native";
import { PRIVACY_EFFECTIVE, PRIVACY_INTRO, PRIVACY_SECTIONS, PRIVACY_VERSION, type Block } from "../lib/privacy";
import { Banner, Card, H2, Header, P, colors, useLayout } from "../lib/ui";

function BlockView({ b }: { b: Block }) {
  if (typeof b === "string") return <P>{b}</P>;
  if ("bullets" in b)
    return (
      <View style={{ gap: 8 }}>
        {b.bullets.map((x) => (
          <View key={x} style={{ flexDirection: "row", gap: 10 }}>
            <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: colors.accent, marginTop: 9 }} />
            <Text style={{ flex: 1, fontSize: 16, lineHeight: 23, color: colors.ink }}>{x}</Text>
          </View>
        ))}
      </View>
    );
  return (
    <View style={{ gap: 4 }}>
      <Text style={{ fontSize: 16, fontWeight: "700", color: colors.ink }}>{b.term}</Text>
      <P>{b.text}</P>
    </View>
  );
}

// The full Privacy Policy and HIPAA Notice of Privacy Practices, with a jump list at the top.
export default function Privacy() {
  const { gutter, maxWidth } = useLayout();
  const scroll = useRef<ScrollViewInstance>(null);
  const [offsets, setOffsets] = useState<Record<string, number>>({});

  return (
    <ScrollView
      ref={scroll}
      style={{ flex: 1, backgroundColor: colors.bg }}
      contentInsetAdjustmentBehavior="automatic"
      contentContainerStyle={{ padding: gutter, gap: 16, paddingBottom: 48, width: "100%", maxWidth: Math.min(maxWidth, 760), alignSelf: "center" }}
    >
      <Header eyebrow={PRIVACY_VERSION} title="Privacy Policy" subtitle="and HIPAA Notice of Privacy Practices" />
      <Banner tone="warn">Draft for the prototype. It must be reviewed by a healthcare privacy lawyer before launch.</Banner>
      <P>{PRIVACY_INTRO}</P>

      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        {PRIVACY_SECTIONS.map((sec) => (
          <Pressable
            key={sec.id}
            accessibilityRole="link"
            onPress={() => scroll.current?.scrollTo({ y: (offsets[sec.id] ?? 0) - 8, animated: true })}
            style={({ pressed }) => ({
              backgroundColor: colors.accentSoft,
              borderRadius: 999,
              paddingHorizontal: 12,
              paddingVertical: 7,
              opacity: pressed ? 0.7 : 1,
            })}
          >
            <Text style={{ color: colors.accentInk, fontWeight: "600", fontSize: 14 }}>{sec.title}</Text>
          </Pressable>
        ))}
      </View>

      {PRIVACY_SECTIONS.map((sec) => (
        <View key={sec.id} onLayout={(e) => setOffsets((o) => ({ ...o, [sec.id]: e.nativeEvent.layout.y }))}>
          <Card>
            <H2>{sec.title}</H2>
            {sec.blocks.map((b, i) => (
              <BlockView key={i} b={b} />
            ))}
          </Card>
        </View>
      ))}
      <P muted small>{PRIVACY_EFFECTIVE}</P>
    </ScrollView>
  );
}
