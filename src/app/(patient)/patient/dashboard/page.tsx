"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  fetchPatientByMediRelayId,
  fetchReminders,
  fetchAppointments,
  fetchTimeline,
  fetchConsultations,
  fetchPrescriptions,
  fetchLabReports,
  fetchImagingReports,
  respondToReminder,
  formatDate,
  calculateAge,
} from "@/lib/api";
import type {
  Patient,
  MedicineReminder,
  Appointment,
  TimelineEntry,
  Consultation,
  Prescription,
  LabReport,
  ImagingReport,
} from "@/types";
import { Spinner } from "@/components/ui";
import { PatientVoiceAssistant } from "@/components/patient/PatientVoiceAssistant";
import { PatientHealthRagChat } from "@/components/patient/PatientHealthRagChat";

export default function PatientHomeDashboard() {
  const [patient, setPatient] = useState<Patient | null>(null);
  const [reminders, setReminders] = useState<MedicineReminder[]>([]);
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [timeline, setTimeline] = useState<TimelineEntry[]>([]);
  const [consultations, setConsultations] = useState<Consultation[]>([]);
  const [prescriptions, setPrescriptions] = useState<Prescription[]>([]);
  const [labs, setLabs] = useState<LabReport[]>([]);
  const [imaging, setImaging] = useState<ImagingReport[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function loadData() {
      try {
        const mri = localStorage.getItem("medirelay_current_mri") || "MR-1001";
        const p = await fetchPatientByMediRelayId(mri);
        setPatient(p);

        if (p) {
          const [rem, appt, tl, cons, presc, l, img] = await Promise.all([
            fetchReminders(p.medi_relay_id),
            fetchAppointments(p.medi_relay_id),
            fetchTimeline(p.medi_relay_id),
            fetchConsultations(p.medi_relay_id),
            fetchPrescriptions(p.medi_relay_id),
            fetchLabReports(p.medi_relay_id),
            fetchImagingReports(p.medi_relay_id),
          ]);
          setReminders(rem);
          setAppointments(appt);
          setTimeline(tl);
          setConsultations(cons);
          setPrescriptions(presc);
          setLabs(l);
          setImaging(img);
        }
      } catch (err) {
        console.error("Dashboard load failed", err);
      } finally {
        setLoading(false);
      }
    }
    loadData();
  }, []);

  const handleMedicineResponse = async (rem: MedicineReminder, response: "taken" | "skipped") => {
    if (!patient) return;
    await respondToReminder(rem.id, patient.id, rem.scheduled_time, response);
    setReminders(reminders.filter((r) => r.id !== rem.id));
  };

  if (loading) {
    return (
      <div className="min-h-[70vh] flex flex-col items-center justify-center p-6">
        <Spinner className="w-8 h-8 text-primary" />
        <p className="text-xs text-light-on-surface-variant mt-2 font-medium">Syncing health history...</p>
      </div>
    );
  }

  const firstName = patient?.full_name ? patient.full_name.split(" ")[0] : "Priya";
  const hour = new Date().getHours();
  const greeting = hour < 12 ? "Good Morning" : hour < 17 ? "Good Afternoon" : "Good Evening";

  return (
    <div className="px-4 sm:px-6 pt-5 pb-6 space-y-5">
      {/* Greeting & Patient Identity Card */}
      <section>
        <div className="mb-3 flex items-center justify-between">
          <div>
            <span className="text-xs font-medium text-light-on-surface-variant">Welcome back</span>
            <h1 className="font-headline text-xl sm:text-2xl font-bold text-light-on-surface">
              {greeting}, {firstName}!
            </h1>
          </div>
          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-success bg-success-container px-2.5 py-1 rounded-full">
            <span className="w-1.5 h-1.5 rounded-full bg-success animate-pulse" /> Records Synced
          </span>
        </div>

        {/* Gradient Identity Card */}
        <div className="bg-gradient-to-br from-primary via-[#145d96] to-[#0d4a7a] text-on-primary rounded-2xl p-4 shadow-md relative overflow-hidden">
          <div className="absolute -right-8 -bottom-8 w-40 h-40 bg-white/5 rounded-full blur-xl pointer-events-none" />
          <div className="flex items-start justify-between relative z-10">
            <div className="flex items-center gap-3.5">
              <div className="w-14 h-14 rounded-2xl bg-white/20 border-2 border-white/40 flex items-center justify-center font-headline font-bold text-xl text-white shadow-sm">
                {patient?.full_name ? patient.full_name.slice(0, 2).toUpperCase() : "PS"}
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="font-headline font-bold text-lg leading-snug">
                    {patient?.full_name || "Priya Sharma"}
                  </h3>
                  <span className="bg-white/20 text-white text-[10px] font-semibold px-2 py-0.5 rounded-full">
                    Verified Patient
                  </span>
                </div>
                <p className="font-mono text-xs text-white/80 tracking-wide mt-0.5">
                  MediRelay ID: <span className="font-semibold text-white">{patient?.medi_relay_id || "MR-1001"}</span>
                </p>
                <div className="flex items-center gap-2 mt-1.5">
                  <span className="bg-white/20 text-white font-mono text-[11px] font-semibold px-2 py-0.5 rounded-md">
                    Blood: {patient?.blood_group || "O+"}
                  </span>
                  <span className="text-white/80 text-xs">
                    {patient?.gender || "Female"} • Age {calculateAge(patient?.date_of_birth || "1992-05-14")}
                  </span>
                </div>
              </div>
            </div>
            <Link
              href="/patient/profile"
              className="flex items-center gap-1 bg-white/15 hover:bg-white/25 text-white text-xs font-semibold px-2.5 py-1 rounded-lg backdrop-blur-sm transition"
            >
              <span>Profile</span>
              <span className="material-symbols-outlined text-[16px]">chevron_right</span>
            </Link>
          </div>

          {/* Allergy Banner */}
          {patient?.known_allergies && patient.known_allergies !== "None" && (
            <div className="mt-3 pt-2.5 border-t border-white/15 flex items-center gap-2 text-xs text-amber-200">
              <span className="material-symbols-outlined text-[16px] text-amber-300">warning</span>
              <span>Known Allergy Alert: {patient.known_allergies}</span>
            </div>
          )}
        </div>

        {/* Patient Medical Record RAG Grounded Assistant */}
        <PatientHealthRagChat
          mediRelayId={patient?.medi_relay_id || "MR-1001"}
          patientName={patient?.full_name || "Patient"}
        />
      </section>

      {/* 4-Stat Metric Overview Card */}
      <section className="bg-light-surface border border-light-outline/70 rounded-2xl p-4 shadow-sm">
        <div className="grid grid-cols-4 divide-x divide-light-outline/60 text-center">
          <Link href="/patient/records" className="px-1 hover:opacity-80 transition">
            <span className="material-symbols-outlined text-primary text-[22px] mb-1">stethoscope</span>
            <p className="font-headline font-bold text-lg text-light-on-surface leading-none">{consultations.length}</p>
            <p className="text-[10px] font-semibold text-light-on-surface-variant uppercase mt-1">Consults</p>
          </Link>

          <Link href="/patient/prescriptions" className="px-1 hover:opacity-80 transition">
            <span className="material-symbols-outlined text-secondary text-[22px] mb-1">pill</span>
            <p className="font-headline font-bold text-lg text-light-on-surface leading-none">{prescriptions.length}</p>
            <p className="text-[10px] font-semibold text-light-on-surface-variant uppercase mt-1">Active Rx</p>
          </Link>

          <Link href="/patient/labs" className="px-1 hover:opacity-80 transition">
            <span className="material-symbols-outlined text-warning text-[22px] mb-1">biotech</span>
            <p className="font-headline font-bold text-lg text-light-on-surface leading-none">{labs.length}</p>
            <p className="text-[10px] font-semibold text-light-on-surface-variant uppercase mt-1">Lab Tests</p>
          </Link>

          <Link href="/patient/imaging" className="px-1 hover:opacity-80 transition">
            <span className="material-symbols-outlined text-primary text-[22px] mb-1">radiology</span>
            <p className="font-headline font-bold text-lg text-light-on-surface leading-none">{imaging.length}</p>
            <p className="text-[10px] font-semibold text-light-on-surface-variant uppercase mt-1">Imaging</p>
          </Link>
        </div>
      </section>

      {/* Today's Medicine Schedule Section */}
      <section>
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-1.5">
            <span className="material-symbols-outlined text-primary text-[20px]">alarm</span>
            <h3 className="font-headline font-bold text-sm text-light-on-surface">Today&apos;s Medicine Schedule</h3>
          </div>
          <Link href="/patient/prescriptions" className="text-xs font-semibold text-primary hover:underline flex items-center gap-0.5">
            <span>View All Rx</span>
            <span className="material-symbols-outlined text-[14px]">arrow_forward</span>
          </Link>
        </div>

        {reminders.length === 0 ? (
          <div className="bg-light-surface border border-light-outline/70 rounded-2xl p-5 text-center text-xs text-light-on-surface-variant">
            No pending doses scheduled for today.
          </div>
        ) : (
          <div className="space-y-3">
            {reminders.map((rem) => (
              <div
                key={rem.id}
                className="bg-light-surface border border-light-outline/70 rounded-2xl p-4 shadow-sm space-y-3"
              >
                <div className="flex items-center justify-between border-b border-light-surface-container pb-2">
                  <div className="flex items-center gap-2">
                    <span className="bg-amber-100 text-amber-800 text-[10px] font-bold px-2 py-0.5 rounded-lg flex items-center gap-1">
                      <span className="material-symbols-outlined text-[12px]">wb_sunny</span>
                      {rem.schedule_label?.toUpperCase() || "DAILY"} • {rem.scheduled_time}
                    </span>
                    <span className="text-[11px] text-light-on-surface-variant">{rem.food_instruction || "After food"}</span>
                  </div>
                  <span className="text-[11px] font-semibold text-primary">Scheduled</span>
                </div>

                <div className="flex items-start justify-between">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-primary-container text-primary flex items-center justify-center shrink-0">
                      <span className="material-symbols-outlined text-[24px]">pill</span>
                    </div>
                    <div>
                      <h4 className="font-headline font-bold text-sm text-light-on-surface">{rem.medicine_name}</h4>
                      <p className="text-xs font-mono text-light-on-surface-variant">{rem.dosage} • Oral</p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => handleMedicineResponse(rem, "skipped")}
                      className="px-2.5 py-1.5 rounded-xl border border-light-outline text-light-on-surface-variant hover:bg-light-surface-container text-xs font-semibold transition"
                    >
                      Skip
                    </button>
                    <button
                      onClick={() => handleMedicineResponse(rem, "taken")}
                      className="bg-success text-on-success hover:bg-success/90 px-3 py-1.5 rounded-xl text-xs font-semibold shadow-xs flex items-center gap-1 transition"
                    >
                      <span className="material-symbols-outlined text-[16px]">check</span>
                      <span>Take Dose</span>
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Upcoming Care Encounters */}
      {appointments.length > 0 && (
        <section>
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-1.5">
              <span className="material-symbols-outlined text-primary text-[20px]">calendar_month</span>
              <h3 className="font-headline font-bold text-sm text-light-on-surface">Upcoming Visit</h3>
            </div>
            <Link href="/patient/appointments" className="text-xs font-semibold text-primary hover:underline">
              Appointments
            </Link>
          </div>

          <div className="bg-light-surface border-2 border-primary/25 rounded-2xl p-4 shadow-sm relative overflow-hidden">
            <div className="flex items-start justify-between">
              <div>
                <span className="inline-flex items-center gap-1 text-[11px] font-bold text-primary bg-primary-container px-2.5 py-0.5 rounded-full mb-1.5">
                  <span className="w-1.5 h-1.5 rounded-full bg-primary animate-ping" /> Confirmed Visit
                </span>
                <h4 className="font-headline font-bold text-base text-light-on-surface">
                  {appointments[0].purpose}
                </h4>
                <p className="text-xs text-light-on-surface-variant mt-0.5">
                  {appointments[0].doctor_name || "Doctor"} • Metro General Hospital
                </p>
              </div>
              <div className="text-right">
                <span className="text-xs font-mono font-bold text-primary block">
                  {formatDate(appointments[0].appointment_date)}
                </span>
                <span className="text-[11px] text-light-on-surface-variant">
                  {appointments[0].appointment_time || "10:30 AM"}
                </span>
              </div>
            </div>

            <div className="mt-3 pt-3 border-t border-light-surface-container flex items-center justify-between text-xs">
              <span className="text-light-on-surface-variant text-[11px]">
                {appointments[0].instructions || "Bring recent prescription & lab reports"}
              </span>
              <Link
                href="/patient/appointments"
                className="bg-primary text-on-primary font-semibold px-3 py-1.5 rounded-xl shadow-xs text-xs"
              >
                View
              </Link>
            </div>
          </div>
        </section>
      )}

      {/* Medical Timeline Feed Preview */}
      <section>
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-1.5">
            <span className="material-symbols-outlined text-primary text-[20px]">timeline</span>
            <h3 className="font-headline font-bold text-sm text-light-on-surface">Recent Medical Timeline</h3>
          </div>
          <Link href="/patient/timeline" className="text-xs font-semibold text-primary hover:underline">
            Full Timeline
          </Link>
        </div>

        <div className="bg-light-surface border border-light-outline/70 rounded-2xl p-4 space-y-4 shadow-sm">
          {timeline.slice(0, 3).map((item, idx) => (
            <div key={item.id || idx} className="flex items-start gap-3 relative">
              <div className="w-8 h-8 rounded-xl bg-primary-container text-primary flex items-center justify-center shrink-0">
                <span className="material-symbols-outlined text-[18px]">
                  {item.event_type === "prescription"
                    ? "pill"
                    : item.event_type === "lab_report"
                    ? "biotech"
                    : item.event_type === "imaging_report"
                    ? "radiology"
                    : "stethoscope"}
                </span>
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between">
                  <h4 className="font-headline font-bold text-xs text-light-on-surface truncate">{item.title}</h4>
                  <span className="text-[10px] font-mono text-light-on-surface-variant shrink-0">
                    {formatDate(item.event_date)}
                  </span>
                </div>
                <p className="text-[11px] text-light-on-surface-variant mt-0.5 line-clamp-1">{item.description}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Floating AI Voice Assistant */}
      <PatientVoiceAssistant patient={patient} recentLabs={labs} />
    </div>
  );
}
