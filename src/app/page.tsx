"use client";

import Link from "next/link";
import { ArrowRight, ShieldCheck } from "lucide-react";

export default function AppSplashPage() {
  return (
    <div className="min-h-screen w-full text-white font-body flex flex-col justify-between p-6 sm:p-10 relative overflow-hidden bg-gradient-to-b from-[#1769AA] via-[#0F4C7A] to-[#0A3657]">
      {/* Subtle Medical Grid Background Overlay */}
      <div
        className="absolute inset-0 opacity-[0.05] pointer-events-none"
        style={{
          backgroundImage: "linear-gradient(#fff 1px, transparent 1px), linear-gradient(90deg, #fff 1px, transparent 1px)",
          backgroundSize: "28px 28px",
        }}
      />

      {/* Ambient Glow Blobs */}
      <div className="absolute -top-20 -left-20 w-72 h-72 bg-sky-400/20 rounded-full blur-3xl pointer-events-none" />
      <div className="absolute -bottom-24 -right-20 w-80 h-80 bg-teal-400/15 rounded-full blur-3xl pointer-events-none" />

      <div className="relative z-10 w-full max-w-md mx-auto flex-1 flex flex-col justify-between">
        {/* Top Brand Bar */}
        <header className="flex items-center justify-between pt-1">
          <div className="inline-flex items-center gap-2 text-xs font-semibold text-white/85">
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
            <span>MediRelay Clinical Network</span>
          </div>
          <span className="text-[11px] font-mono text-sky-200/80 bg-white/10 px-2.5 py-0.5 rounded-full border border-white/15">
            FHIR Sync
          </span>
        </header>

        {/* Hero Center Section with EKG Brand Icon */}
        <section className="flex flex-col items-center text-center my-auto py-10">
          <div className="relative mb-6">
            <div className="w-24 h-24 rounded-3xl bg-white/10 backdrop-blur-md border border-white/20 flex items-center justify-center shadow-2xl">
              <span className="material-symbols-outlined text-[48px] text-white">vital_signs</span>
            </div>
            <span className="absolute -bottom-1 -right-1 w-6 h-6 rounded-full bg-secondary flex items-center justify-center border-2 border-[#0F4C7A] shadow-xs">
              <span className="material-symbols-outlined text-[14px] text-white font-bold">auto_awesome</span>
            </span>
          </div>

          <h1 className="font-headline font-bold text-3xl sm:text-4xl tracking-tight text-white">MediRelay</h1>
          <p className="text-xs sm:text-sm font-medium text-sky-100/90 mt-2 max-w-[280px]">
            Synchronized Medical History &amp; AI Clinical Handoffs
          </p>

          <div className="mt-5 inline-flex items-center gap-1.5 bg-white/10 backdrop-blur-md border border-white/20 px-3.5 py-1.5 rounded-full text-[11px] font-semibold text-white">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
            <span>Multi-Hospital Connected Registry</span>
          </div>
        </section>

        {/* Navigation Cards */}
        <div className="space-y-3 pb-2">
          <p className="text-[11px] font-bold uppercase tracking-wider text-sky-200/80 px-1">
            Select Healthcare Portal
          </p>

          <Link
            href="/login/patient"
            className="bg-white/95 hover:bg-white text-light-on-surface p-4 rounded-2xl shadow-lg flex items-center justify-between group transition active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
          >
            <div className="flex items-center gap-3.5">
              <div className="w-11 h-11 rounded-xl bg-primary-container text-primary flex items-center justify-center shrink-0">
                <span className="material-symbols-outlined text-[24px]">person</span>
              </div>
              <div>
                <h2 className="font-headline font-bold text-sm text-light-on-surface">Patient Portal</h2>
                <p className="text-xs text-light-on-surface-variant">View timeline, active Rx &amp; diagnostic labs</p>
              </div>
            </div>
            <span className="material-symbols-outlined text-primary text-[20px] group-hover:translate-x-1 transition-transform">
              arrow_forward
            </span>
          </Link>

          <Link
            href="/login/hospital"
            className="bg-white/15 hover:bg-white/20 backdrop-blur-md border border-white/20 text-white p-4 rounded-2xl shadow-lg flex items-center justify-between group transition active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
          >
            <div className="flex items-center gap-3.5">
              <div className="w-11 h-11 rounded-xl bg-white/20 text-white flex items-center justify-center shrink-0">
                <span className="material-symbols-outlined text-[24px]">local_hospital</span>
              </div>
              <div>
                <h2 className="font-headline font-bold text-sm text-white">Hospital &amp; Staff Portal</h2>
                <p className="text-xs text-white/80">Patient search, AI lab ingestion &amp; handoff reports</p>
              </div>
            </div>
            <span className="material-symbols-outlined text-white text-[20px] group-hover:translate-x-1 transition-transform">
              arrow_forward
            </span>
          </Link>

          <div className="pt-3 text-center text-[11px] text-white/65 flex items-center justify-center gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
            <span>Encrypted Medical Health Data </span>
          </div>
        </div>
      </div>
    </div>
  );
}
