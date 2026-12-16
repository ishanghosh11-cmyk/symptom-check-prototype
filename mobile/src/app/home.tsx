import { router, useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { Pressable, Text, View } from "react-native";
import { api, type PatientCase, type Prescription } from "../lib/api";
import { statusShort, statusTone } from "../lib/status";
import { Avatar, Banner, Button, Card, Divider, Grid, H1, P, Pill, PressableCard, Row, SectionTitle, Screen, colors, initials, useLayout } from "../lib/ui";
import { useVisit } from "../lib/visit";

const ACTIVE = (c: PatientCase) => !(c.status === "approved" && c.patientClosedAt) && c.status !== "referred";

export default function Home() {
  const { patient, resetDraft } = useVisit();
  const { wide } = useLayout();
  const [cases, setCases] = useState<PatientCase[] | null>(null);
  const [rxs, setRxs] = useState<Prescription[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useFocusEffect(
    useCallback(() => {
      if (!patient) return;
      api
        .casesFor(patient.id)
        .then((c) => {
          setCases(c);
          setError(null);
        })
        .catch((e: Error) => setError(e.message));
      api
        .prescriptions(patient.id)
        .then((d) => setRxs(d.prescriptions))
        .catch(() => setRxs(null));
    }, [patient]),
  );

  if (!patient) {
    router.replace("/");
    return null;
  }

  // Before any intake question: adults only, a doctor must be taking visits, and the AI disclosure comes first.
  const start = async () => {
    if (!patient.adult) {
      router.push("/not-eligible");
      return;
    }
    setError(null);
    try {
      const intake = await api.intakeStatus();
      if (!intake.open) {
        setError(intake.message ?? "Our doctors aren't taking new visits right now. Please try again later.");
        return;
      }
    } catch (e) {
      setError((e as Error).message);
      return;
    }
    resetDraft();
    router.push(patient.aiDisclosureAccepted ? "/visit/emergency" : "/ai-notice");
  };
  const active = (cases ?? []).filter(ACTIVE);
  const past = (cases ?? []).filter((c) => !ACTIVE(c));
  const needPharmacy = (rxs ?? []).filter((r) => r.status === "needs_pharmacy").length;

  const visitCard = (c: PatientCase) => (
    <PressableCard key={c.id} onPress={() => router.push(`/case/${c.id}`)}>
      <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
        <Pill label={statusShort(c)} tone={statusTone(c)} />
        <Text style={{ color: colors.faint, fontSize: 13 }}>
          {new Date(c.createdAt).toLocaleDateString(undefined, { month: "short", day: "numeric" })}
        </Text>
      </View>
      <Text style={{ fontSize: 17, fontWeight: "700", color: colors.ink }} numberOfLines={2}>
        {c.chiefComplaint}
      </Text>
    </PressableCard>
  );

  return (
    <Screen footer={wide ? undefined : <Button title="Start a new visit" onPress={start} />}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 14 }}>
        <Avatar text={initials(patient.name)} size={52} />
        <View style={{ flex: 1 }}>
          <P muted small>Welcome back</P>
          <H1>Hi, {patient.name.split(" ")[0]}</H1>
        </View>
        <Pressable accessibilityRole="button" onPress={() => router.replace("/")} hitSlop={10}>
          <Text style={{ color: colors.accent, fontWeight: "600" }}>Switch</Text>
        </Pressable>
      </View>

      <Card style={{ backgroundColor: colors.accent, gap: 14 }}>
        <View style={{ gap: 4 }}>
          <Text style={{ color: "#fff", fontSize: 20, fontWeight: "800" }}>Not feeling well?</Text>
          <Text style={{ color: "rgba(255,255,255,0.85)", fontSize: 15, lineHeight: 21 }}>
            {patient.freeVisitsLeft > 0
              ? `You have ${patient.freeVisitsLeft} free ${patient.freeVisitsLeft === 1 ? "visit" : "visits"} left. After that, visits are $15.`
              : "Visits are $15 each."}
          </Text>
        </View>
        {wide && (
          <Pressable
            accessibilityRole="button"
            onPress={start}
            style={({ pressed }) => ({
              backgroundColor: "#fff",
              borderRadius: 14,
              minHeight: 50,
              alignItems: "center",
              justifyContent: "center",
              alignSelf: "flex-start",
              paddingHorizontal: 24,
              opacity: pressed ? 0.85 : 1,
            })}
          >
            <Text style={{ color: colors.accentInk, fontWeight: "700", fontSize: 16 }}>Start a new visit</Text>
          </Pressable>
        )}
      </Card>

      {error && <Banner tone="danger">{error}</Banner>}

      <SectionTitle>Current visits</SectionTitle>
      {cases && active.length === 0 && (
        <Card>
          <P muted>No open visits. When you start one, you can follow it here.</P>
        </Card>
      )}
      {active.length > 0 && <Grid columns={2}>{active.map(visitCard)}</Grid>}

      {needPharmacy > 0 && (
        <PressableCard onPress={() => router.push("/prescriptions")} style={{ borderWidth: 2, borderColor: colors.amber }}>
          <Pill label="Action needed" tone="warn" />
          <Text style={{ fontSize: 17, fontWeight: "700", color: colors.ink }}>
            Choose a pharmacy for {needPharmacy === 1 ? "your prescription" : `${needPharmacy} prescriptions`}
          </Text>
          <P muted small>Your doctor can&apos;t send it until you pick where to get it.</P>
        </PressableCard>
      )}

      <SectionTitle>My health</SectionTitle>
      <Card>
        <Row
          leading={<Avatar text="℞" size={40} tone={needPharmacy ? "warn" : "info"} />}
          title="My prescriptions"
          subtitle={
            !rxs || rxs.length === 0
              ? "Medicines your doctor prescribes, and where to send them."
              : needPharmacy
                ? `${needPharmacy} waiting for you to choose a pharmacy.`
                : `${rxs.length} ${rxs.length === 1 ? "prescription" : "prescriptions"}. Tap to see where each one goes.`
          }
          onPress={() => router.push("/prescriptions")}
        />
        <Divider />
        <Row
          leading={<Avatar text={patient.historyComplete ? "✓" : "!"} size={40} tone={patient.historyComplete ? "ok" : "warn"} />}
          title={patient.historyComplete ? "Health history" : "Add your health history"}
          subtitle={
            patient.historyComplete
              ? "Allergies, medicines, conditions and family history are on file."
              : "Needed before your doctor can prescribe medicine."
          }
          onPress={() => router.push("/history")}
        />
        <Divider />
        <Row
          leading={<Avatar text="🔒" size={40} tone="neutral" />}
          title="Privacy"
          subtitle="How we protect your information, and your rights in every state."
          onPress={() => router.push("/privacy")}
        />
      </Card>

      {past.length > 0 && (
        <>
          <SectionTitle>Past visits</SectionTitle>
          <Grid columns={2}>{past.map(visitCard)}</Grid>
        </>
      )}
    </Screen>
  );
}
