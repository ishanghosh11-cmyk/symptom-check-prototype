import { router } from "expo-router";
import { useState } from "react";
import { View } from "react-native";
import { Button, Choice, Field, Grid, H2, Header, Progress, Screen } from "../../lib/ui";
import { BODY_AREAS, useVisit } from "../../lib/visit";

export default function Complaint() {
  const { draft, setDraft } = useVisit();
  const [text, setText] = useState(draft.complaint);
  const [area, setArea] = useState(draft.bodyArea);

  return (
    <Screen
      narrow
      footer={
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
      }
    >
      <Progress step={2} total={4} label="Step 2 of 4 · Your symptoms" />
      <Header title="What's bothering you?" subtitle="Describe it in your own words. A doctor will read exactly what you write." />
      <Field multiline value={text} onChangeText={setText} placeholder="e.g. Sore throat and stuffy nose for 3 days" />
      <View style={{ gap: 10, marginTop: 4 }}>
        <H2>Where is it?</H2>
        <Grid columns={2}>
          {BODY_AREAS.map((a) => (
            <Choice key={a.id} radio label={a.label} selected={area === a.id} onPress={() => setArea(a.id)} />
          ))}
        </Grid>
      </View>
    </Screen>
  );
}
