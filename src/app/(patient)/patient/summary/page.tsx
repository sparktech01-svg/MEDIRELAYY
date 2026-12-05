"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  fetchPatientByMediRelayId,
  fetchConsultations,
  fetchPrescriptions,
  fetchLabReports,
  fetchImagingReports,
  formatDate,
  replayServerLogs,
} from "@/lib/api";
import { createClient } from "@/utils/supabase/client";
import type {
  Patient,
  Consultation,
  Prescription,
  LabReport,
  ImagingReport,
} from "@/types";
import { Spinner } from "@/components/ui";
import { PatientHealthRagChat } from "@/components/patient/PatientHealthRagChat";
import { Sparkles, HeartPulse, Pill, FlaskConical, RefreshCw } from "lucide-react";

export default function PatientAIHealthSummaryPage() {
  const supabase = createClient();
  const [patient, setPatient] = useState<Patient | null>(null);
  const [consultations, setConsultations] = useState<Consultation[]>([]);
  const [prescriptions, setPrescriptions] = useState<Prescription[]>([]);
  const [labs, setLabs] = useState<LabReport[]>([]);
  const [imaging, setImaging] = useState<ImagingReport[]>([]);
  const [overallSummary, setOverallSummary] = useState<string | null>(null);
  const [summaryDate, setSummaryDate] = useState<string | null>(null);
  const [generating, setGenerating] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function load() {
      try {
        const mri = localStorage.getItem("medirelay_current_mri") || "MR-1001";
        const p = await fetchPatientByMediRelayId(mri);
        setPatient(p);
        if (p) {
          const [cons, presc, labRes, imgRes, reportRes] = await Promise.all([
            fetchConsultations(p.medi_relay_id),
            fetchPrescriptions(p.medi_relay_id),
            fetchLabReports(p.medi_relay_id),
            fetchImagingReports(p.medi_relay_id),
            supabase
              .from("medical_handoff_reports")
              .select("summary_text, generated_at")
              .eq("medi_relay_id", p.medi_relay_id)
              .order("generated_at", { ascending: false })
              .limit(1)
              .maybeSingle(),
          ]);
          setConsultations(cons);
          setPrescriptions(presc);
          setLabs(labRes);
          setImaging(imgRes);
          if (reportRes.data?.summary_text) {
            setOverallSummary(reportRes.data.summary_text);
            setSummaryDate(reportRes.data.generated_at);
          }
        }
      } finally {
        setLoading(false);
      }
    }
    load();
  }, [supabase]);

  const handleRefreshAISummary = async () => {
    if (!patient || generating) return;
    setGenerating(true);
    try {
      const resp = await fetch("/api/ai/generate-handoff-report", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ patient_id: patient.id }),
      });
      const data = await resp.json();
      replayServerLogs(data.logs);
      if (data.summary_text) {
        setOverallSummary(data.summary_text);
        setSummaryDate(new Date().toISOString());
      }
    } finally {
      setGenerating(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-[70vh] flex flex-col items-center justify-center p-6">
        <Spinner className="w-8 h-8 text-[#2878C8]" />
        <p className="text-xs text-[#64748B] mt-2 font-medium">Loading AI Health Summary...</p>
      </div>
    );
  }

  const recordedDiagnoses = Array.from(
    new Set(consultations.map((c) => c.diagnosis).filter(Boolean) as string[])
  );
  const conditionItems: string[] = [];
  if (patient?.emergency_info) conditionItems.push(patient.emergency_info);
  if (patient?.known_allergies && patient.known_allergies !== "None") {
    conditionItems.push(`Allergies: ${patient.known_allergies}`);
  }
  recordedDiagnoses.forEach((d) => {
    if (!conditionItems.includes(d)) conditionItems.push(d);
  });

  const currentMedications = Array.from(
    new Set(
      prescriptions.flatMap((pr) =>
        (pr.prescription_medicines || []).map(
          (m) => `${m.medicine_name}${m.dosage ? ` (${m.dosage})` : ""}`
        )
      )
    )
  );

  const latestLab = labs[0];
  const latestParams = (latestLab?.lab_report_parameters || []).slice(0, 3);

  return (
    <div className="space-y-4 pb-6">
      <div className="bg-gradient-to-r from-[#173B67] to-[#2878C8] text-white px-5 py-4 rounded-b-3xl sm:rounded-2xl sm:mx-6 sm:mt-4 shadow-sm flex items-center justify-between">
        <div className="flex items-center gap-3">
          <Link
            href="/patient/dashboard"
            aria-label="Back to dashboard"
            className="w-8 h-8 rounded-xl bg-white/15 hover:bg-white/25 flex items-center justify-center transition"
          >
            <span className="material-symbols-outlined text-[18px]">arrow_back</span>
          </Link>
          <div>
            <h1 className="font-headline font-bold text-lg leading-tight">AI Health Summary</h1>
            <p className="text-[11px] text-[#EAF3FC]/85">
              Grounded strictly in your verified Supabase records
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={handleRefreshAISummary}
          disabled={generating || !patient}
          className="bg-white/15 hover:bg-white/25 text-white text-xs font-semibold px-3 py-1.5 rounded-xl flex items-center gap-1.5 transition disabled:opacity-50"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${generating ? "animate-spin" : ""}`} />
          <span>{generating ? "Updating..." : "Refresh AI"}</span>
        </button>
      </div>

      <div className="px-4 sm:px-6 space-y-4">
        <div className="bg-[#EAF3FC] border border-[#DCE7F2] rounded-2xl p-4 flex items-center gap-3.5 shadow-xs">
          <div className="w-11 h-11 rounded-2xl bg-[#173B67] text-white flex items-center justify-center shrink-0">
            <Sparkles className="w-5 h-5" />
          </div>
          <div>
            <h2 className="font-headline font-bold text-sm text-[#172B45]">
              Patient Health Summary
            </h2>
            <p className="text-xs text-[#64748B]">
              AI-generated from your medical records{summaryDate ? ` • Updated ${formatDate(summaryDate)}` : ""}. Not a substitute for physician advice.
            </p>
          </div>
        </div>

        <section className="bg-[#FFFFFF] border border-[#DCE7F2] rounded-2xl p-4 shadow-xs space-y-2">
          <h3 className="font-headline font-bold text-sm text-[#172B45]">Overall Summary</h3>
          {overallSummary ? (
            <div className="text-xs text-[#64748B] whitespace-pre-wrap leading-relaxed max-h-56 overflow-y-auto bg-[#F5F9FE] border border-[#DCE7F2] rounded-xl p-3 font-body">
              {overallSummary}
            </div>
          ) : (
            <div className="space-y-2.5">
              <p className="text-xs text-[#64748B] leading-relaxed">
                Patient <strong className="text-[#172B45]">{patient?.full_name}</strong> ({patient?.medi_relay_id}) currently has{" "}
                <strong className="text-[#172B45]">{consultations.length}</strong> consultations,{" "}
                <strong className="text-[#172B45]">{prescriptions.length}</strong> prescriptions,{" "}
                <strong className="text-[#172B45]">{labs.length}</strong> verified lab reports, and{" "}
                <strong className="text-[#172B45]">{imaging.length}</strong> imaging studies recorded in MediRelay.
              </p>
              <button
                type="button"
                onClick={handleRefreshAISummary}
                disabled={generating || !patient}
                className="bg-[#2878C8] hover:bg-[#173B67] text-white text-xs font-semibold px-3.5 py-2 rounded-xl inline-flex items-center gap-1.5 transition"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>{generating ? "Generating AI Summary..." : "Generate AI Narrative Summary"}</span>
              </button>
            </div>
          )}
        </section>

        <section className="space-y-2.5">
          <h3 className="font-headline font-bold text-sm text-[#172B45] px-0.5">Key Information</h3>

          <div className="bg-[#FFFFFF] border border-[#DCE7F2] rounded-2xl p-4 shadow-xs flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#EAF3FC] text-[#2878C8] flex items-center justify-center shrink-0">
              <HeartPulse className="w-5 h-5" />
            </div>
            <div>
              <h4 className="font-headline font-bold text-xs text-[#172B45]">
                Chronic Conditions &amp; Recorded Diagnoses
              </h4>
              <p className="text-xs text-[#64748B] mt-1">
                {conditionItems.length > 0
                  ? conditionItems.join(" • ")
                  : "No chronic conditions or diagnoses documented in your records."}
              </p>
            </div>
          </div>

          <div className="bg-[#FFFFFF] border border-[#DCE7F2] rounded-2xl p-4 shadow-xs flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#EAF3FC] text-[#173B67] flex items-center justify-center shrink-0">
              <Pill className="w-5 h-5" />
            </div>
            <div>
              <h4 className="font-headline font-bold text-xs text-[#172B45]">
                Current Medications
              </h4>
              <p className="text-xs text-[#64748B] mt-1">
                {currentMedications.length > 0
                  ? currentMedications.join(", ")
                  : "No active prescriptions documented."}
              </p>
            </div>
          </div>

          <div className="bg-[#FFFFFF] border border-[#DCE7F2] rounded-2xl p-4 shadow-xs flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#EAF3FC] text-[#2878C8] flex items-center justify-center shrink-0">
              <FlaskConical className="w-5 h-5" />
            </div>
            <div className="min-w-0 flex-1">
              <h4 className="font-headline font-bold text-xs text-[#172B45]">
                Recent Findings
              </h4>
              {latestLab ? (
                <div className="text-xs text-[#64748B] mt-1 space-y-1">
                  <p className="font-medium text-[#172B45]">
                    {latestLab.test_name} ({formatDate(latestLab.report_date)})
                  </p>
                  {latestParams.length > 0 ? (
                    <p>
                      {latestParams
                        .map(
                          (p) =>
                            `${p.parameter_name}: ${p.measured_value} ${p.unit || ""}`
                        )
                        .join(" • ")}
                    </p>
                  ) : (
                    <p>{latestLab.observations || "Verified laboratory report on file."}</p>
                  )}
                </div>
              ) : imaging[0] ? (
                <p className="text-xs text-[#64748B] mt-1">
                  {imaging[0].imaging_type} ({formatDate(imaging[0].imaging_date)}): {imaging[0].report_text}
                </p>
              ) : (
                <p className="text-xs text-[#64748B] mt-1">
                  No recent laboratory or imaging findings documented yet.
                </p>
              )}
            </div>
          </div>
        </section>

        <PatientHealthRagChat
          mediRelayId={patient?.medi_relay_id || "MR-1001"}
          patientName={patient?.full_name || "Patient"}
        />
      </div>
    </div>
  );
}
