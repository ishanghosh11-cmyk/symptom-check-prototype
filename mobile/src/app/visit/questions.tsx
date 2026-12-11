import { router } from "expo-router";
import { useEffect, useState } from "react";
import { ActivityIndicator, View } from "react-native";
import { api } from "../../lib/api";
import { Banner, Button, Card, Field, H1, P, Progress, Screen, colors } from "../../lib/ui";
import { useVisit } from "../../lib/visit";

// One follow-up question per screen. Questions come from the AI (or a fixed list when AI is off).
export default function Questions() {
  const { draft, setDraft } = useVisit();
  const [questions, setQuestions] = useState<string[] | null>(null);
  const [index, setIndex] = useState(0);
  const [answers, setAnswers] = useState<string[]>([]);
  const [current, setCurrent] = useState("");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api
      .questions(draft.complaint, draft.bodyArea)
      .then((r) => setQuestions(r.questions))
      .catch((e: Error) => setError(e.message));
  }, [draft.complaint, draft.bodyArea]);

  if (error)
    return (
      <Screen narrow>
        <Banner tone="danger">{error}</Banner>
      </Screen>
    );
  if (!questions) {
    return (
      <Screen narrow>
        <Progress step={3} total={4} label="Step 3 of 4 · A few questions" />
        <Card style={{ alignItems: "center", paddingVertical: 32 }}>
          <ActivityIndicator />
          <P muted>Preparing a few questions for you…</P>
        </Card>
      </Screen>
    );
  }

  const q = questions[index];
  const last = index + 1 >= questions.length;
  const next = (skip = false) => {
    const all = [...answers, (skip ? "" : current.trim()) || "(skipped)"];
    if (!last) {
      setAnswers(all);
      setCurrent("");
      setIndex(index + 1);
    } else {
      setDraft({ ...draft, answers: questions.map((question, i) => ({ question, answer: all[i] })) });
      router.push("/visit/review");
    }
  };

  return (
    <Screen
      narrow
      footer={
        <>
          <Button title={last ? "Review my answers" : "Next question"} onPress={() => next()} />
          <Button kind="ghost" title="I don't know, skip" onPress={() => next(true)} />
        </>
      }
    >
      <Progress step={3} total={4} label={`Step 3 of 4 · Question ${index + 1} of ${questions.length}`} />
      <View style={{ flexDirection: "row", gap: 4 }}>
        {questions.map((_, i) => (
          <View key={i} style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: i <= index ? colors.accent : colors.line }} />
        ))}
      </View>
      <H1>{q}</H1>
      <Field multiline value={current} onChangeText={setCurrent} autoFocus placeholder="Type your answer" />
    </Screen>
  );
}
