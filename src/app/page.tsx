"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ShieldCheck, User, Stethoscope, ChevronRight, ArrowRight } from "lucide-react";
import { MediRelayLogo } from "@/components/brand/MediRelayLogo";
import { PatientSplashIllustration } from "@/components/illustrations/DoctorIllustrations";

export default function AppSplashAndWelcomePage() {
  const [stage, setStage] = useState<"splash" | "welcome">("splash");

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("view") === "welcome") {
      setStage("welcome");
      return;
    }

    const timer = setTimeout(() => {
      setStage("welcome");
    }, 1500);
    return () => clearTimeout(timer);
  }, []);

  if (stage === "splash") {
    return (
      <div
        onClick={() => setStage("welcome")}
        className="min-h-screen w-full font-body flex flex-col justify-between p-6 sm:p-10 relative overflow-hidden bg-gradient-to-b from-[#FFFFFF] via-[#F5F9FE] to-[#EAF3FC] text-[#172B45] cursor-pointer"
      >
        <div className="w-full max-w-md mx-auto flex-1 flex flex-col items-center justify-between py-6">
          <div className="w-full flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#173B67] bg-[#FFFFFF] px-3 py-1 rounded-full border border-[#DCE7F2]">
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
              MediRelay
            </span>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setStage("welcome");
              }}
              className="text-xs font-semibold text-[#2878C8] hover:text-[#173B67] hover:underline flex items-center gap-1"
            >
              <span>Continue</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="flex flex-col items-center text-center my-auto py-8 animate-fade-in">
            <MediRelayLogo variant="full" size="xl" />
            <p className="font-headline text-base sm:text-lg font-semibold text-[#172B45] mt-4 max-w-[260px] leading-snug">
              Your Complete Medical History, Always With You
            </p>
          </div>

          <div className="flex flex-col items-center gap-3">
            <PatientSplashIllustration className="w-64 h-44" />
            <span className="text-[11px] text-[#64748B] font-medium">
              Tap anywhere to continue
            </span>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen w-full font-body flex flex-col justify-between p-6 sm:p-10 relative overflow-hidden bg-gradient-to-b from-[#FFFFFF] via-[#F5F9FE] to-[#EAF3FC] text-[#172B45]">
      <div className="relative z-10 w-full max-w-md mx-auto flex-1 flex flex-col justify-between">
        {/* Top Status Bar */}
        <header className="flex items-center justify-between pt-1">
          <button
            type="button"
            onClick={() => setStage("splash")}
            className="text-[11px] font-semibold text-[#173B67] bg-[#FFFFFF] px-3 py-1 rounded-full border border-[#DCE7F2] shadow-xs hover:bg-[#EAF3FC] transition"
          >
            MediRelay Network
          </button>
          <span className="text-[11px] font-mono font-semibold text-[#2878C8] bg-[#EAF3FC] px-2.5 py-0.5 rounded-full border border-[#DCE7F2]">
            FHIR Sync
          </span>
        </header>

        {/* Centered Brand Logo */}
        <section className="flex flex-col items-center text-center py-8">
          <MediRelayLogo variant="full" size="lg" />
          <p className="text-xs sm:text-sm font-medium text-[#64748B] mt-3 max-w-[280px]">
            Your Complete Medical History, Always With You
          </p>
        </section>

        {/* Continue As Role Selection Cards */}
        <div className="space-y-3.5 my-auto pb-4">
          <h1 className="font-headline text-base font-bold text-[#172B45] px-1">
            Continue as
          </h1>

          <Link
            href="/login/patient"
            className="bg-[#FFFFFF] hover:bg-[#F5F9FE] border border-[#DCE7F2] hover:border-[#2878C8] text-[#172B45] p-4 rounded-2xl shadow-sm flex items-center justify-between group transition active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2878C8]"
          >
            <div className="flex items-center gap-3.5">
              <div className="w-12 h-12 rounded-2xl bg-[#EAF3FC] text-[#2878C8] flex items-center justify-center shrink-0">
                <User className="w-6 h-6" />
              </div>
              <div>
                <h2 className="font-headline font-bold text-sm text-[#172B45]">Patient</h2>
                <p className="text-xs text-[#64748B] mt-0.5 leading-snug">
                  Access medical history, reports and AI summaries.
                </p>
                <span className="inline-block text-[11px] font-bold text-[#2878C8] mt-1">
                  Continue as Patient →
                </span>
              </div>
            </div>
            <ChevronRight className="w-5 h-5 text-[#2878C8] group-hover:translate-x-1 transition-transform shrink-0" />
          </Link>

          <Link
            href="/login/hospital"
            className="bg-[#FFFFFF] hover:bg-[#F5F9FE] border border-[#DCE7F2] hover:border-[#2878C8] text-[#172B45] p-4 rounded-2xl shadow-sm flex items-center justify-between group transition active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2878C8]"
          >
            <div className="flex items-center gap-3.5">
              <div className="w-12 h-12 rounded-2xl bg-[#EAF3FC] text-[#173B67] flex items-center justify-center shrink-0">
                <Stethoscope className="w-6 h-6" />
              </div>
              <div>
                <h2 className="font-headline font-bold text-sm text-[#172B45]">Healthcare Provider</h2>
                <p className="text-xs text-[#64748B] mt-0.5 leading-snug">
                  Reconstruct patient records and generate clinical handoff reports.
                </p>
                <span className="inline-block text-[11px] font-bold text-[#2878C8] mt-1">
                  Continue as Healthcare Provider →
                </span>
              </div>
            </div>
            <ChevronRight className="w-5 h-5 text-[#2878C8] group-hover:translate-x-1 transition-transform shrink-0" />
          </Link>
        </div>

        <div className="pt-3 text-center text-[11px] text-[#64748B] flex items-center justify-center gap-1.5">
          <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
          <span>Encrypted Medical Health Data</span>
        </div>
      </div>
    </div>
  );
}
