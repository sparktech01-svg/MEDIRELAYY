"use client";

import { useEffect, useState } from "react";
import { Pill, Plus, Trash2, Search } from "lucide-react";
import { searchPatientByMR, fetchDoctors, addPrescriptionWithMedicines } from "@/lib/api";
import type { Patient, Doctor } from "@/types";
import { Toast } from "@/components/ui";

interface MedRow {
  medicine_name: string;
  dosage: string;
  frequency: string;
  morning: boolean;
  afternoon: boolean;
  night: boolean;
  food_instruction: string;
  duration: string;
  start_date: string;
  end_date: string;
  instructions: string;
}

export default function HospitalPrescriptions() {
  const [patientMR, setPatientMR] = useState("MR-1001");
  const [patient, setPatient] = useState<Patient | null>(null);
  const [doctors, setDoctors] = useState<Doctor[]>([]);
  const [doctorId, setDoctorId] = useState("");
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const [meds, setMeds] = useState<MedRow[]>([
    {
      medicine_name: "Amlodipine",
      dosage: "5 mg",
      frequency: "Once daily",
      morning: true,
      afternoon: false,
      night: false,
      food_instruction: "After food",
      duration: "30 days",
      start_date: new Date().toISOString().slice(0, 10),
      end_date: new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10),
      instructions: "Take at 8 AM",
    },
  ]);

  useEffect(() => {
    async function init() {
      const p = await searchPatientByMR("MR-1001");
      setPatient(p);
      const docs = await fetchDoctors("HOSP-001");
      setDoctors(docs);
      if (docs.length > 0) setDoctorId(docs[0].id);
    }
    init();
  }, []);

  const addMedRow = () => {
    setMeds([
      ...meds,
      {
        medicine_name: "",
        dosage: "",
        frequency: "Once daily",
        morning: true,
        afternoon: false,
        night: false,
        food_instruction: "After food",
        duration: "14 days",
        start_date: new Date().toISOString().slice(0, 10),
        end_date: new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10),
        instructions: "",
      },
    ]);
  };

  const removeMedRow = (idx: number) => {
    setMeds(meds.filter((_, i) => i !== idx));
  };

  const updateMed = (idx: number, field: keyof MedRow, val: any) => {
    const updated = [...meds];
    updated[idx] = { ...updated[idx], [field]: val };
    setMeds(updated);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!patient) return alert("Select patient first");
    setSaving(true);
    try {
      const doc = doctors.find((d) => d.id === doctorId);
      await addPrescriptionWithMedicines({
        patient_id: patient.id,
        medi_relay_id: patient.medi_relay_id,
        hospital_id: "HOSP-001",
        doctor_id: doctorId,
        doctor_name: doc?.name || "Dr. Staff",
        prescription_date: new Date().toISOString().slice(0, 10),
        notes,
        document_url: null,
        medicines: meds,
      });

      setToast("Prescription issued & mobile reminders generated!");
      setTimeout(() => setToast(null), 3000);
    } catch {
      alert("Failed to issue prescription");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6 max-w-3xl mx-auto">
      {toast && <Toast message={toast} />}

      <div>
        <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Issue Prescription</h1>
        <p className="text-xs text-slate-500">
          Prescribe medications with auto-generated patient dosage reminders
        </p>
      </div>

      {/* Patient lookup bar */}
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

      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="card p-4 grid grid-cols-2 gap-3">
          <div>
            <label className="label">Prescribing Doctor</label>
            <select
              value={doctorId}
              onChange={(e) => setDoctorId(e.target.value)}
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
            <label className="label">Clinical Notes</label>
            <input
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Post-consultation follow-up"
              className="input text-xs"
            />
          </div>
        </div>

        {/* Medicines List */}
        <div className="space-y-3">
          <div className="flex items-center justify-between px-1">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-600">
              Medicines & Schedule
            </span>
            <button
              type="button"
              onClick={addMedRow}
              className="btn-secondary text-xs py-1.5 px-3 flex items-center gap-1.5"
            >
              <Plus className="w-3.5 h-3.5" /> Add Drug
            </button>
          </div>

          {meds.map((m, idx) => (
            <div key={idx} className="card p-4 space-y-3 border-slate-200">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-primary-700">Medicine #{idx + 1}</span>
                {meds.length > 1 && (
                  <button
                    type="button"
                    onClick={() => removeMedRow(idx)}
                    className="text-slate-400 hover:text-error-600 p-1"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              <div className="grid grid-cols-3 gap-2">
                <input
                  required
                  placeholder="Medicine name"
                  value={m.medicine_name}
                  onChange={(e) => updateMed(idx, "medicine_name", e.target.value)}
                  className="input text-xs"
                />
                <input
                  required
                  placeholder="Dosage (e.g. 500 mg)"
                  value={m.dosage}
                  onChange={(e) => updateMed(idx, "dosage", e.target.value)}
                  className="input text-xs"
                />
                <input
                  placeholder="Duration (e.g. 30 days)"
                  value={m.duration}
                  onChange={(e) => updateMed(idx, "duration", e.target.value)}
                  className="input text-xs"
                />
              </div>

              {/* Time slot toggles for auto-reminders */}
              <div className="flex items-center gap-4 text-xs font-medium text-slate-700 pt-1">
                <span>Reminder Schedule:</span>
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={m.morning}
                    onChange={(e) => updateMed(idx, "morning", e.target.checked)}
                    className="rounded text-primary-600"
                  />
                  <span>Morning (8:00 AM)</span>
                </label>
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={m.afternoon}
                    onChange={(e) => updateMed(idx, "afternoon", e.target.checked)}
                    className="rounded text-primary-600"
                  />
                  <span>Afternoon (1:00 PM)</span>
                </label>
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={m.night}
                    onChange={(e) => updateMed(idx, "night", e.target.checked)}
                    className="rounded text-primary-600"
                  />
                  <span>Night (8:00 PM)</span>
                </label>
              </div>
            </div>
          ))}
        </div>

        <button
          type="submit"
          disabled={saving}
          className="btn-primary bg-success-600 hover:bg-success-700 w-full text-xs py-2.5 mt-4"
        >
          {saving ? "Generating Reminders..." : "Issue Prescription & Create Reminders"}
        </button>
      </form>
    </div>
  );
}
