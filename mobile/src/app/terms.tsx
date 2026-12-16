import { ScrollView, Text, View } from "react-native";
import { LEGAL_DOCS, LEGAL_VERSION_LABEL, type LegalBlock } from "../lib/legal";
import { Banner, Card, H2, Header, P, colors, useLayout } from "../lib/ui";

function BlockView({ b }: { b: LegalBlock }) {
  if (typeof b === "string") return <P>{b}</P>;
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
}

// Terms of use, telehealth consent, AI disclosure and the Texas Medical Board complaint notice.
export default function Terms() {
  const { gutter, maxWidth } = useLayout();
  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.bg }}
      contentInsetAdjustmentBehavior="automatic"
      contentContainerStyle={{ padding: gutter, gap: 16, paddingBottom: 48, width: "100%", maxWidth: Math.min(maxWidth, 760), alignSelf: "center" }}
    >
      <Header eyebrow={LEGAL_VERSION_LABEL} title="Terms and consent" subtitle="Terms of use, telehealth consent, how we use AI, and complaints" />
      <Banner tone="warn">Draft for the prototype. A Texas healthcare attorney must review it before launch.</Banner>
      {LEGAL_DOCS.map((d) => (
        <Card key={d.id}>
          <H2>{d.title}</H2>
          {d.blocks.map((b, i) => (
            <BlockView key={i} b={b} />
          ))}
        </Card>
      ))}
    </ScrollView>
  );
}
