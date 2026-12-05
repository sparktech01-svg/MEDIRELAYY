"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { createClient } from "@/utils/supabase/client";
import {
  fetchAppointments,
  fetchConsultations,
  fetchLabReports,
  formatDate,
} from "@/lib/api";
import type { Hospital } from "@/types";
import { Spinner } from "@/components/ui";
import { Building2, Calendar, MapPin, Phone, Stethoscope, ShieldCheck } from "lucide-react";

interface ConnectedHospitalSummary extends Hospital {
  encountersCount: number;
  lastVisitDate: string | null;
  doctorsSeen: string[];
}

export default function ConnectedProvidersPage() {
  const supabase = createClient();
  const [providers, setProviders] = useState<ConnectedHospitalSummary[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function load() {
      try {
        const mri = localStorage.getItem("medirelay_current_mri") || "MR-1001";
        const [{ data: hospitals }, consults, labs, appts] = await Promise.all([
          supabase.from("hospitals").select("*").order("name", { ascending: true }),
          fetchConsultations(mri),
          fetchLabReports(mri),
          fetchAppointments(mri),
        ]);

        const list = ((hospitals as Hospital[]) || []).map((h) => {
          const hConsults = consults.filter((c) => c.hospital_id === h.hospital_id);
          const hLabs = labs.filter((l) => l.hospital_id === h.hospital_id);
          const hAppts = appts.filter((a) => a.hospital_id === h.hospital_id);

          const dates = [
            ...hConsults.map((c) => c.consultation_date),
            ...hLabs.map((l) => l.report_date).filter(Boolean),
            ...hAppts.map((a) => a.appointment_date),
          ].filter(Boolean) as string[];

          dates.sort((a, b) => (a < b ? 1 : -1));

          const docs = Array.from(
            new Set(
              [...hConsults.map((c) => c.doctor_name), ...hAppts.map((a) => a.doctor_name)].filter(
                Boolean
              ) as string[]
            )
          );

          return {
            ...h,
            encountersCount: hConsults.length + hLabs.length + hAppts.length,
            lastVisitDate: dates[0] || null,
            doctorsSeen: docs,
          };
        });

        setProviders(list);
      } finally {
        setLoading(false);
      }
    }
    load();
  }, [supabase]);

  if (loading) {
    return (
      <div className="min-h-[70vh] flex flex-col items-center justify-center p-6">
        <Spinner className="w-8 h-8 text-[#2878C8]" />
        <p className="text-xs text-[#64748B] mt-2">Loading connected healthcare providers...</p>
      </div>
    );
  }

  return (
    <div className="space-y-4 pb-6">
      <div className="bg-gradient-to-r from-[#173B67] to-[#2878C8] text-white px-5 py-4 rounded-b-3xl sm:rounded-2xl sm:mx-6 sm:mt-4 shadow-sm flex items-center justify-between">
        <div className="flex items-center gap-3">
          <Link
            href="/patient/dashboard"
            aria-label="Back to dashboard"
            className="w-8 h-8 rounded-xl bg-white/15 hover:bg-white/25 flex items-center justify-center transition"
          >
            <span className="material-symbols-outlined text-[18px]">arrow_back</span>
          </Link>
          <div>
            <h1 className="font-headline font-bold text-lg leading-tight">Connected Providers</h1>
            <p className="text-[11px] text-[#EAF3FC]/85">Hospitals &amp; care teams linked to your MediRelay ID</p>
          </div>
        </div>
        <Link
          href="/patient/appointments"
          className="bg-white/15 hover:bg-white/25 text-white text-xs font-semibold px-3 py-1.5 rounded-xl flex items-center gap-1 transition"
        >
          <Calendar className="w-3.5 h-3.5" />
          <span>Visits</span>
        </Link>
      </div>

      <div className="px-4 sm:px-6 space-y-3">
        {providers.length === 0 ? (
          <div className="bg-[#FFFFFF] border border-[#DCE7F2] rounded-2xl p-6 text-center text-xs text-[#64748B]">
            No registered healthcare providers found.
          </div>
        ) : (
          providers.map((hosp) => (
            <div
              key={hosp.id}
              className="bg-[#FFFFFF] border border-[#DCE7F2] rounded-2xl p-4 shadow-xs space-y-3"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="w-11 h-11 rounded-2xl bg-[#EAF3FC] text-[#2878C8] flex items-center justify-center shrink-0">
                    <Building2 className="w-5 h-5" />
                  </div>
                  <div>
                    <h2 className="font-headline font-bold text-sm text-[#172B45]">{hosp.name}</h2>
                    <span className="text-[11px] font-mono font-semibold text-[#2878C8]">
                      {hosp.hospital_id}
                    </span>
                  </div>
                </div>
                <span
                  className={`text-[10px] font-bold px-2.5 py-1 rounded-full border ${
                    hosp.encountersCount > 0
                      ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                      : "bg-[#F5F9FE] text-[#64748B] border-[#DCE7F2]"
                  }`}
                >
                  {hosp.encountersCount > 0
                    ? `${hosp.encountersCount} Shared Records`
                    : "Registry Connected"}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs text-[#64748B] bg-[#F5F9FE] border border-[#DCE7F2] rounded-xl p-3">
                <div className="flex items-center gap-1.5">
                  <MapPin className="w-3.5 h-3.5 text-[#2878C8] shrink-0" />
                  <span className="truncate">
                    {[hosp.address, hosp.city, hosp.state].filter(Boolean).join(", ")}
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  <Phone className="w-3.5 h-3.5 text-[#2878C8] shrink-0" />
                  <span>{hosp.phone || "—"}</span>
                </div>
                {hosp.doctorsSeen.length > 0 && (
                  <div className="flex items-center gap-1.5 sm:col-span-2">
                    <Stethoscope className="w-3.5 h-3.5 text-[#2878C8] shrink-0" />
                    <span>Care Team: {hosp.doctorsSeen.join(", ")}</span>
                  </div>
                )}
              </div>

              <div className="flex items-center justify-between text-[11px] text-[#64748B] pt-1">
                <span className="flex items-center gap-1 text-[#173B67] font-semibold">
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                  Consent-protected exchange
                </span>
                <span>
                  {hosp.lastVisitDate ? `Last activity: ${formatDate(hosp.lastVisitDate)}` : "No visits yet"}
                </span>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
