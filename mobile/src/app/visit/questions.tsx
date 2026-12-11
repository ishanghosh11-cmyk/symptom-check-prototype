import { router } from "expo-router";
import { useEffect, useState } from "react";
import { ActivityIndicator, TextInput } from "react-native";
import { api } from "../../lib/api";
import { Banner, Button, H1, P, Screen, s } from "../../lib/ui";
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

  if (error) return <Screen><Banner tone="danger">{error}</Banner></Screen>;
  if (!questions) {
    return (
      <Screen>
        <P muted>Preparing a few questions for you…</P>
        <ActivityIndicator />
      </Screen>
    );
  }

  const q = questions[index];
  const next = () => {
    const all = [...answers, current.trim() || "(skipped)"];
    if (index + 1 < questions.length) {
      setAnswers(all);
      setCurrent("");
      setIndex(index + 1);
    } else {
      setDraft({ ...draft, answers: questions.map((question, i) => ({ question, answer: all[i] })) });
      router.push("/visit/review");
    }
  };

  return (
    <Screen>
      <P muted>
        Question {index + 1} of {questions.length}
      </P>
      <H1>{q}</H1>
      <TextInput style={[s.input, { minHeight: 80, textAlignVertical: "top" }]} multiline value={current} onChangeText={setCurrent} autoFocus />
      <Button title={index + 1 < questions.length ? "Next" : "Review my answers"} onPress={next} />
      <Button kind="secondary" title="I don't know, skip" onPress={() => { setCurrent(""); next(); }} />
    </Screen>
  );
}
