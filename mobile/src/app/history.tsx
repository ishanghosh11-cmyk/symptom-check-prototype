import { router } from "expo-router";
import { useEffect, useState } from "react";
import { ActivityIndicator, Text, TextInput } from "react-native";
import { api, type HealthHistory } from "../lib/api";
import { Banner, Button, Card, Choice, H1, P, Screen, colors, s } from "../lib/ui";
import { useVisit } from "../lib/visit";

const split = (t: string) => t.split(/[,\n]/).map((x) => x.trim()).filter(Boolean);

// The patient's health history. A doctor can't prescribe until allergies (or "none"),
// past medical history and prescription history are filled in.
export default function History() {
  const { patient, setPatient } = useVisit();
  const [h, setH] = useState<HealthHistory | null>(null);
  const [allergies, setAllergies] = useState("");
  const [meds, setMeds] = useState("");
  const [conditions, setConditions] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    if (!patient) return;
    api
      .history(patient.id)
      .then((x) => {
        setH(x);
        setAllergies(x.allergies.join(", "));
        setMeds(x.medications.join(", "));
        setConditions(x.conditions.join(", "));
      })
      .catch((e: Error) => setError(e.message));
  }, [patient]);

  if (!patient) return null;
  if (!h) return <Screen>{error ? <Banner tone="danger">{error}</Banner> : <ActivityIndicator />}</Screen>;

  const field = (label: string, value: string, onChange: (v: string) => void, placeholder: string, multiline = false) => (
    <>
      <Text style={{ color: colors.muted, marginTop: 6 }}>{label}</Text>
      <TextInput
        style={[s.input, multiline && { minHeight: 80, textAlignVertical: "top" }]}
        value={value}
        onChangeText={onChange}
        placeholder={placeholder}
        multiline={multiline}
      />
    </>
  );

  const save = async () => {
    setBusy(true);
    setError(null);
    try {
      const out = await api.saveHistory(patient.id, {
        ...h,
        allergies: split(allergies),
        noKnownAllergies: split(allergies).length === 0 && h.noKnownAllergies,
        medications: split(meds),
        conditions: split(conditions),
      });
      setH(out);
      setPatient({ ...patient, historyComplete: out.missing.length === 0 });
      setSaved(true);
      if (out.missing.length === 0) setTimeout(() => router.back(), 800);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen
      footer={
        <>
          {error && <Banner tone="danger">{error}</Banner>}
          {saved && <Banner tone={h.missing.length ? "warn" : "ok"}>{h.missing.length ? `Saved. Still needed: ${h.missing.join(", ")}.` : "Saved. Your doctor can now prescribe if needed."}</Banner>}
          <Button title="Save my history" busy={busy} onPress={save} />
        </>
      }
    >
      <H1>My health history</H1>
      <P muted>Your doctor needs this before they can prescribe anything. Separate items with commas.</P>

      <Card>
        <Text style={{ fontWeight: "600", color: colors.ink }}>Allergies to medicines</Text>
        {field("Allergies", allergies, (v) => {
          setAllergies(v);
          if (v.trim()) setH({ ...h, noKnownAllergies: false });
        }, "e.g. penicillin, sulfa")}
        <Choice
          label="I have no known drug allergies"
          selected={h.noKnownAllergies && !allergies.trim()}
          onPress={() => {
            setAllergies("");
            setH({ ...h, noKnownAllergies: !h.noKnownAllergies });
          }}
        />
      </Card>

      <Card>
        {field("Medicines you take now", meds, setMeds, "e.g. cetirizine 10 mg daily")}
        {field("Health conditions", conditions, setConditions, "e.g. asthma, high blood pressure")}
        {field("Past medical history", h.pastHistory, (v) => setH({ ...h, pastHistory: v }), "Surgeries, hospital stays, major illnesses. Write \"none\" if none.", true)}
        {field("Prescription history", h.prescriptionHistory, (v) => setH({ ...h, prescriptionHistory: v }), "Medicines prescribed in the last few years. Write \"none\" if none.", true)}
        {field(
          "Family history (required)",
          h.familyHistory,
          (v) => setH({ ...h, familyHistory: v }),
          "Parents, brothers, sisters: heart disease or heart attack (and at what age), stroke, blood clots, cancer, diabetes, asthma or allergies. Write \"none known\" if none.",
          true,
        )}
      </Card>

      <Card>
        {field("Primary care doctor (optional)", h.pcpName, (v) => setH({ ...h, pcpName: v }), "Name and clinic")}
        {h.pcpName.trim() ? (
          <Choice
            label="Send my primary care doctor a report of each visit"
            selected={h.pcpShareConsent}
            onPress={() => setH({ ...h, pcpShareConsent: !h.pcpShareConsent })}
          />
        ) : null}
      </Card>
    </Screen>
  );
}
