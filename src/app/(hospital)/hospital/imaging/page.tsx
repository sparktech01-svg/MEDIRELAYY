"use client";

import { useEffect, useState } from "react";
import { ImageIcon, Upload, Search } from "lucide-react";
import { searchPatientByMR, uploadImagingReport, uploadDocument } from "@/lib/api";
import type { Patient } from "@/types";
import { Toast } from "@/components/ui";

export default function HospitalImagingReports() {
  const [patientMR, setPatientMR] = useState("MR-1001");
  const [patient, setPatient] = useState<Patient | null>(null);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const [form, setForm] = useState({
    imaging_type: "Chest X-Ray",
    imaging_date: new Date().toISOString().slice(0, 10),
    radiologist_name: "Dr. Radiologist Kumar",
    report_text: "Chest X-ray PA view. Lung fields clear. Cardiac silhouette within normal limits.",
  });

  useEffect(() => {
    searchPatientByMR("MR-1001").then(setPatient);
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!patient) return alert("Select patient");
    setSaving(true);
    try {
      await uploadImagingReport({
        patient_id: patient.id,
        medi_relay_id: patient.medi_relay_id,
        hospital_id: "HOSP-001",
        imaging_type: form.imaging_type,
        imaging_date: form.imaging_date,
        radiologist_name: form.radiologist_name,
        report_text: form.report_text,
        document_url: null,
      });

      setToast("Imaging report added to patient record!");
      setTimeout(() => setToast(null), 3000);
    } catch {
      alert("Failed to save imaging report");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6 max-w-2xl mx-auto">
      {toast && <Toast message={toast} />}

      <div>
        <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Upload Radiology Imaging</h1>
        <p className="text-xs text-slate-500">Record X-Ray, CT, MRI scans and radiologist findings</p>
      </div>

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

      <form onSubmit={handleSubmit} className="card p-6 space-y-4">
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="label">Imaging Type</label>
            <select
              value={form.imaging_type}
              onChange={(e) => setForm({ ...form, imaging_type: e.target.value })}
              className="input text-xs"
            >
              <option>Chest X-Ray</option>
              <option>CT Scan Head</option>
              <option>MRI Spine</option>
              <option>Ultrasound Abdomen</option>
              <option>Echocardiogram</option>
            </select>
          </div>
          <div>
            <label className="label">Imaging Date</label>
            <input
              type="date"
              value={form.imaging_date}
              onChange={(e) => setForm({ ...form, imaging_date: e.target.value })}
              className="input text-xs"
            />
          </div>
        </div>

        <div>
          <label className="label">Radiologist Name</label>
          <input
            required
            value={form.radiologist_name}
            onChange={(e) => setForm({ ...form, radiologist_name: e.target.value })}
            className="input text-xs"
          />
        </div>

        <div>
          <label className="label">Radiologist Report Findings</label>
          <textarea
            required
            rows={4}
            value={form.report_text}
            onChange={(e) => setForm({ ...form, report_text: e.target.value })}
            className="input text-xs font-mono"
          />
        </div>

        <button
          type="submit"
          disabled={saving}
          className="btn-primary bg-accent-600 hover:bg-accent-700 w-full text-xs py-2.5"
        >
          {saving ? "Saving Report..." : "Record Imaging Report"}
        </button>
      </form>
    </div>
  );
}
