"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { fetchPatientByMediRelayId, replayServerLogs } from "@/lib/api";
import type { Patient } from "@/types";
import { Spinner } from "@/components/ui";
import { MedicalHandoffIllustration } from "@/components/illustrations/DoctorIllustrations";
import { CheckCircle2, Sparkles, Copy, Check, Printer, AlertTriangle } from "lucide-react";

export default function PatientHandoffReportPage() {
  const [patient, setPatient] = useState<Patient | null>(null);
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [reportText, setReportText] = useState<string | null>(null);
  const [missingInfo, setMissingInfo] = useState<string[]>([]);
  const [reportId, setReportId] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    async function load() {
      try {
        const mri = localStorage.getItem("medirelay_current_mri") || "MR-1001";
        const p = await fetchPatientByMediRelayId(mri);
        setPatient(p);
      } finally {
        setLoading(false);
      }
    }
    load();
  }, []);

  const handleGenerate = async () => {
    if (!patient || generating) return;
    setGenerating(true);
    setError(null);
    try {
      const resp = await fetch("/api/ai/generate-handoff-report", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ patient_id: patient.id }),
      });
      const data = await resp.json();
      replayServerLogs(data.logs);
      if (!resp.ok || !data.ok) {
        throw new Error(data.error || "Failed to generate medical handoff report.");
      }
      setReportText(data.summary_text || "");
      setMissingInfo(Array.isArray(data.missing_info) ? data.missing_info : []);
      setReportId(data.report_id || null);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Error generating report.");
    } finally {
      setGenerating(false);
    }
  };

  const handleCopy = () => {
    if (!reportText) return;
    navigator.clipboard.writeText(reportText);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  if (loading) {
    return (
      <div className="min-h-[70vh] flex flex-col items-center justify-center p-6">
        <Spinner className="w-8 h-8 text-[#2878C8]" />
        <p className="text-xs text-[#64748B] mt-2">Loading handoff workspace...</p>
      </div>
    );
  }

  return (
    <div className="space-y-4 pb-6">
      <div className="bg-gradient-to-r from-[#173B67] to-[#2878C8] text-white px-5 py-4 rounded-b-3xl sm:rounded-2xl sm:mx-6 sm:mt-4 shadow-sm flex items-center gap-3">
        <Link
          href="/patient/dashboard"
          aria-label="Back to dashboard"
          className="w-8 h-8 rounded-xl bg-white/15 hover:bg-white/25 flex items-center justify-center transition"
        >
          <span className="material-symbols-outlined text-[18px]">arrow_back</span>
        </Link>
        <div>
          <h1 className="font-headline font-bold text-lg leading-tight">Medical Handoff Report</h1>
          <p className="text-[11px] text-[#EAF3FC]/85">
            Patient: {patient?.full_name || "Patient"} ({patient?.medi_relay_id || "MR-1001"})
          </p>
        </div>
      </div>

      <div className="px-4 sm:px-6 space-y-4">
        <div className="bg-[#FFFFFF] border border-[#DCE7F2] rounded-2xl p-6 shadow-xs text-center space-y-4">
          <MedicalHandoffIllustration className="w-28 h-28 mx-auto" />

          <div>
            <h2 className="font-headline font-bold text-lg text-[#172B45]">
              AI Medical Handoff Report
            </h2>
            <p className="text-xs text-[#64748B] mt-1 max-w-sm mx-auto leading-relaxed">
              A structured, source-aware summary of your medical history for continuity of care.
            </p>
          </div>

          <div className="bg-[#F5F9FE] border border-[#DCE7F2] rounded-2xl p-4 text-left space-y-2.5 text-xs text-[#172B45]">
            {[
              "Consolidated medical history",
              "Diagnoses & treatments",
              "Current & past medications",
              "Key test results",
              "Missing information (if any)",
            ].map((item) => (
              <div key={item} className="flex items-center gap-2.5 font-medium">
                <CheckCircle2 className="w-4 h-4 text-[#2878C8] shrink-0" />
                <span>{item}</span>
              </div>
            ))}
          </div>

          {error && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs text-left">
              {error}
            </div>
          )}

          <button
            type="button"
            onClick={handleGenerate}
            disabled={generating || !patient}
            className="w-full bg-[#2878C8] hover:bg-[#173B67] text-white font-bold py-3.5 rounded-xl text-xs flex items-center justify-center gap-2 shadow-sm transition disabled:opacity-60"
          >
            {generating ? (
              <>
                <Spinner className="w-4 h-4 text-white" />
                <span>Generating AI Handoff Report...</span>
              </>
            ) : (
              <>
                <Sparkles className="w-4 h-4" />
                <span>Generate Report</span>
              </>
            )}
          </button>
        </div>

        {reportText && (
          <div className="bg-[#FFFFFF] border border-[#DCE7F2] rounded-2xl p-5 shadow-sm space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="font-headline font-bold text-sm text-[#172B45]">
                  Generated Medical Handoff Summary
                </h3>
                {reportId && (
                  <span className="text-[11px] font-mono text-[#64748B]">
                    Saved Report Ref: {reportId}
                  </span>
                )}
              </div>
              <div className="flex items-center gap-2">
                <button onClick={handleCopy} className="btn-secondary text-xs py-1.5 px-3">
                  {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                  {copied ? "Copied" : "Copy"}
                </button>
                <button
                  onClick={() => window.print()}
                  className="bg-[#2878C8] hover:bg-[#173B67] text-white font-semibold text-xs py-1.5 px-3 rounded-xl flex items-center gap-1 transition"
                >
                  <Printer className="w-3.5 h-3.5" /> Print
                </button>
              </div>
            </div>

            {missingInfo.length > 0 && (
              <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-xs space-y-1">
                <div className="font-bold flex items-center gap-1.5">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>Missing Information / Provenance Gaps</span>
                </div>
                <ul className="list-disc pl-5 space-y-0.5">
                  {missingInfo.map((m) => (
                    <li key={m}>{m}</li>
                  ))}
                </ul>
              </div>
            )}

            <div className="bg-[#F5F9FE] border border-[#DCE7F2] text-[#172B45] p-4 rounded-xl font-mono text-xs whitespace-pre-wrap max-h-96 overflow-y-auto leading-relaxed">
              {reportText}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
