"use client";

import { useEffect, useState } from "react";
import { Stethoscope, Check, Search } from "lucide-react";
import { searchPatientByMR, fetchDoctors, addConsultation } from "@/lib/api";
import type { Patient, Doctor } from "@/types";
import { Toast } from "@/components/ui";

export default function HospitalConsultations() {
  const [patientMR, setPatientMR] = useState("MR-1001");
  const [patient, setPatient] = useState<Patient | null>(null);
  const [doctors, setDoctors] = useState<Doctor[]>([]);
  const [toast, setToast] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [form, setForm] = useState({
    doctor_id: "",
    consultation_date: new Date().toISOString().slice(0, 10),
    symptoms: "",
    diagnosis: "",
    observations: "",
    treatment_advice: "",
    follow_up_recommendation: "",
    next_appointment_date: "",
  });

  useEffect(() => {
    async function load() {
      const p = await searchPatientByMR("MR-1001");
      setPatient(p);
      const docs = await fetchDoctors("HOSP-001");
      setDoctors(docs);
      if (docs.length > 0) setForm((prev) => ({ ...prev, doctor_id: docs[0].id }));
    }
    load();
  }, []);

  const handlePatientLookup = async () => {
    const p = await searchPatientByMR(patientMR);
    setPatient(p);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!patient) return alert("Select a valid patient first.");
    setSaving(true);
    try {
      const doctor = doctors.find((d) => d.id === form.doctor_id);
      await addConsultation({
        patient_id: patient.id,
        medi_relay_id: patient.medi_relay_id,
        hospital_id: "HOSP-001",
        doctor_id: form.doctor_id,
        doctor_name: doctor?.name || "Dr. Staff",
        consultation_date: form.consultation_date,
        symptoms: form.symptoms,
        diagnosis: form.diagnosis,
        observations: form.observations,
        treatment_advice: form.treatment_advice,
        follow_up_recommendation: form.follow_up_recommendation,
        next_appointment_date: form.next_appointment_date || null,
      });

      setToast("Consultation recorded and patient timeline updated!");
      setTimeout(() => setToast(null), 3000);
      setForm((prev) => ({
        ...prev,
        symptoms: "",
        diagnosis: "",
        observations: "",
        treatment_advice: "",
      }));
    } catch {
      alert("Failed to save consultation");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6 max-w-2xl mx-auto">
      {toast && <Toast message={toast} />}

      <div>
        <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Record Consultation</h1>
        <p className="text-xs text-slate-500">Document clinical diagnosis and treatment plan</p>
      </div>

      {/* Patient selector */}
      <div className="card p-4 flex items-center gap-3">
        <input
          value={patientMR}
          onChange={(e) => setPatientMR(e.target.value.toUpperCase())}
          placeholder="MR-1001"
          className="input font-mono w-48 uppercase text-xs"
        />
        <button onClick={handlePatientLookup} className="btn-secondary text-xs py-2 px-3">
          <Search className="w-3.5 h-3.5" /> Lookup
        </button>
        {patient && (
          <span className="text-xs font-bold text-slate-800">
            {patient.full_name} ({patient.blood_group})
          </span>
        )}
      </div>

      <form onSubmit={handleSubmit} className="card p-6 space-y-4">
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="label">Consulting Doctor</label>
            <select
              value={form.doctor_id}
              onChange={(e) => setForm({ ...form, doctor_id: e.target.value })}
              className="input text-xs"
            >
              {doctors.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name} ({d.specialization})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="label">Date</label>
            <input
              type="date"
              value={form.consultation_date}
              onChange={(e) => setForm({ ...form, consultation_date: e.target.value })}
              className="input text-xs"
            />
          </div>
        </div>

        <div>
          <label className="label">Symptoms Reported</label>
          <input
            required
            value={form.symptoms}
            onChange={(e) => setForm({ ...form, symptoms: e.target.value })}
            placeholder="Headache, elevated BP 140/90, fatigue"
            className="input text-xs"
          />
        </div>

        <div>
          <label className="label">Diagnosis</label>
          <input
            required
            value={form.diagnosis}
            onChange={(e) => setForm({ ...form, diagnosis: e.target.value })}
            placeholder="Hypertension Stage 1"
            className="input text-xs font-semibold"
          />
        </div>

        <div>
          <label className="label">Clinical Observations</label>
          <textarea
            rows={2}
            value={form.observations}
            onChange={(e) => setForm({ ...form, observations: e.target.value })}
            placeholder="Chest clear, heart sounds normal"
            className="input text-xs"
          />
        </div>

        <div>
          <label className="label">Treatment & Medical Advice</label>
          <textarea
            rows={2}
            value={form.treatment_advice}
            onChange={(e) => setForm({ ...form, treatment_advice: e.target.value })}
            placeholder="Low sodium diet, brisk walking 30 min daily"
            className="input text-xs"
          />
        </div>

        <button type="submit" disabled={saving} className="btn-primary bg-accent-600 hover:bg-accent-700 w-full text-xs py-2.5">
          {saving ? "Saving Consultation..." : "Save & Update Patient Timeline"}
        </button>
      </form>
    </div>
  );
}
