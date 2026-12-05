"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, CheckCircle2, Sparkles, Search, Copy, Check, Printer, AlertTriangle } from "lucide-react";
import { searchPatientByMR, calculateAge, replayServerLogs } from "@/lib/api";
import type { Patient } from "@/types";
import { Spinner } from "@/components/ui";
import { MedicalHandoffIllustration } from "@/components/illustrations/DoctorIllustrations";

export default function ProviderHandoffReportPage() {
  const [query, setQuery] = useState("MR-1001");
  const [patient, setPatient] = useState<Patient | null>(null);
  const [searching, setSearching] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [reportText, setReportText] = useState<string | null>(null);
  const [missingInfo, setMissingInfo] = useState<string[]>([]);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const lookup = async (mri: string) => {
    if (!mri.trim()) return;
    setSearching(true);
    setError(null);
    try {
      const p = await searchPatientByMR(mri.trim().toUpperCase());
      setPatient(p);
      if (!p) {
        setError(`No patient found for MediRelay ID "${mri.trim().toUpperCase()}".`);
      }
    } finally {
      setSearching(false);
    }
  };

  useEffect(() => {
    lookup("MR-1001");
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
        throw new Error(data.error || "Failed to generate patient handoff report.");
      }
      setReportText(data.summary_text || "");
      setMissingInfo(Array.isArray(data.missing_info) ? data.missing_info : []);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to generate report.");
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

  return (
    <div className="space-y-5 max-w-2xl mx-auto">
      <div className="flex items-center gap-3">
        <Link
          href="/hospital/dashboard"
          aria-label="Back to dashboard"
          className="p-2 rounded-xl bg-[#FFFFFF] border border-[#DCE7F2] text-[#64748B] hover:text-[#2878C8] transition"
        >
          <ArrowLeft className="w-4 h-4" />
        </Link>
        <div>
          <h1 className="font-headline text-xl font-bold text-[#172B45]">AI Handoff Report</h1>
          <p className="text-xs text-[#64748B]">Clinical Continuity Summary Generator</p>
        </div>
      </div>

      {/* Target Patient Selector */}
      <div className="bg-[#FFFFFF] border border-[#DCE7F2] rounded-2xl p-4 shadow-xs space-y-3">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            lookup(query);
          }}
          className="flex gap-2"
        >
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-[#2878C8] absolute left-3 top-3" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value.toUpperCase())}
              placeholder="Enter MediRelay ID (e.g. MR-1001)"
              className="w-full bg-[#F5F9FE] border border-[#DCE7F2] rounded-xl pl-9 pr-3 py-2.5 text-xs font-mono font-semibold uppercase text-[#172B45] focus:border-[#2878C8] focus:outline-none"
            />
          </div>
          <button
            type="submit"
            disabled={searching}
            className="bg-[#EAF3FC] hover:bg-[#DCE7F2] text-[#173B67] border border-[#DCE7F2] font-bold px-4 py-2.5 rounded-xl text-xs transition"
          >
            {searching ? "Finding..." : "Select Patient"}
          </button>
        </form>

        {patient && (
          <div className="flex items-center justify-between text-xs bg-[#F5F9FE] border border-[#DCE7F2] rounded-xl px-3.5 py-2.5">
            <div>
              <strong className="text-[#172B45]">{patient.full_name}</strong>{" "}
              <span className="font-mono text-[#2878C8] font-bold">({patient.medi_relay_id})</span>
            </div>
            <span className="text-[#64748B]">
              {patient.gender} • Age {calculateAge(patient.date_of_birth)}
            </span>
          </div>
        )}
      </div>

      {/* Main Handoff Card */}
      <div className="bg-[#FFFFFF] border border-[#DCE7F2] rounded-2xl p-6 shadow-xs text-center space-y-4">
        <MedicalHandoffIllustration className="w-28 h-28 mx-auto" />

        <div>
          <h2 className="font-headline font-bold text-lg text-[#172B45]">
            Generate Patient Handoff Report
          </h2>
          <p className="text-xs text-[#64748B] mt-1 max-w-sm mx-auto leading-relaxed">
            Create a structured, source-aware report for safe and effective continuity of care.
          </p>
        </div>

        <div className="bg-[#F5F9FE] border border-[#DCE7F2] rounded-2xl p-4 text-left space-y-2.5 text-xs text-[#172B45]">
          {[
            "Consolidated medical history",
            "Diagnoses & clinical events",
            "Medications (current & past)",
            "Lab and imaging findings",
            "Missing or conflicting information",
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
              <span>Generating Patient Handoff Report...</span>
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
            <h3 className="font-headline font-bold text-sm text-[#172B45]">
              Clinical Handoff Output
            </h3>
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
                <span>Missing or Conflicting Information</span>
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
  );
}
