import { router } from "expo-router";
import { useState } from "react";
import { Button, Card, Choice, H1, P, Screen } from "../../lib/ui";
import { EMERGENCY_SIGNS } from "../../lib/visit";

// Step 1: fixed safety rules, before any AI. Any emergency sign stops the visit.
export default function EmergencyCheck() {
  const [checked, setChecked] = useState<string[]>([]);
  const [injury, setInjury] = useState<boolean | null>(null);

  const toggle = (sign: string) => setChecked((c) => (c.includes(sign) ? c.filter((x) => x !== sign) : [...c, sign]));

  return (
    <Screen
      footer={
        <>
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
        </>
      }
    >
      <H1>First, a quick safety check</H1>
      <P>Do you have any of these right now? Tick any that apply.</P>
      <Card>
        {EMERGENCY_SIGNS.map((sign) => (
          <Choice key={sign} label={sign} selected={checked.includes(sign)} onPress={() => toggle(sign)} />
        ))}
      </Card>
      <P>Is this because of a fall, or a bone, joint or muscle injury?</P>
      <Card>
        <Choice label="Yes" selected={injury === true} onPress={() => setInjury(true)} />
        <Choice label="No" selected={injury === false} onPress={() => setInjury(false)} />
      </Card>
    </Screen>
  );
}
