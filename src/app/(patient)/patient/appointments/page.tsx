"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { fetchAppointments, formatDate } from "@/lib/api";
import type { Appointment } from "@/types";
import { Spinner } from "@/components/ui";

export default function AppointmentsPage() {
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function load() {
      try {
        const mri = localStorage.getItem("medirelay_current_mri") || "MR-1001";
        const appts = await fetchAppointments(mri);
        setAppointments(appts);
      } finally {
        setLoading(false);
      }
    }
    load();
  }, []);

  if (loading) {
    return (
      <div className="min-h-[70vh] flex flex-col items-center justify-center p-6">
        <Spinner className="w-8 h-8 text-primary" />
        <p className="text-xs text-light-on-surface-variant mt-2">Loading appointments schedule...</p>
      </div>
    );
  }

  const upcoming = appointments.filter((a) => a.status === "scheduled");
  const past = appointments.filter((a) => a.status !== "scheduled");

  const today = new Date();
  const monthYear = today.toLocaleDateString("en-US", { month: "long", year: "numeric" });
  const weekDays = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(today);
    d.setDate(today.getDate() - today.getDay() + i + 1);
    return {
      label: d.toLocaleDateString("en-US", { weekday: "short" }),
      date: d.getDate(),
      isToday: d.toDateString() === today.toDateString(),
    };
  });

  return (
    <div className="px-4 sm:px-6 pt-5 pb-6 space-y-5">
      <div>
        <h1 className="font-headline font-bold text-xl text-light-on-surface leading-tight">Appointments</h1>
        <p className="text-xs text-light-on-surface-variant">Consultations &amp; Care Visits</p>
      </div>

      {/* Calendar Strip View */}
      <section className="bg-light-surface border border-light-outline/80 rounded-2xl p-4 shadow-sm">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            <span className="font-headline font-bold text-sm text-light-on-surface">Care Calendar</span>
            <span className="text-xs text-primary font-semibold bg-primary-container px-2 py-0.5 rounded-full">
              {monthYear}
            </span>
          </div>
        </div>

        <div className="grid grid-cols-7 gap-1.5 text-center text-xs">
          {weekDays.map((d) => (
            <div
              key={d.label}
              className={`p-2 rounded-xl ${
                d.isToday
                  ? "bg-primary text-on-primary font-bold shadow-sm"
                  : "text-light-on-surface-variant font-medium bg-light-surface-container-low"
              }`}
            >
              <span className="text-[10px] block">{d.label}</span>
              <span className="font-bold text-sm">{d.date}</span>
            </div>
          ))}
        </div>
      </section>

      {/* Upcoming Visits */}
      <section className="space-y-3">
        <h3 className="font-headline font-bold text-sm text-light-on-surface">Upcoming Encounters</h3>
        {upcoming.length === 0 ? (
          <div className="bg-light-surface border border-light-outline/70 rounded-2xl p-5 text-center text-xs text-light-on-surface-variant">
            No upcoming appointments scheduled.
          </div>
        ) : (
          upcoming.map((appt) => (
            <div
              key={appt.id}
              className="bg-light-surface border-2 border-primary/25 rounded-2xl p-4 shadow-sm space-y-3 relative overflow-hidden"
            >
              <div className="flex items-start justify-between">
                <div>
                  <span className="inline-flex items-center gap-1 text-[11px] font-bold text-primary bg-primary-container px-2.5 py-0.5 rounded-full mb-1.5">
                    <span className="w-1.5 h-1.5 rounded-full bg-primary animate-ping" /> Confirmed Visit
                  </span>
                  <h4 className="font-headline font-bold text-base text-light-on-surface">{appt.purpose}</h4>
                  <p className="text-xs text-light-on-surface-variant mt-0.5">
                    {appt.doctor_name || "Dr. Rahul Nair"} • Metro General Hospital
                  </p>
                </div>
                <div className="text-right">
                  <span className="text-xs font-mono font-bold text-primary block">
                    {formatDate(appt.appointment_date)}
                  </span>
                  <span className="text-[11px] text-light-on-surface-variant">{appt.appointment_time || "10:30 AM"}</span>
                </div>
              </div>

              <div className="pt-3 border-t border-light-surface-container flex items-center justify-between text-xs">
                <span className="text-light-on-surface-variant text-[11px]">
                  {appt.instructions || "Bring previous prescription & lab reports"}
                </span>
                <span className="text-[10px] bg-success-container text-success font-bold px-2 py-0.5 rounded-full">
                  Confirmed
                </span>
              </div>
            </div>
          ))
        )}
      </section>

      {/* Past Visits */}
      {past.length > 0 && (
        <section className="space-y-3">
          <h3 className="font-headline font-bold text-sm text-light-on-surface">Past Consultations</h3>
          {past.map((appt) => (
            <div
              key={appt.id}
              className="bg-light-surface border border-light-outline/70 rounded-2xl p-3.5 flex items-center justify-between text-xs shadow-xs"
            >
              <div>
                <p className="font-bold text-light-on-surface">{appt.purpose}</p>
                <p className="text-[11px] text-light-on-surface-variant">
                  {appt.doctor_name} • {formatDate(appt.appointment_date)}
                </p>
              </div>
              <span className="text-[10px] uppercase font-bold text-light-on-surface-variant bg-light-surface-container px-2 py-0.5 rounded">
                {appt.status}
              </span>
            </div>
          ))}
        </section>
      )}
    </div>
  );
}
