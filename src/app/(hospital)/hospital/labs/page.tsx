"use client";

import { useEffect, useState } from "react";
import { Microscope, Upload, Sparkles, Check, Plus, Trash2, Search, Eye } from "lucide-react";
import { searchPatientByMR, uploadLabReport, uploadDocument, replayServerLogs } from "@/lib/api";
import type { Patient } from "@/types";
import { Toast, Spinner } from "@/components/ui";
import { DocumentPreviewModal } from "@/components/ui/DocumentPreviewModal";

interface ParamRow {
  parameter_name: string;
  measured_value: string;
  unit: string;
  reference_range: string;
  abnormal_flag: string;
}

export default function HospitalLabReports() {
  const [patientMR, setPatientMR] = useState("MR-1001");
  const [patient, setPatient] = useState<Patient | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [extracting, setExtracting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [fileUrl, setFileUrl] = useState<string | null>(null);
  const [previewOpen, setPreviewOpen] = useState(false);

  const [testName, setTestName] = useState("Complete Blood Count");
  const [labName, setLabName] = useState("City Care Diagnostics");
  const [reportDate, setReportDate] = useState(new Date().toISOString().slice(0, 10));
  const [observations, setObservations] = useState("");
  const [params, setParams] = useState<ParamRow[]>([
    { parameter_name: "Hemoglobin", measured_value: "14.2", unit: "g/dL", reference_range: "13.0-17.0", abnormal_flag: "normal" },
    { parameter_name: "WBC Count", measured_value: "6800", unit: "cells/μL", reference_range: "4000-11000", abnormal_flag: "normal" },
    { parameter_name: "Platelets", measured_value: "2.4", unit: "lakh/μL", reference_range: "1.5-4.5", abnormal_flag: "normal" },
  ]);

  useEffect(() => {
    searchPatientByMR("MR-1001").then(setPatient);
  }, []);

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const selectedFile = e.target.files?.[0];
    if (!selectedFile) return;
    setFile(selectedFile);
    setFileUrl(URL.createObjectURL(selectedFile));
    setExtracting(true);

    try {
      const form = new FormData();
      form.append("file", selectedFile);
      const resp = await fetch("/api/ai/extract-lab-report", {
        method: "POST",
        body: form,
      });

      const data = await resp.json();
      replayServerLogs(data.logs);
      if (data.ok && data.extraction) {
        const ext = data.extraction;
        if (ext.test_name) setTestName(ext.test_name);
        if (ext.laboratory_name) setLabName(ext.laboratory_name);
        if (ext.report_date) setReportDate(ext.report_date);
        if (ext.observations) setObservations(ext.observations);
        if (ext.parameters?.length > 0) {
          setParams(ext.parameters);
        }
        setToast("AI extracted fields populated for verification!");
        setTimeout(() => setToast(null), 3000);
      }
    } catch {
      alert("AI extraction failed, you can enter values manually.");
    } finally {
      setExtracting(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!patient) return alert("Select patient");
    setSaving(true);
    try {
      let docPath = "";
      if (file) {
        try {
          docPath = await uploadDocument(file, patient.medi_relay_id, "lab");
          console.log("[MediRelay] 📁 Document successfully stored in Supabase Storage:", docPath);
        } catch (storageErr) {
          console.error("[MediRelay] ❌ Storage upload failed:", storageErr);
          docPath = "lab-report-manual.pdf";
        }
      }

      await uploadLabReport({
        patient_id: patient.id,
        medi_relay_id: patient.medi_relay_id,
        hospital_id: "HOSP-001",
        hospital_name: "City Care Hospital",
        verified_by: "Staff Verifier",
        test_name: testName,
        laboratory_name: labName,
        report_date: reportDate,
        observations,
        document_url: docPath,
        ai_extracted: { test_name: testName, parameters_count: params.length },
        parameters: params,
      });

      setToast("Verified Lab Report published to patient vault!");
      setTimeout(() => setToast(null), 3000);
    } catch {
      alert("Failed to save lab report");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6 max-w-3xl mx-auto">
      {toast && <Toast message={toast} />}

      <div>
        <h1 className="text-2xl font-bold text-slate-900 tracking-tight">AI Lab Report Ingestion</h1>
        <p className="text-xs text-slate-500">
          Upload diagnostic report PDF or image to extract and verify parameters
        </p>
      </div>

      {/* Patient lookup */}
      <div className="card p-4 flex items-center gap-3">
        <input
          value={patientMR}
          onChange={(e) => setPatientMR(e.target.value.toUpperCase())}
          className="input font-mono w-48 text-xs uppercase"
        />
        <button
          onClick={async () => setPatient(await searchPatientByMR(patientMR))}
          className="btn-secondary text-xs py-2 px-3"
        >
          <Search className="w-3.5 h-3.5" /> Lookup
        </button>
        {patient && (
          <span className="text-xs font-bold text-slate-800">
            {patient.full_name} ({patient.medi_relay_id})
          </span>
        )}
      </div>

      {/* File Upload Zone */}
      <div className="card p-6 border-2 border-dashed border-accent-200 bg-accent-50/20 text-center relative">
        <input
          type="file"
          accept=".pdf,image/*"
          onChange={handleFileUpload}
          className="absolute inset-0 opacity-0 cursor-pointer"
        />
        <div className="flex flex-col items-center justify-center">
          <Upload className="w-8 h-8 text-accent-600 mb-2" />
          <p className="text-xs font-semibold text-slate-800">
            {file ? file.name : "Drag & drop report PDF / Image, or click to browse"}
          </p>
          <p className="text-[11px] text-slate-500 mt-1">
            Automated OCR & extraction via Google Gemini Multimodal
          </p>

          {file && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setPreviewOpen(true);
              }}
              className="mt-3 px-3 py-1.5 rounded-xl bg-white border border-accent-300 shadow-xs text-accent-700 text-xs font-semibold flex items-center gap-1.5 hover:bg-accent-50 z-10 transition"
            >
              <Eye className="w-3.5 h-3.5" />
              <span>Preview Uploaded File</span>
            </button>
          )}
        </div>
      </div>

      {extracting && (
        <div className="card p-6 text-center space-y-2 border-accent-200">
          <Spinner className="w-6 h-6 text-accent-600 mx-auto" />
          <p className="text-xs font-medium text-slate-700">AI is analyzing document structure & values...</p>
        </div>
      )}

      {/* Verification & Edit Form */}
      <form onSubmit={handleSave} className="card p-6 space-y-4">
        <div className="flex items-center justify-between pb-3 border-b border-slate-100">
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-accent-600" /> Extracted Information Verification
          </h3>
          <span className="text-[10px] text-accent-700 bg-accent-50 px-2 py-0.5 rounded font-semibold">
            Human-in-the-Loop Required
          </span>
        </div>

        <div className="grid grid-cols-3 gap-3">
          <div>
            <label className="label">Test Name</label>
            <input
              required
              value={testName}
              onChange={(e) => setTestName(e.target.value)}
              className="input text-xs"
            />
          </div>
          <div>
            <label className="label">Laboratory</label>
            <input
              required
              value={labName}
              onChange={(e) => setLabName(e.target.value)}
              className="input text-xs"
            />
          </div>
          <div>
            <label className="label">Report Date</label>
            <input
              type="date"
              value={reportDate}
              onChange={(e) => setReportDate(e.target.value)}
              className="input text-xs"
            />
          </div>
        </div>

        {/* Parameters Table */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <label className="label mb-0">Extracted Lab Parameters</label>
            <button
              type="button"
              onClick={() =>
                setParams([
                  ...params,
                  { parameter_name: "", measured_value: "", unit: "", reference_range: "", abnormal_flag: "normal" },
                ])
              }
              className="btn-ghost text-xs text-accent-700 py-1"
            >
              <Plus className="w-3.5 h-3.5" /> Add Row
            </button>
          </div>

          <div className="space-y-2">
            {params.map((p, idx) => (
              <div key={idx} className="grid grid-cols-5 gap-2 items-center">
                <input
                  placeholder="Parameter"
                  value={p.parameter_name}
                  onChange={(e) => {
                    const u = [...params];
                    u[idx].parameter_name = e.target.value;
                    setParams(u);
                  }}
                  className="input text-xs"
                />
                <input
                  placeholder="Value"
                  value={p.measured_value}
                  onChange={(e) => {
                    const u = [...params];
                    u[idx].measured_value = e.target.value;
                    setParams(u);
                  }}
                  className="input text-xs"
                />
                <input
                  placeholder="Unit"
                  value={p.unit}
                  onChange={(e) => {
                    const u = [...params];
                    u[idx].unit = e.target.value;
                    setParams(u);
                  }}
                  className="input text-xs"
                />
                <input
                  placeholder="Ref Range"
                  value={p.reference_range}
                  onChange={(e) => {
                    const u = [...params];
                    u[idx].reference_range = e.target.value;
                    setParams(u);
                  }}
                  className="input text-xs"
                />
                <select
                  value={p.abnormal_flag}
                  onChange={(e) => {
                    const u = [...params];
                    u[idx].abnormal_flag = e.target.value;
                    setParams(u);
                  }}
                  className="input text-xs"
                >
                  <option value="normal">Normal</option>
                  <option value="high">High</option>
                  <option value="low">Low</option>
                </select>
              </div>
            ))}
          </div>
        </div>

        <div>
          <label className="label">Observations & Pathologist Remarks</label>
          <textarea
            rows={2}
            value={observations}
            onChange={(e) => setObservations(e.target.value)}
            className="input text-xs"
          />
        </div>

        <button
          type="submit"
          disabled={saving}
          className="btn-primary bg-accent-600 hover:bg-accent-700 w-full text-xs py-2.5 mt-2"
        >
          {saving ? "Publishing Report..." : "Verify & Publish Lab Report to Patient Vault"}
        </button>
      </form>

      <DocumentPreviewModal
        isOpen={previewOpen}
        onClose={() => setPreviewOpen(false)}
        title={testName}
        documentUrl={fileUrl}
        fileName={file?.name}
        hospitalOrLabName={labName}
        date={reportDate}
        extractedParameters={params}
        observations={observations}
      />
    </div>
  );
}
