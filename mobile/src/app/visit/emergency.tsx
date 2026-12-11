import { router } from "expo-router";
import { useState } from "react";
import { View } from "react-native";
import { Button, Choice, H2, Header, P, Progress, Screen, Segmented } from "../../lib/ui";
import { EMERGENCY_SIGNS } from "../../lib/visit";

// Step 1: fixed safety rules, before any AI. Any emergency sign stops the visit.
export default function EmergencyCheck() {
  const [checked, setChecked] = useState<string[]>([]);
  const [injury, setInjury] = useState<boolean | null>(null);

  const toggle = (sign: string) => setChecked((c) => (c.includes(sign) ? c.filter((x) => x !== sign) : [...c, sign]));

  return (
    <Screen
      narrow
      footer={
        <Button
          title="Continue"
          disabled={injury === null}
          onPress={() => {
            if (checked.length > 0) {
              const crisis = checked.includes("Thoughts of hurting yourself or someone else");
              router.replace({ pathname: "/stop", params: { kind: crisis ? "crisis" : "emergency" } });
            } else if (injury) {
              router.replace({ pathname: "/stop", params: { kind: "injury" } });
            } else {
              router.push("/visit/complaint");
            }
          }}
        />
      }
    >
      <Progress step={1} total={4} label="Step 1 of 4 · Safety check" />
      <Header title="First, a quick safety check" subtitle="Do you have any of these right now? Tick any that apply." />
      <View style={{ gap: 10 }}>
        {EMERGENCY_SIGNS.map((sign) => (
          <Choice key={sign} label={sign} selected={checked.includes(sign)} onPress={() => toggle(sign)} />
        ))}
      </View>
      <View style={{ gap: 10, marginTop: 8 }}>
        <H2>Is this from a fall, or a bone, joint or muscle injury?</H2>
        <Segmented
          options={[
            { value: true, label: "Yes" },
            { value: false, label: "No" },
          ]}
          value={injury}
          onChange={setInjury}
        />
        {checked.length === 0 && <P muted small>If none of the signs above apply, leave them unticked.</P>}
      </View>
    </Screen>
  );
}
