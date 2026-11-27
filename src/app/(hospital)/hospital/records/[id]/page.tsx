"use client";

import { useEffect, useState, use } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Sparkles,
  FileText,
  Pill,
  Microscope,
  ImageIcon,
  Printer,
  Copy,
  Check,
} from "lucide-react";
import {
  fetchPatientByMediRelayId,
  fetchConsultations,
  fetchPrescriptions,
  fetchLabReports,
  fetchImagingReports,
  fetchTimeline,
  formatDate,
  calculateAge,
  replayServerLogs,
} from "@/lib/api";
import type { Patient, Consultation, Prescription, LabReport, ImagingReport, TimelineEntry } from "@/types";
import { Spinner, Modal, Badge } from "@/components/ui";

export default function HospitalPatientRecordDetail({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const resolvedParams = use(params);
  const mri = resolvedParams.id;

  const [patient, setPatient] = useState<Patient | null>(null);
  const [consultations, setConsultations] = useState<Consultation[]>([]);
  const [prescriptions, setPrescriptions] = useState<Prescription[]>([]);
  const [labs, setLabs] = useState<LabReport[]>([]);
  const [imaging, setImaging] = useState<ImagingReport[]>([]);
  const [timeline, setTimeline] = useState<TimelineEntry[]>([]);
  const [loading, setLoading] = useState(true);

  // Handoff Generator State
  const [handoffOpen, setHandoffOpen] = useState(false);
  const [handoffLoading, setHandoffLoading] = useState(false);
  const [handoffText, setHandoffText] = useState("");
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    async function loadData() {
      try {
        const p = await fetchPatientByMediRelayId(mri);
        setPatient(p);
        if (p) {
          const [c, pr, l, img, tl] = await Promise.all([
            fetchConsultations(mri),
            fetchPrescriptions(mri),
            fetchLabReports(mri),
            fetchImagingReports(mri),
            fetchTimeline(mri),
          ]);
          setConsultations(c);
          setPrescriptions(pr);
          setLabs(l);
          setImaging(img);
          setTimeline(tl);
        }
      } catch (err) {
        console.error(err);
      } finally {
        setLoading(false);
      }
    }
    loadData();
  }, [mri]);

  const generateHandoff = async () => {
    if (!patient) return;
    setHandoffLoading(true);
    setHandoffOpen(true);
    try {
      const resp = await fetch("/api/ai/generate-handoff-report", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ patient_id: patient.id }),
      });
      const data = await resp.json();
      replayServerLogs(data.logs);
      setHandoffText(data.summary_text || "Failed to generate summary");
    } catch {
      setHandoffText("Error invoking AI handoff generator.");
    } finally {
      setHandoffLoading(false);
    }
  };

  const copySummary = () => {
    navigator.clipboard.writeText(handoffText);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  if (loading) {
    return (
      <div className="min-h-[50vh] flex flex-col items-center justify-center">
        <Spinner className="w-8 h-8 text-accent-600" />
        <p className="text-xs text-slate-500 mt-2">Retrieving patient record vault...</p>
      </div>
    );
  }

  if (!patient) {
    return (
      <div className="p-8 text-center">
        <p className="text-sm text-slate-600">Patient not found.</p>
        <Link href="/hospital/search" className="btn-primary mt-4 inline-block">
          Back to Search
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <Link
        href="/hospital/search"
        className="inline-flex items-center gap-2 text-xs font-semibold text-slate-500 hover:text-slate-800"
      >
        <ArrowLeft className="w-4 h-4" /> Back to Search
      </Link>

      {/* Patient Header Banner */}
      <div className="card p-6 bg-slate-900 text-white flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <span className="font-mono text-accent-400 font-bold text-xs uppercase tracking-wider">
            {patient.medi_relay_id}
          </span>
          <h1 className="text-xl font-bold mt-1 tracking-tight">{patient.full_name}</h1>
          <p className="text-xs text-slate-400 mt-0.5">
            {patient.gender} • Age {calculateAge(patient.date_of_birth)} • Blood {patient.blood_group} • Phone {patient.mobile_number}
          </p>
        </div>
        <button
          onClick={generateHandoff}
          className="btn-primary bg-gradient-to-r from-accent-500 to-primary-600 hover:from-accent-600 hover:to-primary-700 text-xs py-2.5 px-4 shadow-lg shrink-0"
        >
          <Sparkles className="w-4 h-4" /> Generate AI Clinical Handoff
        </button>
      </div>

      {/* Tabbed Records Grid */}
      <div className="grid md:grid-cols-2 gap-4">
        {/* Consultations */}
        <div className="card p-4 space-y-3">
          <h3 className="section-title text-sm">
            <FileText className="w-4 h-4 text-accent-600" /> Consultations ({consultations.length})
          </h3>
          <div className="space-y-2 max-h-80 overflow-y-auto">
            {consultations.map((c) => (
              <div key={c.id} className="p-3 rounded-xl bg-slate-50 text-xs space-y-1">
                <div className="flex justify-between font-bold text-slate-800">
                  <span>{c.diagnosis}</span>
                  <span className="text-[10px] text-slate-400 font-normal">{formatDate(c.consultation_date)}</span>
                </div>
                <p className="text-slate-600">By {c.doctor_name}</p>
                <p className="text-slate-500 text-[11px]">{c.treatment_advice}</p>
              </div>
            ))}
          </div>
        </div>

        {/* Prescriptions */}
        <div className="card p-4 space-y-3">
          <h3 className="section-title text-sm">
            <Pill className="w-4 h-4 text-success-600" /> Prescriptions ({prescriptions.length})
          </h3>
          <div className="space-y-2 max-h-80 overflow-y-auto">
            {prescriptions.map((pr) => (
              <div key={pr.id} className="p-3 rounded-xl bg-slate-50 text-xs space-y-1">
                <div className="flex justify-between font-bold text-slate-800">
                  <span>Dr. {pr.doctor_name}</span>
                  <span className="text-[10px] text-slate-400 font-normal">{formatDate(pr.prescription_date)}</span>
                </div>
                {pr.prescription_medicines?.map((m, i) => (
                  <p key={i} className="text-slate-600 text-[11px]">
                    • {m.medicine_name} {m.dosage} ({m.frequency})
                  </p>
                ))}
              </div>
            ))}
          </div>
        </div>

        {/* Lab Reports */}
        <div className="card p-4 space-y-3">
          <h3 className="section-title text-sm">
            <Microscope className="w-4 h-4 text-amber-600" /> Lab Reports ({labs.length})
          </h3>
          <div className="space-y-2 max-h-80 overflow-y-auto">
            {labs.map((l) => (
              <div key={l.id} className="p-3 rounded-xl bg-slate-50 text-xs space-y-1">
                <div className="flex justify-between font-bold text-slate-800">
                  <span>{l.test_name}</span>
                  <span className="text-[10px] text-slate-400 font-normal">{formatDate(l.report_date)}</span>
                </div>
                <p className="text-slate-500 text-[11px]">{l.observations || l.laboratory_name}</p>
              </div>
            ))}
          </div>
        </div>

        {/* Imaging */}
        <div className="card p-4 space-y-3">
          <h3 className="section-title text-sm">
            <ImageIcon className="w-4 h-4 text-blue-600" /> Imaging Reports ({imaging.length})
          </h3>
          <div className="space-y-2 max-h-80 overflow-y-auto">
            {imaging.map((img) => (
              <div key={img.id} className="p-3 rounded-xl bg-slate-50 text-xs space-y-1">
                <div className="flex justify-between font-bold text-slate-800">
                  <span>{img.imaging_type}</span>
                  <span className="text-[10px] text-slate-400 font-normal">{formatDate(img.imaging_date)}</span>
                </div>
                <p className="text-slate-600 text-[11px]">{img.report_text}</p>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Handoff Modal */}
      <Modal open={handoffOpen} onClose={() => setHandoffOpen(false)} title="Clinical Handoff Report">
        {handoffLoading ? (
          <div className="p-8 text-center">
            <Spinner className="w-8 h-8 text-accent-600 mx-auto" />
            <p className="text-xs text-slate-500 mt-2 font-medium">Synthesizing clinical timeline with AI...</p>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="bg-slate-900 text-slate-200 p-4 rounded-xl font-mono text-xs whitespace-pre-wrap max-h-96 overflow-y-auto leading-relaxed">
              {handoffText}
            </div>
            <div className="flex justify-end gap-2">
              <button onClick={copySummary} className="btn-secondary text-xs">
                {copied ? <Check className="w-3.5 h-3.5 text-success-600" /> : <Copy className="w-3.5 h-3.5" />}
                {copied ? "Copied" : "Copy Report"}
              </button>
              <button onClick={() => window.print()} className="btn-primary bg-accent-600 text-xs">
                <Printer className="w-3.5 h-3.5" /> Print
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
