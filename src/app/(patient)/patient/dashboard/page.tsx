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
  AdmissionConversationSummary,
  MedicalBill,
  OpdRegistration,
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
  const [admissions, setAdmissions] = useState<AdmissionConversationSummary[]>([]);
  const [bills, setBills] = useState<MedicalBill[]>([]);
  const [opdTokens, setOpdTokens] = useState<OpdRegistration[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function loadData() {
      try {
        const mri = localStorage.getItem("medirelay_current_mri") || "MR-1001";
        const p = await fetchPatientByMediRelayId(mri);
        setPatient(p);

        if (p) {
          const [rem, appt, tl, cons, presc, l, img, admRes, billRes, opdRes] = await Promise.all([
            fetchReminders(p.medi_relay_id),
            fetchAppointments(p.medi_relay_id),
            fetchTimeline(p.medi_relay_id),
            fetchConsultations(p.medi_relay_id),
            fetchPrescriptions(p.medi_relay_id),
            fetchLabReports(p.medi_relay_id),
            fetchImagingReports(p.medi_relay_id),
            fetch("/api/admissions?portal=patient", { cache: "no-store" })
              .then((r) => r.json())
              .catch(() => null),
            fetch("/api/billing?portal=patient", { cache: "no-store" })
              .then((r) => r.json())
              .catch(() => null),
            fetch("/api/opd/registrations?portal=patient", { cache: "no-store" })
              .then((r) => r.json())
              .catch(() => null),
          ]);
          setReminders(rem);
          setAppointments(appt);
          setTimeline(tl);
          setConsultations(cons);
          setPrescriptions(presc);
          setLabs(l);
          setImaging(img);
          if (admRes?.ok) {
            setAdmissions(admRes.conversations || []);
          }
          if (billRes?.ok) {
            setBills(billRes.bills || []);
          }
          if (opdRes?.ok) {
            setOpdTokens(opdRes.registrations || []);
          }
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
        <Spinner className="w-8 h-8 text-[#2878C8]" />
        <p className="text-xs text-[#64748B] mt-2 font-medium">Syncing health history...</p>
      </div>
    );
  }

  const firstName = patient?.full_name ? patient.full_name.split(" ")[0] : "Priya";
  const activeAdmissions = admissions.filter(
    (a) => a.conversation_status === "active" && a.admission_status === "admitted"
  );
  const totalChatUnread = admissions.reduce((acc, a) => acc + (a.unread_count || 0), 0);
  const pendingBills = bills.filter((b) => b.payment_status !== "Paid");
  const totalBalanceDue = bills.reduce((acc, b) => acc + Number(b.balance_due || 0), 0);
  const activeOpdTokens = opdTokens.filter(
    (t) => t.queue_status === "Waiting" || t.queue_status === "In Consultation"
  );

  const quickTiles = [
    {
      href: "/patient/timeline",
      title: "My Medical Timeline",
      subtitle: `${timeline.length} events`,
      icon: "calendar_month",
    },
    {
      href: "/patient/records",
      title: "Reports (Lab, Imaging)",
      subtitle: `${labs.length + imaging.length} verified`,
      icon: "description",
    },
    {
      href: "/patient/prescriptions",
      title: "Prescriptions & Medications",
      subtitle: `${prescriptions.length} active Rx`,
      icon: "medication",
    },
    {
      href: "/patient/summary",
      title: "AI Health Summary",
      subtitle: "RAG grounded",
      icon: "auto_awesome",
    },
    {
      href: "/patient/handoff",
      title: "Handoff Reports",
      subtitle: "AI continuity summary",
      icon: "assignment",
    },
    {
      href: "/patient/providers",
      title: "Connected Providers",
      subtitle: `${appointments.length} visits`,
      icon: "local_hospital",
    },
    {
      href: "/patient/chat",
      title: "Admission Chat",
      subtitle:
        activeAdmissions.length > 0
          ? `${activeAdmissions.length} active${totalChatUnread > 0 ? ` • ${totalChatUnread} unread` : ""}`
          : `${admissions.length} stay${admissions.length === 1 ? "" : "s"}`,
      icon: "forum",
    },
    {
      href: "/patient/bills",
      title: "Medical Bills",
      subtitle:
        bills.length > 0
          ? `${pendingBills.length} pending • ${bills.length} total`
          : "Invoices & billing",
      icon: "receipt_long",
    },
    {
      href: "/patient/opd",
      title: "OPD Registration",
      subtitle:
        activeOpdTokens.length > 0
          ? `Token ${activeOpdTokens[0].token_number} • ~${Math.round(Number(activeOpdTokens[0].predicted_wait_minutes || 0))}m wait`
          : "Queue & wait prediction",
      icon: "schedule",
    },
  ];

  return (
    <div className="space-y-5 pb-6">
      {/* Unified Navy-Blue Hero Greeting Card */}
      <section className="bg-gradient-to-br from-[#173B67] to-[#2878C8] text-white px-5 pt-4 pb-6 rounded-b-3xl sm:rounded-3xl sm:mx-6 sm:mt-4 shadow-md relative overflow-hidden">
        <div className="absolute -right-10 -bottom-10 w-44 h-44 bg-white/5 rounded-full blur-2xl pointer-events-none" />
        <div className="relative z-10 flex items-start justify-between gap-3">
          <div>
            <h1 className="font-headline text-xl sm:text-2xl font-bold tracking-tight">
              Hi, {firstName}
            </h1>
            <p className="font-mono text-xs text-[#EAF3FC] mt-0.5">
              MediRelay ID: <span className="font-bold text-white">{patient?.medi_relay_id || "MR-1001"}</span>
            </p>
            <div className="flex flex-wrap items-center gap-2 mt-3">
              <span className="bg-white/15 border border-white/20 text-white font-mono text-[11px] font-semibold px-2.5 py-0.5 rounded-full">
                Blood: {patient?.blood_group || "O+"}
              </span>
              <span className="bg-white/15 border border-white/20 text-white text-[11px] font-medium px-2.5 py-0.5 rounded-full">
                {patient?.gender || "Female"} • Age {calculateAge(patient?.date_of_birth || "1992-05-14")}
              </span>
              <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-200 bg-emerald-500/20 border border-emerald-300/30 px-2.5 py-0.5 rounded-full">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-300 animate-pulse" /> Synced
              </span>
            </div>
          </div>

          <Link
            href="/patient/profile"
            className="flex items-center gap-1 bg-white/15 hover:bg-white/25 text-white text-xs font-semibold px-3 py-1.5 rounded-xl backdrop-blur-sm transition shrink-0"
          >
            <span>Profile</span>
            <span className="material-symbols-outlined text-[16px]">chevron_right</span>
          </Link>
        </div>

        {/* Allergy Banner */}
        {patient?.known_allergies && patient.known_allergies !== "None" && (
          <div className="mt-4 pt-2.5 border-t border-white/15 flex items-center gap-2 text-xs text-amber-200">
            <span className="material-symbols-outlined text-[16px] text-amber-300">warning</span>
            <span>Known Allergy Alert: {patient.known_allergies}</span>
          </div>
        )}
      </section>

      <div className="px-4 sm:px-6 space-y-5">
        {/* 2x3 Quick Action Tile Grid */}
        <section aria-label="Quick health actions" className="grid grid-cols-2 gap-3">
          {quickTiles.map((tile) => (
            <Link
              key={tile.title}
              href={tile.href}
              className="focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2878C8] rounded-2xl"
            >
              <div className="bg-[#FFFFFF] border border-[#DCE7F2] hover:border-[#2878C8] rounded-2xl p-4 shadow-xs hover:shadow-md transition flex flex-col items-center text-center h-full">
                <div className="w-12 h-12 rounded-2xl flex items-center justify-center mb-2.5 bg-[#EAF3FC] text-[#2878C8]">
                  <span className="material-symbols-outlined text-[24px]">{tile.icon}</span>
                </div>
                <h2 className="font-headline font-bold text-xs sm:text-sm text-[#172B45] leading-snug">
                  {tile.title}
                </h2>
                <span className="text-[11px] text-[#64748B] font-medium mt-0.5">{tile.subtitle}</span>
              </div>
            </Link>
          ))}
        </section>

        {/* My OPD Token & Live Queue Tracking Section */}
        <section aria-label="OPD Queue Tracking">
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-1.5">
              <span className="material-symbols-outlined text-[#2878C8] text-[20px]">schedule</span>
              <h3 className="font-headline font-bold text-sm text-[#172B45]">
                OPD Registration &amp; Live Queue
              </h3>
            </div>
            <Link href="/patient/opd" className="text-xs font-semibold text-[#2878C8] hover:text-[#173B67] hover:underline flex items-center gap-0.5">
              <span>{activeOpdTokens.length > 0 ? "Track Queue" : "Register OPD"}</span>
              <span className="material-symbols-outlined text-[14px]">arrow_forward</span>
            </Link>
          </div>

          {activeOpdTokens.length > 0 ? (
            <div className="bg-[#FFFFFF] border-2 border-[#DCE7F2] rounded-2xl p-4 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="space-y-1 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-mono text-xs font-bold bg-[#173B67] text-white px-2.5 py-0.5 rounded-full">
                    {activeOpdTokens[0].token_number}
                  </span>
                  <span className="text-[10px] font-bold bg-[#EAF3FC] text-[#2878C8] border border-[#DCE7F2] px-2 py-0.5 rounded-full">
                    {activeOpdTokens[0].queue_status}
                  </span>
                </div>
                <h4 className="font-headline font-bold text-sm text-[#172B45] truncate">
                  {activeOpdTokens[0].doctor_name} • {activeOpdTokens[0].department_name}
                </h4>
                <p className="text-[11px] text-[#64748B]">
                  {activeOpdTokens[0].hospital_name} •{" "}
                  {activeOpdTokens[0].queue_status === "In Consultation"
                    ? "Your consultation is underway"
                    : `${activeOpdTokens[0].patients_ahead_count} ahead • Est. wait ~${Math.round(Number(activeOpdTokens[0].predicted_wait_minutes || 0))} min`}
                </p>
              </div>

              <Link
                href="/patient/opd"
                className="bg-[#2878C8] hover:bg-[#173B67] text-white font-bold px-4 py-2.5 rounded-xl text-xs shadow-xs text-center transition shrink-0"
              >
                Live Queue Tracking
              </Link>
            </div>
          ) : (
            <div className="bg-[#FFFFFF] border border-[#DCE7F2] rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs">
              <div className="text-xs">
                <p className="font-bold text-[#172B45]">Book Doctor-Wise OPD Queue Token</p>
                <p className="text-[11px] text-[#64748B] mt-0.5">
                  Select hospital, department &amp; doctor to view real-time estimated wait times.
                </p>
              </div>
              <Link
                href="/patient/opd"
                className="bg-[#EAF3FC] hover:bg-[#DCE7F2] text-[#173B67] font-bold px-3.5 py-2 rounded-xl text-xs transition text-center shrink-0"
              >
                Register for OPD
              </Link>
            </div>
          )}
        </section>

        {/* Admission Chat Section (Active & Previous Hospital Stays) */}
        <section aria-label="Admission Chat">
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-1.5">
              <span className="material-symbols-outlined text-[#2878C8] text-[20px]">forum</span>
              <h3 className="font-headline font-bold text-sm text-[#172B45]">Admission Chat</h3>
              {totalChatUnread > 0 && (
                <span className="bg-rose-500 text-white text-[10px] font-bold px-2 py-0.5 rounded-full">
                  {totalChatUnread} unread
                </span>
              )}
            </div>
            <Link href="/patient/chat" className="text-xs font-semibold text-[#2878C8] hover:text-[#173B67] hover:underline flex items-center gap-0.5">
              <span>{admissions.length > 0 ? "All Chats" : "Open"}</span>
              <span className="material-symbols-outlined text-[14px]">arrow_forward</span>
            </Link>
          </div>

          {activeAdmissions.length > 0 ? (
            <div className="space-y-2.5">
              {activeAdmissions.map((adm) => (
                <div
                  key={adm.conversation_id}
                  className="bg-[#FFFFFF] border-2 border-[#DCE7F2] rounded-2xl p-4 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="inline-flex items-center gap-1 text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 px-2 py-0.5 rounded-full">
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" /> Active Admission
                      </span>
                      <span className="font-mono text-[11px] font-bold text-[#173B67] bg-[#EAF3FC] px-2 py-0.5 rounded-full">
                        {adm.admission_code}
                      </span>
                      {adm.unread_count > 0 && (
                        <span className="bg-rose-500 text-white text-[10px] font-bold px-2 py-0.5 rounded-full">
                          {adm.unread_count} new
                        </span>
                      )}
                    </div>
                    <h4 className="font-headline font-bold text-sm text-[#172B45] truncate">
                      {adm.hospital_name}
                    </h4>
                    <p className="text-[11px] text-[#64748B]">
                      Admitted {formatDate(adm.admission_date)}
                      {adm.expected_discharge_date
                        ? ` • Expected discharge: ${formatDate(adm.expected_discharge_date)}`
                        : ""}
                    </p>
                  </div>

                  <Link
                    href={`/patient/chat?conversation=${adm.conversation_id}`}
                    className="bg-[#2878C8] hover:bg-[#173B67] text-white font-bold px-4 py-2.5 rounded-xl text-xs shadow-xs text-center transition shrink-0"
                  >
                    Open Admission Chat
                  </Link>
                </div>
              ))}
            </div>
          ) : (
            <div className="bg-[#FFFFFF] border border-[#DCE7F2] rounded-2xl p-4 flex items-center justify-between gap-3 shadow-xs">
              <div className="text-xs">
                <p className="font-bold text-[#172B45]">
                  {admissions.length > 0
                    ? `${admissions.length} Previous Admission Conversation${admissions.length > 1 ? "s" : ""}`
                    : "No Active Hospital Admission"}
                </p>
                <p className="text-[11px] text-[#64748B] mt-0.5">
                  {admissions.length > 0
                    ? "View read-only chat history from past hospital stays."
                    : "A hospital chat activates automatically when a hospital admits you."}
                </p>
              </div>
              <Link
                href="/patient/chat"
                className="bg-[#EAF3FC] hover:bg-[#DCE7F2] text-[#173B67] font-bold px-3.5 py-2 rounded-xl text-xs transition shrink-0"
              >
                View History
              </Link>
            </div>
          )}
        </section>

        {/* Medical Bills Section */}
        <section aria-label="Medical Bills">
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-1.5">
              <span className="material-symbols-outlined text-[#2878C8] text-[20px]">receipt_long</span>
              <h3 className="font-headline font-bold text-sm text-[#172B45]">Medical Bills</h3>
              {pendingBills.length > 0 && (
                <span className="bg-amber-50 text-amber-800 border border-amber-200 text-[10px] font-bold px-2 py-0.5 rounded-full">
                  {pendingBills.length} pending
                </span>
              )}
            </div>
            <Link href="/patient/bills" className="text-xs font-semibold text-[#2878C8] hover:text-[#173B67] hover:underline flex items-center gap-0.5">
              <span>View All Bills</span>
              <span className="material-symbols-outlined text-[14px]">arrow_forward</span>
            </Link>
          </div>

          <div className="bg-[#FFFFFF] border border-[#DCE7F2] rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs">
            <div className="text-xs space-y-0.5">
              <p className="font-bold text-[#172B45]">
                {bills.length === 0
                  ? "No Medical Bills Recorded"
                  : pendingBills.length > 0
                  ? `₹${totalBalanceDue.toLocaleString("en-IN", { minimumFractionDigits: 2 })} pending across ${pendingBills.length} bill(s)`
                  : `All ${bills.length} bill(s) settled`}
              </p>
              <p className="text-[11px] text-[#64748B]">
                Access itemized charges and download private invoice PDFs across hospitals.
              </p>
            </div>
            <Link
              href="/patient/bills"
              className="bg-[#EAF3FC] hover:bg-[#DCE7F2] text-[#173B67] font-bold px-3.5 py-2 rounded-xl text-xs transition text-center shrink-0"
            >
              Open Medical Bills
            </Link>
          </div>
        </section>

        {/* AI Health Summary & Grounded RAG Assistant */}
        <section id="ai-health-summary">
          <PatientHealthRagChat
            mediRelayId={patient?.medi_relay_id || "MR-1001"}
            patientName={patient?.full_name || "Patient"}
          />
        </section>

        {/* 4-Stat Metric Overview Card */}
        <section className="bg-[#FFFFFF] border border-[#DCE7F2] rounded-2xl p-4 shadow-xs">
          <div className="grid grid-cols-4 divide-x divide-[#DCE7F2] text-center">
            <Link href="/patient/records" className="px-1 hover:opacity-80 transition">
              <span className="material-symbols-outlined text-[#2878C8] text-[22px] mb-1">stethoscope</span>
              <p className="font-headline font-bold text-lg text-[#172B45] leading-none">{consultations.length}</p>
              <p className="text-[10px] font-semibold text-[#64748B] uppercase mt-1">Consults</p>
            </Link>

            <Link href="/patient/prescriptions" className="px-1 hover:opacity-80 transition">
              <span className="material-symbols-outlined text-[#173B67] text-[22px] mb-1">pill</span>
              <p className="font-headline font-bold text-lg text-[#172B45] leading-none">{prescriptions.length}</p>
              <p className="text-[10px] font-semibold text-[#64748B] uppercase mt-1">Active Rx</p>
            </Link>

            <Link href="/patient/labs" className="px-1 hover:opacity-80 transition">
              <span className="material-symbols-outlined text-[#2878C8] text-[22px] mb-1">biotech</span>
              <p className="font-headline font-bold text-lg text-[#172B45] leading-none">{labs.length}</p>
              <p className="text-[10px] font-semibold text-[#64748B] uppercase mt-1">Lab Tests</p>
            </Link>

            <Link href="/patient/imaging" className="px-1 hover:opacity-80 transition">
              <span className="material-symbols-outlined text-[#173B67] text-[22px] mb-1">radiology</span>
              <p className="font-headline font-bold text-lg text-[#172B45] leading-none">{imaging.length}</p>
              <p className="text-[10px] font-semibold text-[#64748B] uppercase mt-1">Imaging</p>
            </Link>
          </div>
        </section>

        {/* Today's Medicine Schedule Section */}
        <section>
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-1.5">
              <span className="material-symbols-outlined text-[#2878C8] text-[20px]">alarm</span>
              <h3 className="font-headline font-bold text-sm text-[#172B45]">Today&apos;s Medicine Schedule</h3>
            </div>
            <Link href="/patient/prescriptions" className="text-xs font-semibold text-[#2878C8] hover:text-[#173B67] hover:underline flex items-center gap-0.5">
              <span>View All Rx</span>
              <span className="material-symbols-outlined text-[14px]">arrow_forward</span>
            </Link>
          </div>

          {reminders.length === 0 ? (
            <div className="bg-[#FFFFFF] border border-[#DCE7F2] rounded-2xl p-5 text-center text-xs text-[#64748B]">
              No pending doses scheduled for today.
            </div>
          ) : (
            <div className="space-y-3">
              {reminders.map((rem) => (
                <div
                  key={rem.id}
                  className="bg-[#FFFFFF] border border-[#DCE7F2] rounded-2xl p-4 shadow-xs space-y-3"
                >
                  <div className="flex items-center justify-between border-b border-[#DCE7F2] pb-2">
                    <div className="flex items-center gap-2">
                      <span className="bg-[#EAF3FC] text-[#173B67] text-[10px] font-bold px-2 py-0.5 rounded-lg flex items-center gap-1">
                        <span className="material-symbols-outlined text-[12px]">wb_sunny</span>
                        {rem.schedule_label?.toUpperCase() || "DAILY"} • {rem.scheduled_time}
                      </span>
                      <span className="text-[11px] text-[#64748B]">{rem.food_instruction || "After food"}</span>
                    </div>
                    <span className="text-[11px] font-semibold text-[#2878C8]">Scheduled</span>
                  </div>

                  <div className="flex items-start justify-between">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-xl bg-[#EAF3FC] text-[#2878C8] flex items-center justify-center shrink-0">
                        <span className="material-symbols-outlined text-[24px]">pill</span>
                      </div>
                      <div>
                        <h4 className="font-headline font-bold text-sm text-[#172B45]">{rem.medicine_name}</h4>
                        <p className="text-xs font-mono text-[#64748B]">{rem.dosage} • Oral</p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => handleMedicineResponse(rem, "skipped")}
                        className="px-2.5 py-1.5 rounded-xl border border-[#DCE7F2] text-[#64748B] hover:bg-[#F5F9FE] text-xs font-semibold transition"
                      >
                        Skip
                      </button>
                      <button
                        onClick={() => handleMedicineResponse(rem, "taken")}
                        className="bg-[#2878C8] text-white hover:bg-[#173B67] px-3 py-1.5 rounded-xl text-xs font-semibold shadow-xs flex items-center gap-1 transition"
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
                <span className="material-symbols-outlined text-[#2878C8] text-[20px]">calendar_month</span>
                <h3 className="font-headline font-bold text-sm text-[#172B45]">Upcoming Visit</h3>
              </div>
              <Link href="/patient/appointments" className="text-xs font-semibold text-[#2878C8] hover:underline">
                Appointments
              </Link>
            </div>

            <div className="bg-[#FFFFFF] border-2 border-[#DCE7F2] rounded-2xl p-4 shadow-xs relative overflow-hidden">
              <div className="flex items-start justify-between">
                <div>
                  <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#173B67] bg-[#EAF3FC] px-2.5 py-0.5 rounded-full mb-1.5">
                    <span className="w-1.5 h-1.5 rounded-full bg-[#2878C8] animate-ping" /> Confirmed Visit
                  </span>
                  <h4 className="font-headline font-bold text-base text-[#172B45]">
                    {appointments[0].purpose}
                  </h4>
                  <p className="text-xs text-[#64748B] mt-0.5">
                    {appointments[0].doctor_name || "Doctor"} • Connected Care Facility
                  </p>
                </div>
                <div className="text-right">
                  <span className="text-xs font-mono font-bold text-[#2878C8] block">
                    {formatDate(appointments[0].appointment_date)}
                  </span>
                  <span className="text-[11px] text-[#64748B]">
                    {appointments[0].appointment_time || "10:30 AM"}
                  </span>
                </div>
              </div>

              <div className="mt-3 pt-3 border-t border-[#DCE7F2] flex items-center justify-between text-xs">
                <span className="text-[#64748B] text-[11px]">
                  {appointments[0].instructions || "Bring recent prescription & lab reports"}
                </span>
                <Link
                  href="/patient/appointments"
                  className="bg-[#2878C8] hover:bg-[#173B67] text-white font-semibold px-3 py-1.5 rounded-xl shadow-xs text-xs transition"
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
              <span className="material-symbols-outlined text-[#2878C8] text-[20px]">timeline</span>
              <h3 className="font-headline font-bold text-sm text-[#172B45]">Recent Medical Timeline</h3>
            </div>
            <Link href="/patient/timeline" className="text-xs font-semibold text-[#2878C8] hover:underline">
              Full Timeline
            </Link>
          </div>

          <div className="bg-[#FFFFFF] border border-[#DCE7F2] rounded-2xl p-4 space-y-4 shadow-xs">
            {timeline.slice(0, 3).map((item, idx) => (
              <div key={item.id || idx} className="flex items-start gap-3 relative">
                <div className="w-9 h-9 rounded-xl bg-[#EAF3FC] text-[#2878C8] flex items-center justify-center shrink-0">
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
                  <div className="flex items-center justify-between gap-2">
                    <h4 className="font-headline font-bold text-xs text-[#172B45] truncate">{item.title}</h4>
                    <span className="text-[10px] font-mono text-[#64748B] shrink-0">
                      {formatDate(item.event_date)}
                    </span>
                  </div>
                  <p className="text-[11px] text-[#64748B] mt-0.5 line-clamp-1">{item.description}</p>
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>

      {/* Floating AI Voice Assistant */}
      <PatientVoiceAssistant patient={patient} recentLabs={labs} />
    </div>
  );
}
