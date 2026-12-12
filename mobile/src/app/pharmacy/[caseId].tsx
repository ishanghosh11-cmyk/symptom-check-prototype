import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { ActivityIndicator, Text, View } from "react-native";
import { api, type PrescriptionList } from "../../lib/api";
import { Banner, Button, Card, Choice, Header, P, Screen, colors } from "../../lib/ui";
import { useVisit } from "../../lib/visit";

// Pick where one prescription is sent. Prototype: the pharmacies are made up and nothing is really sent.
export default function ChoosePharmacy() {
  const { caseId } = useLocalSearchParams<{ caseId: string }>();
  const { patient } = useVisit();
  const [data, setData] = useState<PrescriptionList | null>(null);
  const [picked, setPicked] = useState<string | null>(null);
  const [makeUsual, setMakeUsual] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!patient) return;
    api
      .prescriptions(patient.id)
      .then((d) => {
        setData(d);
        const rx = d.prescriptions.find((x) => x.caseId === caseId);
        setPicked(rx?.pharmacy?.pharmacyId ?? d.usualPharmacyId);
        setMakeUsual(!d.usualPharmacyId);
      })
      .catch((e: Error) => setError(e.message));
  }, [patient, caseId]);

  if (!patient) {
    router.replace("/");
    return null;
  }
  const rx = data?.prescriptions.find((x) => x.caseId === caseId);

  const save = async () => {
    if (!picked) return;
    setBusy(true);
    try {
      await api.choosePharmacy(caseId, picked, makeUsual);
      router.back();
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  };

  return (
    <Screen
      footer={
        <Button
          title={rx?.pharmacy?.pharmacyId === picked ? "Keep this pharmacy" : "Send it here"}
          busy={busy}
          disabled={!picked}
          onPress={rx?.pharmacy?.pharmacyId === picked && !makeUsual ? () => router.back() : save}
        />
      }
    >
      <Header title="Choose a pharmacy" subtitle={rx ? rx.prescription : undefined} />
      {error && <Banner tone="danger">{error}</Banner>}
      {!data && !error && <ActivityIndicator />}
      {data && !rx && <Banner tone="warn">We couldn&apos;t find this prescription.</Banner>}
      {rx && (
        <>
          <Text style={{ fontSize: 15, fontWeight: "700", color: colors.ink }}>Pick up</Text>
          <View style={{ gap: 10 }}>
            {data!.pharmacies
              .filter((p) => p.kind === "pickup")
              .map((p) => (
                <Choice key={p.id} radio label={p.name} hint={`${p.address} · ${p.hours}`} selected={picked === p.id} onPress={() => setPicked(p.id)} />
              ))}
          </View>
          <Text style={{ fontSize: 15, fontWeight: "700", color: colors.ink }}>Delivered to you</Text>
          <View style={{ gap: 10 }}>
            {data!.pharmacies
              .filter((p) => p.kind === "mail")
              .map((p) => (
                <Choice key={p.id} radio label={p.name} hint={p.address} selected={picked === p.id} onPress={() => setPicked(p.id)} />
              ))}
          </View>
          <Card>
            <Choice label="Make this my usual pharmacy" hint="Future prescriptions go here automatically. You can still change each one." selected={makeUsual} onPress={() => setMakeUsual(!makeUsual)} />
          </Card>
          <P muted small>Test version: these pharmacies are made up, and nothing is sent to a real pharmacy.</P>
        </>
      )}
    </Screen>
  );
}
