import { router, useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { ActivityIndicator, Text, View } from "react-native";
import { api, type PrescriptionList } from "../lib/api";
import { rxStatus } from "../lib/rx";
import { Banner, Button, Card, Header, P, Pill, Screen, colors, s } from "../lib/ui";
import { useVisit } from "../lib/visit";

// Every prescription the patient's doctors have sent, and where each one goes.
export default function Prescriptions() {
  const { patient } = useVisit();
  const [data, setData] = useState<PrescriptionList | null>(null);
  const [error, setError] = useState<string | null>(null);

  useFocusEffect(
    useCallback(() => {
      if (!patient) return;
      api
        .prescriptions(patient.id)
        .then((d) => {
          setData(d);
          setError(null);
        })
        .catch((e: Error) => setError(e.message));
    }, [patient]),
  );

  if (!patient) {
    router.replace("/");
    return null;
  }

  const usual = data?.pharmacies.find((p) => p.id === data.usualPharmacyId);

  return (
    <Screen>
      <Header title="My prescriptions" subtitle="Medicines your doctor prescribed, and the pharmacy each one goes to." />
      {error && <Banner tone="danger">{error}</Banner>}
      {!data && !error && <ActivityIndicator />}
      {usual && (
        <P muted small>
          Your usual pharmacy: {usual.name}. New prescriptions go there unless you change them.
        </P>
      )}
      {data && data.prescriptions.length === 0 && (
        <Card>
          <P muted>No prescriptions yet. When a doctor prescribes something, it shows up here.</P>
        </Card>
      )}
      {data?.prescriptions.map((rx) => {
        const st = rxStatus(rx);
        return (
          <Card key={rx.caseId}>
            <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
              <Pill label={st.label} tone={st.tone} />
              <Text style={{ color: colors.faint, fontSize: 13 }}>
                {new Date(rx.signedAt).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" })}
              </Text>
            </View>
            <Text style={{ fontSize: 17, fontWeight: "700", color: colors.ink }}>{rx.prescription}</Text>
            <P muted small>
              {rx.doctorName} · for {rx.chiefComplaint.toLowerCase()}
            </P>
            {rx.pharmacy && (
              <View style={{ backgroundColor: colors.bg, borderRadius: 12, padding: 12, gap: 2 }}>
                <Text style={s.label}>Pharmacy</Text>
                <Text style={{ fontSize: 15, fontWeight: "600", color: colors.ink }}>{rx.pharmacy.name}</Text>
                <P muted small>
                  {rx.pharmacy.address} · {rx.pharmacy.phone}
                </P>
              </View>
            )}
            <P muted small>{st.detail}</P>
            <Button
              kind={rx.pharmacy ? "secondary" : "primary"}
              title={rx.pharmacy ? "Change pharmacy" : "Choose a pharmacy"}
              onPress={() => router.push(`/pharmacy/${rx.caseId}`)}
            />
            <Button kind="ghost" title="Open this visit" onPress={() => router.push(`/case/${rx.caseId}`)} />
          </Card>
        );
      })}
    </Screen>
  );
}
