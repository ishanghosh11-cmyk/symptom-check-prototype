import { router } from "expo-router";
import { useState } from "react";
import { TextInput } from "react-native";
import { Button, Card, Choice, H1, P, Screen, s } from "../../lib/ui";
import { BODY_AREAS, useVisit } from "../../lib/visit";

export default function Complaint() {
  const { draft, setDraft } = useVisit();
  const [text, setText] = useState(draft.complaint);
  const [area, setArea] = useState(draft.bodyArea);

  return (
    <Screen
      footer={
        <>
          <Button
            title="Next"
            disabled={text.trim().length < 3 || !area}
            onPress={() => {
              if (area === "bones_joints") {
                router.replace({ pathname: "/stop", params: { kind: "injury" } });
                return;
              }
              setDraft({ complaint: text.trim(), bodyArea: area, answers: [] });
              router.push("/visit/questions");
            }}
          />
        </>
      }
    >
      <H1>What&apos;s bothering you?</H1>
      <P muted>Describe it in your own words. A doctor will read exactly what you write.</P>
      <TextInput
        style={[s.input, { minHeight: 110, textAlignVertical: "top" }]}
        multiline
        value={text}
        onChangeText={setText}
        placeholder="e.g. Sore throat and stuffy nose for 3 days"
      />
      <P>Where is it?</P>
      <Card>
        {BODY_AREAS.map((a) => (
          <Choice key={a.id} label={a.label} selected={area === a.id} onPress={() => setArea(a.id)} />
        ))}
      </Card>
    </Screen>
  );
}
