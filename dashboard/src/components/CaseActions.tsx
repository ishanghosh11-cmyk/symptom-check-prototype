"use client";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { allergyFamilies, prescriptionConflicts } from "@/lib/allergies";
import { safetyWarnings } from "@/lib/interactions";
import type { Case, DoctorResult, PatientProfile, PharmacyChoice } from "@/lib/types";
import { PharmacyStatus } from "./PharmacyStatus";
import { ATTESTATION, controlledSubstanceIn } from "@/lib/rules";


const PCP_METHODS = { fax: "secure fax", direct: "Direct secure message", portal: "the doctor's portal", mail: "mail" } as const;

interface Props {
  caseId: string;
  status: Case["status"];
  urgency: Case["urgency"];
  visitType: Case["visitType"];
  historyComplete: boolean;
  allergies: string[];
  patient: PatientProfile;
  noKnownAllergies: boolean;
  historyMissing: string[];
  defaults: { assessment: string; plan: string; patientMessage: string };
  result?: DoctorResult;
  pharmacy?: PharmacyChoice;
  rxSignoff?: Case["rxSignoff"];
  pendingQuestion?: string;
  referralReason?: string;
}

export function CaseActions(props: Props) {
  const router = useRouter();
  const [assessment, setAssessment] = useState(props.defaults.assessment);
  const [plan, setPlan] = useState(props.defaults.plan);
  const [prescription, setPrescription] = useState("");
  const [patientMessage, setPatientMessage] = useState(props.defaults.patientMessage);
  const [question, setQuestion] = useState("");
  const [reason, setReason] = useState("");
  const [allergyOk, setAllergyOk] = useState(false);
  // Urgent and neurological cases default to sending the prescription right away.
  const [sendRxNow, setSendRxNow] = useState(props.urgency === "red_flag" || props.urgency === "neuro");
  const [attested, setAttested] = useState(false);
  const [pcpMethod, setPcpMethod] = useState<keyof typeof PCP_METHODS>("fax");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const act = async (action: object) => {
    setBusy(true);
    setError(null);
    const res = await fetch(`/api/doctor/cases/${props.caseId}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ action }),
    });
    setBusy(false);
    if (!res.ok) {
      setError(((await res.json()) as { error: string }).error);
      return;
    }
    router.refresh();
  };

  // Mark the case as in review when a doctor opens it.
  useEffect(() => {
    if (props.status !== "submitted") return;
    void fetch(`/api/doctor/cases/${props.caseId}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ action: { kind: "open" } }),
    }).then(() => router.refresh());
  }, [props.status, props.caseId, router]);

  if (props.status === "approved" || props.status === "referred") {
    return (
      <div>
        <p>
          <strong>{props.status === "approved" ? "Sent to the patient" : "Referred to in-person care"}</strong>
          {props.result && ` by ${props.result.doctorName} on ${new Date(props.result.signedAt).toLocaleString()}`}
        </p>
        {props.result ? (
          <>
            <p>
              <strong>Assessment:</strong> {props.result.assessment}
            </p>
            <p>
              <strong>Plan:</strong> {props.result.plan}
            </p>
            {props.result.prescription && (
              <>
                <p>
                  <strong>Prescription:</strong> {props.result.prescription}
                </p>
                <p>
                  <strong>Pharmacy:</strong> <PharmacyStatus pharmacy={props.pharmacy} />
                </p>
                <p>
                  <strong>Your approval:</strong>{" "}
                  {props.rxSignoff ? (
                    props.rxSignoff.urgent
                      ? `sent right away as urgent when you signed (${new Date(props.rxSignoff.at).toLocaleString()})`
                      : `approved ${new Date(props.rxSignoff.at).toLocaleString()}`
                  ) : (
                    <>
                      <span className="badge warn">Waiting for your end-of-day approval</span> <a href="/prescriptions">Review prescriptions</a>
                    </>
                  )}
                </p>
              </>
            )}
            <p>
              <strong>Message to patient:</strong> {props.result.patientMessage}
            </p>
            {props.result.attestation && (
              <p className="muted" style={{ fontSize: 13 }}>
                <strong>Signed attestation:</strong> &ldquo;{props.result.attestation.text}&rdquo;
                {props.result.aiDraftUsed && " AI drafted a summary for this case; the doctor reviewed and approved it."}
              </p>
            )}
            {props.result.pcpReportDue &&
              (props.result.pcpReportSentAt ? (
                <div className="alert info">
                  Report sent to the patient&apos;s primary care doctor on {new Date(props.result.pcpReportSentAt).toLocaleString()}
                  {props.result.pcpReportMethod ? ` by ${PCP_METHODS[props.result.pcpReportMethod]}` : ""}.{" "}
                  <a href={`/cases/${props.caseId}/pcp-report`} target="_blank" rel="noreferrer">View the report</a>
                </div>
              ) : (
                <div className={`alert ${new Date(props.result.pcpReportDue) < new Date() ? "error" : "info"}`}>
                  Report to the patient&apos;s primary care doctor due by {new Date(props.result.pcpReportDue).toLocaleString()} (Texas
                  72-hour rule).
                  <div className="actions" style={{ marginTop: 8, alignItems: "center" }}>
                    <a className="button" href={`/cases/${props.caseId}/pcp-report`} target="_blank" rel="noreferrer">
                      Open the report
                    </a>
                    <select value={pcpMethod} onChange={(e) => setPcpMethod(e.target.value as keyof typeof PCP_METHODS)}>
                      {Object.entries(PCP_METHODS).map(([k, v]) => (
                        <option key={k} value={k}>
                          Sent by {v}
                        </option>
                      ))}
                    </select>
                    <button disabled={busy} onClick={() => act({ kind: "pcp_report_sent", method: pcpMethod })}>
                      Mark report sent
                    </button>
                  </div>
                  <div className="muted" style={{ fontSize: 12, marginTop: 6 }}>
                    Send it only through a fax or Direct messaging service that has signed a BAA with the practice. Prototype: no
                    report is sent automatically yet.
                  </div>
                </div>
              ))}
          </>
        ) : (
          <p className="muted">{props.referralReason ?? "Referred automatically by the falls and orthopedic rule."}</p>
        )}
      </div>
    );
  }

  if (props.status === "awaiting_labs") {
    return (
      <p className="muted">
        Waiting on lab results. When they&apos;re entered above, this case goes back to the top of your queue with an updated AI
        draft.
      </p>
    );
  }

  if (props.status === "needs_info") {
    return (
      <p className="muted">
        Waiting on the patient to answer: &ldquo;{props.pendingQuestion}&rdquo;. When they answer, this case goes back to the top of
        your queue.
      </p>
    );
  }

  const neuroNeedsVideo = props.urgency === "neuro" && props.status !== "video_requested";
  const rxConflicts = prescriptionConflicts(prescription, props.allergies);
  const controlled = controlledSubstanceIn(prescription);

  return (
    <div>
      {error && <div className="alert error">{error}</div>}
      {props.status === "video_requested" && (
        <div className="alert neuro">
          Video visit requested. In the full app this opens a HIPAA-covered video call; here it is a placeholder. After the
          call, write the result below and send it.
        </div>
      )}

      <label>Assessment</label>
      <input type="text" value={assessment} onChange={(e) => setAssessment(e.target.value)} />
      <label>Plan</label>
      <textarea value={plan} onChange={(e) => setPlan(e.target.value)} />
      <AllergyBox allergies={props.allergies} confirmedNone={props.noKnownAllergies} />
      {planConflicts(plan, props.allergies)}
      <label>
        Prescription (optional)
        {!props.historyComplete && ` · locked until the patient adds: ${props.historyMissing.join(", ")}`}
      </label>
      <input
        type="text"
        value={prescription}
        disabled={!props.historyComplete}
        placeholder={props.historyComplete ? "Drug, dose, quantity, pharmacy" : "Ask the patient for their history first"}
        onChange={(e) => setPrescription(e.target.value)}
      />
      {rxConflicts.length > 0 && (
        <div className="alert error">
          <strong>Allergy warning:</strong>{" "}
          {rxConflicts.map((x) => `${x.drug} is in the ${x.family} family (patient is allergic to ${x.allergy})`).join("; ")}.
          <label className="check" style={{ marginTop: 8 }}>
            <input type="checkbox" checked={allergyOk} onChange={(e) => setAllergyOk(e.target.checked)} />
            <span>I reviewed this allergy and still want to prescribe it.</span>
          </label>
        </div>
      )}
      {prescription.trim() && (
        <label className="check" style={{ marginTop: 8 }}>
          <input type="checkbox" checked={sendRxNow} onChange={(e) => setSendRxNow(e.target.checked)} />
          <span>
            <strong>Urgent: send it now.</strong> Skips your end-of-day approval, so it goes to the pharmacy as soon as the
            patient picks one. Leave unchecked to approve it with the rest tonight.
          </span>
        </label>
      )}
      {controlled && (
        <div className="alert error">
          <strong>Controlled substance:</strong> {controlled} can&apos;t be prescribed through this service. Refer the patient for an
          in-person visit instead.
        </div>
      )}
      {safetyWarnings(prescription, props.patient).map((w) => (
        <div key={w} className="alert" style={{ background: "#fff8c5", color: "#7d4e00" }}>
          <strong>Check:</strong> {w}.
        </div>
      ))}
      <label>Message the patient will see</label>
      <textarea value={patientMessage} onChange={(e) => setPatientMessage(e.target.value)} />

      <label className="check attest">
        <input type="checkbox" checked={attested} onChange={(e) => setAttested(e.target.checked)} />
        <span>{ATTESTATION}</span>
      </label>

      <div className="actions">
        <button
          className="primary"
          disabled={
            busy ||
            neuroNeedsVideo ||
            !attested ||
            Boolean(controlled) ||
            !assessment.trim() ||
            !plan.trim() ||
            (rxConflicts.length > 0 && !allergyOk)
          }
          title={neuroNeedsVideo ? "Neurological cases need a video visit or a referral" : undefined}
          onClick={() =>
            act({
              kind: "approve",
              assessment,
              plan,
              prescription: prescription.trim() || undefined,
              patientMessage,
              allergyAcknowledged: rxConflicts.length > 0 && allergyOk,
              sendRxNow: Boolean(prescription.trim()) && sendRxNow,
              attested,
              edited:
                assessment !== props.defaults.assessment ||
                plan !== props.defaults.plan ||
                patientMessage !== props.defaults.patientMessage ||
                Boolean(prescription.trim()),
            })
          }
        >
          Sign and send to patient
        </button>
        {props.status !== "video_requested" && (
          <button disabled={busy} onClick={() => act({ kind: "video" })}>
            Start video visit
          </button>
        )}
      </div>

      <div className="grid2" style={{ marginTop: 16 }}>
        <div>
          <label>Ask the patient a question or for a photo</label>
          <input type="text" value={question} onChange={(e) => setQuestion(e.target.value)} placeholder="e.g. Can you send a photo of the rash?" />
          <div className="actions">
            <button disabled={busy || !question.trim()} onClick={() => act({ kind: "ask", question })}>
              Send question
            </button>
          </div>
        </div>
        <div>
          <label>Refer to in-person care</label>
          <input type="text" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Where to go and why" />
          <div className="actions">
            <button className="danger" disabled={busy || !reason.trim()} onClick={() => act({ kind: "refer", reason })}>
              Refer out
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

/** Allergies and the drug families to avoid, right next to the prescription box. */
function AllergyBox({ allergies, confirmedNone }: { allergies: string[]; confirmedNone: boolean }) {
  if (allergies.length === 0) {
    return (
      <div className="allergy-box none">
        <strong>Allergies:</strong>{" "}
        {confirmedNone ? "no known drug allergies (confirmed by the patient)." : "not answered yet. Ask the patient before prescribing."}
      </div>
    );
  }
  return (
    <div className="allergy-box">
      <strong>Allergies</strong>
      {allergyFamilies(allergies).map(({ allergy, family }) => (
        <div key={allergy} style={{ marginTop: 6 }}>
          <span className="badge red">{allergy}</span>{" "}
          {family ? (
            <>
              <strong>{family.family}:</strong> avoid {family.drugs.slice(0, 6).join(", ")}
              {family.related && <div className="muted" style={{ fontSize: 13 }}>Also consider: {family.related}</div>}
            </>
          ) : (
            <span className="muted">No drug family on file for this allergy (food or other). Check before prescribing.</span>
          )}
        </div>
      ))}
    </div>
  );
}

/** Warns when the plan text names a drug in an allergy family (the AI draft can suggest one). */
function planConflicts(plan: string, allergies: string[]) {
  const hits = prescriptionConflicts(plan, allergies);
  if (hits.length === 0) return null;
  return (
    <div className="alert error" style={{ fontSize: 14 }}>
      The plan mentions {hits.map((x) => `${x.drug} (${x.family})`).join(", ")}, but the patient is allergic to{" "}
      {[...new Set(hits.map((x) => x.allergy))].join(", ")}. Choose another drug.
    </div>
  );
}
