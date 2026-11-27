"use client";

import { useEffect, useState } from "react";
import { Calendar, CheckCircle2, XCircle, Search, Clock } from "lucide-react";
import { searchPatientByMR, fetchDoctors, addAppointment, updateAppointmentStatus, formatDate } from "@/lib/api";
import type { Patient, Doctor, Appointment } from "@/types";
import { createClient } from "@/utils/supabase/client";
import { Toast, Badge } from "@/components/ui";

export default function HospitalFollowUps() {
  const supabase = createClient();
  const [patientMR, setPatientMR] = useState("MR-1001");
  const [patient, setPatient] = useState<Patient | null>(null);
  const [doctors, setDoctors] = useState<Doctor[]>([]);
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const [form, setForm] = useState({
    doctor_id: "",
    appointment_date: new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10),
    appointment_time: "10:30",
    purpose: "Cardiology follow-up review with ECG",
    instructions: "Bring previous ECG and prescription",
  });

  const loadAppointments = async () => {
    const { data } = await supabase
      .from("appointments")
      .select("*")
      .order("appointment_date", { ascending: false });
    setAppointments((data as Appointment[]) || []);
  };

  useEffect(() => {
    searchPatientByMR("MR-1001").then(setPatient);
    fetchDoctors("HOSP-001").then((docs) => {
      setDoctors(docs);
      if (docs.length > 0) setForm((prev) => ({ ...prev, doctor_id: docs[0].id }));
    });
    loadAppointments();
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!patient) return alert("Select patient");
    setSaving(true);
    try {
      const doc = doctors.find((d) => d.id === form.doctor_id);
      await addAppointment({
        patient_id: patient.id,
        medi_relay_id: patient.medi_relay_id,
        hospital_id: "HOSP-001",
        doctor_id: form.doctor_id,
        doctor_name: doc?.name || "Dr. Staff",
        appointment_date: form.appointment_date,
        appointment_time: form.appointment_time,
        purpose: form.purpose,
        instructions: form.instructions,
      });

      setToast("Appointment scheduled & patient notified!");
      setTimeout(() => setToast(null), 3000);
      loadAppointments();
    } catch {
      alert("Failed to schedule appointment");
    } finally {
      setSaving(false);
    }
  };

  const handleStatus = async (id: string, status: string) => {
    await updateAppointmentStatus(id, status);
    loadAppointments();
  };

  return (
    <div className="space-y-6 max-w-3xl mx-auto">
      {toast && <Toast message={toast} />}

      <div>
        <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Follow-up Scheduling</h1>
        <p className="text-xs text-slate-500">Book consultations and manage appointment queues</p>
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

      <form onSubmit={handleSubmit} className="card p-6 space-y-4">
        <h3 className="text-xs font-bold uppercase tracking-wider text-slate-600">
          Book New Follow-up Encounter
        </h3>

        <div className="grid grid-cols-3 gap-3">
          <div>
            <label className="label">Doctor</label>
            <select
              value={form.doctor_id}
              onChange={(e) => setForm({ ...form, doctor_id: e.target.value })}
              className="input text-xs"
            >
              {doctors.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="label">Date</label>
            <input
              type="date"
              value={form.appointment_date}
              onChange={(e) => setForm({ ...form, appointment_date: e.target.value })}
              className="input text-xs"
            />
          </div>
          <div>
            <label className="label">Time</label>
            <input
              type="time"
              value={form.appointment_time}
              onChange={(e) => setForm({ ...form, appointment_time: e.target.value })}
              className="input text-xs"
            />
          </div>
        </div>

        <div>
          <label className="label">Visit Purpose</label>
          <input
            required
            value={form.purpose}
            onChange={(e) => setForm({ ...form, purpose: e.target.value })}
            className="input text-xs"
          />
        </div>

        <div>
          <label className="label">Preparation Instructions</label>
          <input
            value={form.instructions}
            onChange={(e) => setForm({ ...form, instructions: e.target.value })}
            className="input text-xs"
          />
        </div>

        <button
          type="submit"
          disabled={saving}
          className="btn-primary bg-accent-600 hover:bg-accent-700 w-full text-xs py-2.5"
        >
          {saving ? "Scheduling..." : "Schedule Appointment & Alert Patient"}
        </button>
      </form>

      {/* Existing Appointments Queue */}
      <div className="card p-5 space-y-3">
        <h3 className="section-title text-sm">
          <Calendar className="w-4 h-4 text-primary-600" /> Scheduled Encounters ({appointments.length})
        </h3>

        <div className="divide-y divide-slate-100">
          {appointments.map((appt) => (
            <div key={appt.id} className="py-3 flex items-center justify-between text-xs">
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-bold text-slate-900">{appt.purpose}</span>
                  <Badge variant={appt.status === "completed" ? "success" : appt.status === "cancelled" ? "error" : "warning"}>
                    {appt.status || "scheduled"}
                  </Badge>
                </div>
                <p className="text-slate-500 mt-0.5">
                  Patient {appt.medi_relay_id} • {appt.doctor_name}
                </p>
                <p className="text-[10px] text-slate-400 mt-0.5">
                  {formatDate(appt.appointment_date)} at {appt.appointment_time}
                </p>
              </div>

              {appt.status === "scheduled" && (
                <div className="flex gap-1">
                  <button
                    onClick={() => handleStatus(appt.id, "completed")}
                    className="p-1.5 rounded-lg bg-success-50 text-success-700 hover:bg-success-100"
                    title="Mark Completed"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => handleStatus(appt.id, "cancelled")}
                    className="p-1.5 rounded-lg bg-error-50 text-error-700 hover:bg-error-100"
                    title="Cancel Visit"
                  >
                    <XCircle className="w-4 h-4" />
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
