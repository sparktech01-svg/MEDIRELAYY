"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { fetchTimeline, formatDate } from "@/lib/api";
import { createClient } from "@/utils/supabase/client";
import type { TimelineEntry } from "@/types";
import { Spinner } from "@/components/ui";

export default function MedicalTimelinePage() {
  const supabase = createClient();
  const [timeline, setTimeline] = useState<TimelineEntry[]>([]);
  const [hospitalNames, setHospitalNames] = useState<Record<string, string>>({});
  const [filter, setFilter] = useState("all");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function load() {
      try {
        const mri = localStorage.getItem("medirelay_current_mri") || "MR-1001";
        const [tl, { data: hospitals }] = await Promise.all([
          fetchTimeline(mri),
          supabase.from("hospitals").select("hospital_id, name"),
        ]);
        setTimeline(tl);
        const map: Record<string, string> = {};
        (hospitals || []).forEach((h: { hospital_id: string; name: string }) => {
          map[h.hospital_id] = h.name;
        });
        setHospitalNames(map);
      } finally {
        setLoading(false);
      }
    }
    load();
  }, [supabase]);

  const filtered = filter === "all" ? timeline : timeline.filter((t) => t.event_type === filter);

  if (loading) {
    return (
      <div className="min-h-[70vh] flex flex-col items-center justify-center p-6">
        <Spinner className="w-8 h-8 text-[#2878C8]" />
        <p className="text-xs text-[#64748B] mt-2">Loading medical timeline...</p>
      </div>
    );
  }

  const filters = [
    { key: "all", label: "All Records" },
    { key: "consultation", label: "Consultations" },
    { key: "prescription", label: "Prescriptions" },
    { key: "lab_report", label: "Lab Reports" },
    { key: "imaging_report", label: "Imaging" },
    { key: "appointment", label: "Appointments" },
  ];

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
            <h1 className="font-headline font-bold text-lg leading-tight">Medical Timeline</h1>
            <p className="text-[11px] text-[#EAF3FC]/85">Chronological Synchronized Health Records</p>
          </div>
        </div>
        <span className="text-[11px] font-mono font-bold bg-white/15 border border-white/20 px-2.5 py-0.5 rounded-full">
          {filtered.length} Events
        </span>
      </div>

      <div className="px-4 sm:px-6 space-y-4">
        <div className="overflow-x-auto no-scrollbar flex items-center gap-2 pb-1">
          {filters.map((f) => (
            <button
              key={f.key}
              onClick={() => setFilter(f.key)}
              className={`px-3.5 py-1.5 rounded-full text-xs whitespace-nowrap transition-all ${
                filter === f.key
                  ? "bg-[#2878C8] text-white font-semibold shadow-sm"
                  : "bg-[#FFFFFF] text-[#64748B] border border-[#DCE7F2] font-medium hover:border-[#2878C8] hover:text-[#173B67]"
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>

        <div className="relative pl-7 space-y-4 pt-1">
          <div className="absolute left-3 top-3 bottom-4 w-0.5 bg-[#DCE7F2]" />

          {filtered.length === 0 ? (
            <div className="bg-[#FFFFFF] border border-[#DCE7F2] rounded-2xl p-6 text-center text-xs text-[#64748B]">
              No events found in this category.
            </div>
          ) : (
            filtered.map((item, idx) => {
              const isConsult = item.event_type === "consultation";
              const isRx = item.event_type === "prescription";
              const isLab = item.event_type === "lab_report";
              const isImg = item.event_type === "imaging_report";

              return (
                <div key={item.id || idx} className="relative">
                  <span className="absolute -left-[21px] top-6 w-2.5 h-2.5 rounded-full bg-[#2878C8] ring-4 ring-[#F5F9FE]" />

                  <div className="bg-[#FFFFFF] border border-[#DCE7F2] rounded-2xl p-4 shadow-xs flex items-start gap-3.5">
                    <div className="w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 bg-[#EAF3FC] text-[#2878C8]">
                      <span className="material-symbols-outlined text-[22px]">
                        {isConsult
                          ? "stethoscope"
                          : isRx
                          ? "medication"
                          : isLab
                          ? "biotech"
                          : isImg
                          ? "radiology"
                          : "calendar_today"}
                      </span>
                    </div>

                    <div className="flex-1 min-w-0 space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-mono font-semibold text-[#64748B]">
                          {formatDate(item.event_date)}
                        </span>
                        <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-[#EAF3FC] text-[#173B67] border border-[#DCE7F2]">
                          {item.event_type.replace("_", " ")}
                        </span>
                      </div>

                      <h3 className="font-headline font-bold text-sm text-[#172B45]">{item.title}</h3>
                      <p className="text-xs text-[#64748B] leading-relaxed">{item.description}</p>

                      {item.hospital_id && (
                        <div className="pt-2 border-t border-[#DCE7F2] flex items-center justify-between text-[11px] text-[#64748B]">
                          <span>{hospitalNames[item.hospital_id] || item.hospital_id}</span>
                          <span className="text-[#2878C8] font-semibold flex items-center gap-0.5">
                            Verified <span className="material-symbols-outlined text-[14px]">check_circle</span>
                          </span>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
