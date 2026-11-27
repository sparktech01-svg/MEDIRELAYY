"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { fetchPrescriptions, fetchReminders, respondToReminder, formatDate } from "@/lib/api";
import type { Prescription, MedicineReminder } from "@/types";
import { Spinner } from "@/components/ui";

export default function PrescriptionsMedicinesPage() {
  const [prescriptions, setPrescriptions] = useState<Prescription[]>([]);
  const [reminders, setReminders] = useState<MedicineReminder[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function load() {
      try {
        const mri = localStorage.getItem("medirelay_current_mri") || "MR-1001";
        const [pr, rem] = await Promise.all([
          fetchPrescriptions(mri),
          fetchReminders(mri),
        ]);
        setPrescriptions(pr);
        setReminders(rem);
      } finally {
        setLoading(false);
      }
    }
    load();
  }, []);

  const handleAction = async (rem: MedicineReminder, response: "taken" | "skipped") => {
    const patientId = rem.patient_id;
    await respondToReminder(rem.id, patientId, rem.scheduled_time, response);
    setReminders(reminders.filter((r) => r.id !== rem.id));
  };

  if (loading) {
    return (
      <div className="min-h-[70vh] flex flex-col items-center justify-center p-6">
        <Spinner className="w-8 h-8 text-primary" />
        <p className="text-xs text-light-on-surface-variant mt-2">Loading prescriptions...</p>
      </div>
    );
  }

  return (
    <div className="px-4 sm:px-6 pt-5 pb-6 space-y-5">
      {/* Records Segmented Navigation */}
      <div className="bg-light-surface-container p-1 rounded-2xl grid grid-cols-3 gap-1 text-center text-xs font-semibold">
        <Link href="/patient/labs" className="text-light-on-surface-variant py-2 rounded-xl hover:text-light-on-surface">
          Lab Reports
        </Link>
        <Link href="/patient/prescriptions" className="bg-light-surface text-primary py-2 rounded-xl shadow-xs">
          Prescriptions
        </Link>
        <Link href="/patient/imaging" className="text-light-on-surface-variant py-2 rounded-xl hover:text-light-on-surface">
          Imaging
        </Link>
      </div>

      {/* Active Prescription Card */}
      {prescriptions.length > 0 && (
        <div className="bg-gradient-to-r from-primary to-[#1976D2] text-on-primary rounded-2xl p-4 shadow-sm relative overflow-hidden">
          <div className="flex items-start justify-between relative z-10">
            <div>
              <span className="text-[11px] bg-white/20 text-white font-mono px-2 py-0.5 rounded-md">
                RX #{prescriptions[0].id.slice(0, 8).toUpperCase()}
              </span>
              <h2 className="font-headline font-bold text-base mt-1.5">Active Prescription</h2>
              <p className="text-xs text-white/90">
                Prescribed by <strong className="text-white">{prescriptions[0].doctor_name}</strong>
              </p>
              <p className="text-[11px] text-white/80">
                Facility: {prescriptions[0].hospital_id} • Date: {formatDate(prescriptions[0].prescription_date)}
              </p>
            </div>
            <div className="text-right">
              <span className="text-[10px] text-white/70 block uppercase">Active Plan</span>
              <span className="mt-1 inline-block bg-white/20 text-white text-[10px] font-semibold px-2 py-0.5 rounded-full">
                {prescriptions[0].prescription_medicines?.length || 1} Medication(s)
              </span>
            </div>
          </div>
        </div>
      )}

      {/* Today's Schedule & Adherence */}
      <section>
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-1.5">
            <span className="material-symbols-outlined text-primary text-[20px]">alarm</span>
            <h3 className="font-headline font-bold text-sm text-light-on-surface">Today&apos;s Medicine Schedule</h3>
          </div>
          <span className="text-xs font-semibold text-success bg-success-container px-2 py-0.5 rounded-full">
            {reminders.length} Scheduled
          </span>
        </div>

        {reminders.length === 0 ? (
          <div className="bg-light-surface border border-light-outline/70 rounded-2xl p-5 text-center text-xs text-light-on-surface-variant">
            All doses marked taken for today!
          </div>
        ) : (
          <div className="space-y-3">
            {reminders.map((rem) => {
              const isMorning = rem.scheduled_time < "12:00";
              const isAfternoon = rem.scheduled_time >= "12:00" && rem.scheduled_time < "17:00";

              return (
                <div
                  key={rem.id}
                  className="bg-light-surface border-2 border-primary/20 rounded-2xl p-4 shadow-sm space-y-3"
                >
                  <div className="flex items-center justify-between border-b border-light-surface-container pb-2.5">
                    <div className="flex items-center gap-2">
                      <span
                        className={`text-[11px] font-bold px-2 py-0.5 rounded-lg flex items-center gap-1 ${
                          isMorning
                            ? "bg-amber-100 text-amber-800"
                            : isAfternoon
                            ? "bg-blue-100 text-blue-800"
                            : "bg-purple-100 text-purple-800"
                        }`}
                      >
                        <span className="material-symbols-outlined text-[14px]">
                          {isMorning ? "wb_sunny" : isAfternoon ? "light_mode" : "bedtime"}
                        </span>
                        {rem.schedule_label?.toUpperCase() || "DOSE"} • {rem.scheduled_time}
                      </span>
                      <span className="text-[11px] font-semibold text-light-on-surface-variant">
                        {rem.food_instruction || "After food"}
                      </span>
                    </div>
                    <span className="text-xs font-semibold text-warning">Upcoming</span>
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
                        onClick={() => handleAction(rem, "skipped")}
                        className="px-2.5 py-1.5 rounded-xl border border-light-outline text-light-on-surface-variant hover:bg-light-surface-container text-xs font-semibold"
                      >
                        Skip
                      </button>
                      <button
                        onClick={() => handleAction(rem, "taken")}
                        className="bg-success text-on-success hover:bg-success/90 px-3 py-1.5 rounded-xl text-xs font-semibold shadow-xs flex items-center gap-1"
                      >
                        <span className="material-symbols-outlined text-[16px]">check</span>
                        <span>Take</span>
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Historical Prescriptions List */}
      <section className="space-y-3">
        <h3 className="font-headline font-bold text-sm text-light-on-surface">Prescription History</h3>
        {prescriptions.map((pr) => (
          <div key={pr.id} className="bg-light-surface border border-light-outline/70 rounded-2xl p-4 space-y-3 shadow-xs">
            <div className="flex items-center justify-between pb-2 border-b border-light-surface-container">
              <div>
                <span className="text-xs font-bold text-light-on-surface">{pr.doctor_name}</span>
                <p className="text-[10px] text-light-on-surface-variant">{formatDate(pr.prescription_date)}</p>
              </div>
              <span className="text-[10px] bg-primary-container text-primary font-bold px-2 py-0.5 rounded">
                Verified
              </span>
            </div>

            <div className="space-y-1.5">
              {pr.prescription_medicines?.map((med, i) => (
                <div key={i} className="flex items-center justify-between text-xs py-1">
                  <span className="font-semibold text-light-on-surface">{med.medicine_name}</span>
                  <span className="font-mono text-light-on-surface-variant">
                    {med.dosage} • {med.frequency}
                  </span>
                </div>
              ))}
            </div>
          </div>
        ))}
      </section>
    </div>
  );
}
