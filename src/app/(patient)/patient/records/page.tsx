"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { fetchConsultations, fetchPrescriptions, fetchLabReports, fetchImagingReports } from "@/lib/api";
import { Spinner } from "@/components/ui";

export default function RecordsHubPage() {
  const [counts, setCounts] = useState({ consults: 0, rx: 0, labs: 0, imaging: 0 });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function load() {
      try {
        const mri = localStorage.getItem("medirelay_current_mri") || "MR-1001";
        const [c, pr, l, img] = await Promise.all([
          fetchConsultations(mri),
          fetchPrescriptions(mri),
          fetchLabReports(mri),
          fetchImagingReports(mri),
        ]);
        setCounts({
          consults: c.length,
          rx: pr.length,
          labs: l.length,
          imaging: img.length,
        });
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
        <p className="text-xs text-light-on-surface-variant mt-2 font-medium">Loading records vault...</p>
      </div>
    );
  }

  const sections = [
    {
      href: "/patient/labs",
      title: "Diagnostic Lab Reports",
      desc: "Complete blood counts, metabolic panels & biological ranges",
      icon: "biotech",
      count: counts.labs,
      color: "bg-warning-container text-on-warning-container",
    },
    {
      href: "/patient/prescriptions",
      title: "Prescriptions & Medicines",
      desc: "Active regimens, dosage frequencies & adherence tracking",
      icon: "pill",
      count: counts.rx,
      color: "bg-secondary-container text-on-secondary-container",
    },
    {
      href: "/patient/imaging",
      title: "Medical Imaging Gallery",
      desc: "Radiology reports, X-rays, CT & MRI scans",
      icon: "radiology",
      count: counts.imaging,
      color: "bg-primary-container text-primary",
    },
    {
      href: "/patient/timeline",
      title: "Full Medical Timeline",
      desc: "Complete chronological event history across healthcare providers",
      icon: "timeline",
      count: counts.consults + counts.rx + counts.labs + counts.imaging,
      color: "bg-accent-50 text-accent-700",
    },
    {
      href: "/patient/appointments",
      title: "Appointments & Follow-ups",
      desc: "Consultations, care visits and clinical review schedules",
      icon: "calendar_today",
      count: null,
      color: "bg-light-surface-container-high text-light-on-surface",
    },
  ];

  return (
    <div className="px-4 sm:px-6 pt-5 pb-6 space-y-4">
      <div>
        <h1 className="font-headline font-bold text-xl text-light-on-surface leading-tight">Medical Records Vault</h1>
        <p className="text-xs text-light-on-surface-variant">Verified Clinical History &amp; Test Results</p>
      </div>

      <div className="space-y-3">
        {sections.map((sec) => (
          <Link
            key={sec.href}
            href={sec.href}
            className="bg-light-surface border border-light-outline/70 hover:border-primary/50 rounded-2xl p-4 shadow-sm flex items-center justify-between group transition"
          >
            <div className="flex items-center gap-3.5">
              <div className={`w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 ${sec.color}`}>
                <span className="material-symbols-outlined text-[24px]">{sec.icon}</span>
              </div>
              <div>
                <h3 className="font-headline font-bold text-sm text-light-on-surface group-hover:text-primary transition">
                  {sec.title}
                </h3>
                <p className="text-xs text-light-on-surface-variant mt-0.5 line-clamp-1">{sec.desc}</p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {sec.count !== null && (
                <span className="font-mono text-xs font-bold bg-light-surface-container px-2 py-0.5 rounded-full text-light-on-surface-variant">
                  {sec.count}
                </span>
              )}
              <span className="material-symbols-outlined text-light-on-surface-variant group-hover:text-primary group-hover:translate-x-1 transition-all">
                chevron_right
              </span>
            </div>
          </Link>
        ))}
      </div>
    </div>
  );
}
