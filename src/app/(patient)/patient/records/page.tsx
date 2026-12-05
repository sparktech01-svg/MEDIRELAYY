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
        <Spinner className="w-8 h-8 text-[#2878C8]" />
        <p className="text-xs text-[#64748B] mt-2 font-medium">Loading records vault...</p>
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
    },
    {
      href: "/patient/prescriptions",
      title: "Prescriptions & Medicines",
      desc: "Active regimens, dosage frequencies & adherence tracking",
      icon: "medication",
      count: counts.rx,
    },
    {
      href: "/patient/imaging",
      title: "Medical Imaging Gallery",
      desc: "Radiology reports, X-rays, CT & MRI scans",
      icon: "radiology",
      count: counts.imaging,
    },
    {
      href: "/patient/timeline",
      title: "Full Medical Timeline",
      desc: "Complete chronological event history across healthcare providers",
      icon: "timeline",
      count: counts.consults + counts.rx + counts.labs + counts.imaging,
    },
    {
      href: "/patient/appointments",
      title: "Appointments & Follow-ups",
      desc: "Consultations, care visits and clinical review schedules",
      icon: "calendar_today",
      count: null,
    },
  ];

  return (
    <div className="space-y-4 pb-6">
      <div className="bg-gradient-to-r from-[#173B67] to-[#2878C8] text-white px-5 py-4 rounded-b-3xl sm:rounded-2xl sm:mx-6 sm:mt-4 shadow-sm flex items-center gap-3">
        <Link
          href="/patient/dashboard"
          aria-label="Back to dashboard"
          className="w-8 h-8 rounded-xl bg-white/15 hover:bg-white/25 flex items-center justify-center transition"
        >
          <span className="material-symbols-outlined text-[18px]">arrow_back</span>
        </Link>
        <div>
          <h1 className="font-headline font-bold text-lg leading-tight">Medical Records Vault</h1>
          <p className="text-[11px] text-[#EAF3FC]/85">Verified Clinical History &amp; Test Results</p>
        </div>
      </div>

      <div className="px-4 sm:px-6 space-y-3">
        {sections.map((sec) => (
          <Link
            key={sec.href}
            href={sec.href}
            className="bg-[#FFFFFF] border border-[#DCE7F2] hover:border-[#2878C8] rounded-2xl p-4 shadow-xs flex items-center justify-between group transition"
          >
            <div className="flex items-center gap-3.5">
              <div className="w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 bg-[#EAF3FC] text-[#2878C8]">
                <span className="material-symbols-outlined text-[24px]">{sec.icon}</span>
              </div>
              <div>
                <h3 className="font-headline font-bold text-sm text-[#172B45] group-hover:text-[#2878C8] transition">
                  {sec.title}
                </h3>
                <p className="text-xs text-[#64748B] mt-0.5 line-clamp-1">{sec.desc}</p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {sec.count !== null && (
                <span className="font-mono text-xs font-bold bg-[#EAF3FC] border border-[#DCE7F2] px-2.5 py-0.5 rounded-full text-[#173B67]">
                  {sec.count}
                </span>
              )}
              <span className="material-symbols-outlined text-[#64748B] group-hover:text-[#2878C8] group-hover:translate-x-1 transition-all">
                chevron_right
              </span>
            </div>
          </Link>
        ))}
      </div>
    </div>
  );
}
