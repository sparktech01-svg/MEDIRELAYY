"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { fetchTimeline, formatDate } from "@/lib/api";
import type { TimelineEntry } from "@/types";
import { Spinner } from "@/components/ui";

export default function MedicalTimelinePage() {
  const [timeline, setTimeline] = useState<TimelineEntry[]>([]);
  const [filter, setFilter] = useState("all");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function load() {
      try {
        const mri = localStorage.getItem("medirelay_current_mri") || "MR-1001";
        const tl = await fetchTimeline(mri);
        setTimeline(tl);
      } finally {
        setLoading(false);
      }
    }
    load();
  }, []);

  const filtered = filter === "all" ? timeline : timeline.filter((t) => t.event_type === filter);

  if (loading) {
    return (
      <div className="min-h-[70vh] flex flex-col items-center justify-center p-6">
        <Spinner className="w-8 h-8 text-primary" />
        <p className="text-xs text-light-on-surface-variant mt-2">Loading medical timeline...</p>
      </div>
    );
  }

  const filters = [
    { key: "all", label: "All Events" },
    { key: "consultation", label: "Consultations" },
    { key: "prescription", label: "Prescriptions" },
    { key: "lab_report", label: "Lab Reports" },
    { key: "imaging_report", label: "Imaging" },
    { key: "appointment", label: "Appointments" },
  ];

  return (
    <div className="px-4 sm:px-6 pt-5 pb-6 space-y-4">
      <div>
        <h1 className="font-headline font-bold text-xl text-light-on-surface leading-tight">Medical Timeline</h1>
        <p className="text-xs text-light-on-surface-variant">Chronological Synchronized Health Records</p>
      </div>

      {/* Patient Context Badge */}
      <div className="bg-primary-container/60 border border-primary/20 rounded-2xl p-3 flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <span className="material-symbols-outlined text-primary text-[20px]">verified_user</span>
          <div>
            <span className="text-xs font-bold text-on-primary-container block">Connected Health History</span>
            <span className="text-[11px] text-primary">Synchronized across Registered Hospitals</span>
          </div>
        </div>
        <span className="text-[11px] font-mono text-primary font-bold bg-white px-2 py-0.5 rounded-md shadow-xs">
          {new Date().getFullYear()}
        </span>
      </div>

      {/* Category Filter Pills */}
      <div className="overflow-x-auto no-scrollbar flex items-center gap-2 pb-1">
        {filters.map((f) => (
          <button
            key={f.key}
            onClick={() => setFilter(f.key)}
            className={`px-3.5 py-1.5 rounded-full text-xs whitespace-nowrap transition-all ${
              filter === f.key
                ? "bg-primary text-on-primary font-semibold shadow-sm"
                : "bg-light-surface text-light-on-surface-variant border border-light-outline/70 font-medium hover:border-primary"
            }`}
          >
            {f.label}
          </button>
        ))}
      </div>

      {/* Vertical Connected Timeline Track */}
      <div className="relative pl-6 space-y-5 pt-2">
        <div className="absolute left-3 top-3 bottom-4 w-0.5 bg-gradient-to-b from-primary via-light-outline to-slate-200" />

        {filtered.length === 0 ? (
          <div className="bg-light-surface border border-light-outline/70 rounded-2xl p-6 text-center text-xs text-light-on-surface-variant">
            No events found in this category.
          </div>
        ) : (
          filtered.map((item, idx) => {
            const isConsult = item.event_type === "consultation";
            const isRx = item.event_type === "prescription";
            const isLab = item.event_type === "lab_report";
            const isImg = item.event_type === "imaging_report";

            return (
              <div key={item.id || idx} className="relative group">
                {/* Node Marker */}
                <div
                  className={`absolute -left-6 top-1.5 w-6 h-6 rounded-full text-on-primary ring-4 ring-light-surface flex items-center justify-center shadow-xs ${
                    isConsult
                      ? "bg-primary"
                      : isRx
                      ? "bg-secondary"
                      : isLab
                      ? "bg-warning"
                      : isImg
                      ? "bg-primary"
                      : "bg-accent-600"
                  }`}
                >
                  <span className="material-symbols-outlined text-[14px]">
                    {isConsult
                      ? "stethoscope"
                      : isRx
                      ? "pill"
                      : isLab
                      ? "biotech"
                      : isImg
                      ? "radiology"
                      : "calendar_today"}
                  </span>
                </div>

                {/* Event Card */}
                <div className="bg-light-surface border border-light-outline/80 rounded-2xl p-4 shadow-sm space-y-2">
                  <div className="flex items-center justify-between">
                    <span
                      className={`inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full ${
                        isConsult
                          ? "bg-primary-container text-primary"
                          : isRx
                          ? "bg-secondary-container text-on-secondary-container"
                          : isLab
                          ? "bg-warning-container text-on-warning-container"
                          : "bg-light-surface-container text-light-on-surface"
                      }`}
                    >
                      {item.event_type.replace("_", " ")}
                    </span>
                    <span className="text-xs font-mono font-semibold text-light-on-surface-variant">
                      {formatDate(item.event_date)}
                    </span>
                  </div>

                  <div>
                    <h3 className="font-headline font-bold text-sm text-light-on-surface">{item.title}</h3>
                    <p className="text-xs text-light-on-surface-variant mt-0.5">{item.description}</p>
                  </div>

                  {item.hospital_id && (
                    <div className="pt-2 border-t border-light-surface-container flex items-center justify-between text-[11px] text-light-on-surface-variant">
                      <span>Facility: {item.hospital_id}</span>
                      <span className="text-primary font-semibold flex items-center gap-0.5">
                        Verified Record <span className="material-symbols-outlined text-[14px]">check_circle</span>
                      </span>
                    </div>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
