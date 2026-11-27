"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { createClient } from "@/utils/supabase/client";

export default function PatientLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const supabase = createClient();
  const [unreadCount, setUnreadCount] = useState(1);
  const [patientName, setPatientName] = useState("Priya Sharma");
  const [mri, setMri] = useState("MR-1001");

  useEffect(() => {
    async function loadIdentity() {
      const storedMri = localStorage.getItem("medirelay_current_mri") || "MR-1001";
      setMri(storedMri);
      const { data: p } = await supabase
        .from("patients")
        .select("full_name, medi_relay_id")
        .eq("medi_relay_id", storedMri)
        .maybeSingle();
      if (p) {
        setPatientName(p.full_name);
      }
      const { data: notifs } = await supabase
        .from("notifications")
        .select("id")
        .eq("medi_relay_id", storedMri)
        .eq("is_read", false);
      setUnreadCount(notifs?.length || 0);
    }
    loadIdentity();
  }, [supabase]);

  const navItems = [
    { href: "/patient/dashboard", label: "Home", icon: "home" },
    { href: "/patient/timeline", label: "Timeline", icon: "timeline" },
    { href: "/patient/records", label: "Records", icon: "description" },
    { href: "/patient/profile", label: "Profile", icon: "person" },
  ];

  return (
    <div className="min-h-screen bg-light-surface-container-low text-light-on-surface font-body flex flex-col pb-20 md:pb-8">
      {/* Top Navigation Header */}
      <header className="sticky top-0 z-30 bg-light-surface/95 backdrop-blur-md border-b border-light-outline/70">
        <div className="max-w-4xl mx-auto flex items-center justify-between px-4 sm:px-6 py-3">
          <Link href="/patient/dashboard" className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-primary flex items-center justify-center text-on-primary shadow-sm shadow-primary/20">
              <span className="material-symbols-outlined text-[24px]">vital_signs</span>
            </div>
            <div>
              <div className="flex items-center gap-1.5">
                <span className="font-headline font-bold text-lg text-primary leading-tight">MediRelay</span>
                <span className="bg-primary-container text-on-primary-container text-[10px] font-bold px-1.5 py-0.5 rounded uppercase tracking-wider">
                  AI Handoff
                </span>
              </div>
              <p className="text-[11px] text-light-on-surface-variant leading-none hidden sm:block">
                Your Health History, Connected.
              </p>
            </div>
          </Link>

          {/* Desktop Navigation Links */}
          <nav aria-label="Patient navigation" className="hidden md:flex items-center gap-1">
            {navItems.map((item) => {
              const isActive =
                pathname === item.href ||
                (item.href === "/patient/records" &&
                  (pathname.startsWith("/patient/labs") ||
                    pathname.startsWith("/patient/prescriptions") ||
                    pathname.startsWith("/patient/imaging") ||
                    pathname.startsWith("/patient/appointments")));

              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold transition-colors ${
                    isActive
                      ? "bg-primary-container text-primary"
                      : "text-light-on-surface-variant hover:text-light-on-surface hover:bg-light-surface-container"
                  }`}
                >
                  <span className="material-symbols-outlined text-[18px]">{item.icon}</span>
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </nav>

          <div className="flex items-center gap-2">
            <Link
              href="/patient/notifications"
              aria-label="Notifications"
              className="relative p-2 rounded-xl bg-light-surface-container hover:bg-light-surface-container-high transition text-light-on-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
            >
              <span className="material-symbols-outlined text-[22px]">notifications</span>
              {unreadCount > 0 && (
                <span className="absolute top-1.5 right-1.5 w-2.5 h-2.5 bg-error rounded-full ring-2 ring-light-surface" />
              )}
            </Link>
            <Link
              href="/patient/profile"
              aria-label="Patient profile"
              className="relative focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 rounded-xl"
            >
              <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-primary to-secondary text-white font-bold flex items-center justify-center text-xs shadow-sm ring-2 ring-primary/20">
                {patientName.slice(0, 2).toUpperCase()}
              </div>
              <span className="absolute bottom-0 right-0 w-2.5 h-2.5 bg-success rounded-full ring-2 ring-light-surface" />
            </Link>
          </div>
        </div>
      </header>

      {/* Main Screen Content */}
      <main className="flex-1 w-full max-w-4xl mx-auto">{children}</main>

      {/* Mobile Sticky Bottom Navigation Bar */}
      <nav
        aria-label="Mobile navigation"
        className="md:hidden fixed bottom-0 left-0 right-0 bg-light-surface/95 backdrop-blur-md border-t border-light-outline/70 px-4 py-2 z-40 flex items-center justify-around shadow-lg"
      >
        {navItems.map((item) => {
          const isActive =
            pathname === item.href ||
            (item.href === "/patient/records" &&
              (pathname.startsWith("/patient/labs") ||
                pathname.startsWith("/patient/prescriptions") ||
                pathname.startsWith("/patient/imaging") ||
                pathname.startsWith("/patient/appointments")));

          return (
            <Link
              key={item.href}
              href={item.href}
              className={`flex flex-col items-center justify-center py-1 px-3 rounded-xl transition-all ${
                isActive
                  ? "text-primary font-bold"
                  : "text-light-on-surface-variant hover:text-light-on-surface"
              }`}
            >
              <span
                className={`material-symbols-outlined text-[22px] ${
                  isActive ? "text-primary scale-110" : ""
                }`}
              >
                {item.icon}
              </span>
              <span className="text-[11px] mt-0.5">{item.label}</span>
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
