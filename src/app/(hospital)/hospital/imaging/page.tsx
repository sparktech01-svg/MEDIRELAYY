"use client";

import { useEffect, useState } from "react";
import { ImageIcon, Upload, Search, Eye } from "lucide-react";
import { searchPatientByMR, uploadImagingReport, uploadDocument } from "@/lib/api";
import type { Patient } from "@/types";
import { Toast } from "@/components/ui";
import { DocumentPreviewModal } from "@/components/ui/DocumentPreviewModal";

export default function HospitalImagingReports() {
  const [patientMR, setPatientMR] = useState("MR-1001");
  const [patient, setPatient] = useState<Patient | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [fileUrl, setFileUrl] = useState<string | null>(null);
  const [previewOpen, setPreviewOpen] = useState(false);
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

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const selected = e.target.files?.[0];
    if (!selected) return;
    setFile(selected);
    setFileUrl(URL.createObjectURL(selected));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!patient) return alert("Select patient");
    setSaving(true);
    try {
      let docPath: string | null = null;
      if (file) {
        docPath = await uploadDocument(file, patient.medi_relay_id, "imaging");
      }

      let hospId = "HOSP-001";
      try {
        const stored = localStorage.getItem("medirelay_current_hospital");
        if (stored) {
          const parsed = JSON.parse(stored);
          if (parsed.hospital_id) hospId = parsed.hospital_id;
        }
      } catch {}

      await uploadImagingReport({
        patient_id: patient.id,
        medi_relay_id: patient.medi_relay_id,
        hospital_id: hospId,
        imaging_type: form.imaging_type,
        imaging_date: form.imaging_date,
        radiologist_name: form.radiologist_name,
        report_text: form.report_text,
        document_url: docPath,
      });

      setToast("Imaging scan & report saved to patient vault!");
      setFile(null);
      setFileUrl(null);
      setTimeout(() => setToast(null), 3500);
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : "Failed to save imaging report");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6 max-w-2xl mx-auto">
      {toast && <Toast message={toast} />}

      <div>
        <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Upload Radiology Imaging</h1>
        <p className="text-xs text-slate-500">
          Upload X-Ray, CT, MRI scans to Supabase Storage and record radiologist findings
        </p>
      </div>

      <div className="card p-4 flex items-center gap-3">
        <input
          value={patientMR}
          onChange={(e) => setPatientMR(e.target.value.toUpperCase())}
          className="input font-mono w-48 text-xs uppercase"
        />
        <button
          type="button"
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

      {/* Scan Image / PDF Upload Zone */}
      <div className="card p-6 border-2 border-dashed border-[#DCE7F2] bg-[#F5F9FE] text-center relative">
        <input
          type="file"
          accept="image/*,.pdf"
          onChange={handleFileSelect}
          className="absolute inset-0 opacity-0 cursor-pointer"
        />
        <div className="flex flex-col items-center justify-center">
          <Upload className="w-8 h-8 text-[#2878C8] mb-2" />
          <p className="text-xs font-semibold text-[#172B45]">
            {file ? file.name : "Upload Radiology Scan Image (JPG/PNG) or PDF Report"}
          </p>
          <p className="text-[11px] text-[#64748B] mt-1">
            Stored securely in Supabase medical-documents bucket for patient &amp; hospital preview
          </p>
          {file && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setPreviewOpen(true);
              }}
              className="mt-3 px-3 py-1.5 rounded-xl bg-white border border-[#DCE7F2] shadow-xs text-[#2878C8] text-xs font-semibold flex items-center gap-1.5 hover:bg-[#EAF3FC] z-10 transition"
            >
              <Eye className="w-3.5 h-3.5" />
              <span>Preview Uploaded Scan</span>
            </button>
          )}
        </div>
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
            className="input text-xs"
          />
        </div>

        <button
          type="submit"
          disabled={saving}
          className="btn-primary w-full text-xs py-2.5 flex items-center justify-center gap-2"
        >
          <ImageIcon className="w-4 h-4" />
          <span>{saving ? "Uploading & Saving..." : "Save Imaging Report to Patient Vault"}</span>
        </button>
      </form>

      <DocumentPreviewModal
        isOpen={previewOpen}
        onClose={() => setPreviewOpen(false)}
        title={form.imaging_type}
        documentUrl={fileUrl}
        fileName={file?.name}
        date={form.imaging_date}
        hospitalOrLabName={form.radiologist_name}
        observations={form.report_text}
      />
    </div>
  );
}
