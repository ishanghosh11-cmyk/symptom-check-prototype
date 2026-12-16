import { router } from "expo-router";
import { useEffect, useState } from "react";
import { ActivityIndicator } from "react-native";
import { api, type HealthHistory } from "../lib/api";
import { Banner, Button, Card, Choice, Field, Grid, H2, Header, P, Screen } from "../lib/ui";
import { useVisit } from "../lib/visit";

const split = (t: string) => t.split(/[,\n]/).map((x) => x.trim()).filter(Boolean);

// The patient's health history. A doctor can't prescribe until allergies (or "none"),
// past medical history, prescription history and family history are filled in.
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
      setPatient({ ...patient, historyComplete: out.missing.length === 0, genderIdentity: out.genderIdentity || null });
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
          {saved && (
            <Banner tone={h.missing.length ? "warn" : "ok"}>
              {h.missing.length ? `Saved. Still needed: ${h.missing.join(", ")}.` : "Saved. Your doctor can now prescribe if needed."}
            </Banner>
          )}
          <Button title="Save my history" busy={busy} onPress={save} />
        </>
      }
    >
      <Header title="My health history" subtitle="Your doctor needs this before they can prescribe anything. Separate items with commas." />

      <Card>
        <H2>About you</H2>
        <P muted small>
          Biological sex at birth: {patient.sex ? patient.sex[0].toUpperCase() + patient.sex.slice(1) : "not added yet (we ask when you send your first visit)"}.
          It&apos;s kept separate from gender identity, which is optional.
        </P>
        <Field
          label="Gender identity (optional)"
          hint="In your own words. Your doctor uses it for how to address you, not for medical decisions."
          value={h.genderIdentity}
          onChangeText={(v) => setH({ ...h, genderIdentity: v })}
          placeholder="e.g. woman, man, nonbinary"
        />
      </Card>

      <Grid columns={2}>
        <Card>
          <H2>Medicine allergies</H2>
          <Field
            label="Allergies"
            value={allergies}
            onChangeText={(v) => {
              setAllergies(v);
              if (v.trim()) setH({ ...h, noKnownAllergies: false });
            }}
            placeholder="e.g. penicillin, sulfa"
          />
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
          <H2>Right now</H2>
          <Field label="Medicines you take" value={meds} onChangeText={setMeds} placeholder="e.g. cetirizine 10 mg daily" />
          <Field label="Health conditions" value={conditions} onChangeText={setConditions} placeholder="e.g. asthma, high blood pressure" />
        </Card>
      </Grid>

      <Card>
        <H2>Your history</H2>
        <Field
          label="Past medical history"
          multiline
          value={h.pastHistory}
          onChangeText={(v) => setH({ ...h, pastHistory: v })}
          placeholder='Surgeries, hospital stays, major illnesses. Write "none" if none.'
        />
        <Field
          label="Prescription history"
          multiline
          value={h.prescriptionHistory}
          onChangeText={(v) => setH({ ...h, prescriptionHistory: v })}
          placeholder='Medicines prescribed in the last few years. Write "none" if none.'
        />
        <Field
          label="Family history (required)"
          multiline
          value={h.familyHistory}
          onChangeText={(v) => setH({ ...h, familyHistory: v })}
          placeholder='Parents, brothers, sisters: heart disease (and at what age), stroke, blood clots, cancer, diabetes, asthma or allergies. Write "none known" if none.'
        />
      </Card>

      <Card>
        <H2>Primary care doctor</H2>
        <P muted small>Optional.</P>
        <Field value={h.pcpName} onChangeText={(v) => setH({ ...h, pcpName: v })} placeholder="Name and clinic" />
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
