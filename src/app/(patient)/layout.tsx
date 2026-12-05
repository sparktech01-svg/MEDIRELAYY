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
        .select("id, target_role")
        .eq("medi_relay_id", storedMri)
        .eq("is_read", false);
      const patientNotifs = (notifs || []).filter((n: { target_role?: string | null }) => n.target_role !== "hospital");
      setUnreadCount(patientNotifs.length);
    }
    loadIdentity();

    const storedMri = (typeof window !== "undefined" && localStorage.getItem("medirelay_current_mri")) || "MR-1001";
    const channel = supabase
      .channel(`patient-layout-notifs:${storedMri}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "notifications",
          filter: `medi_relay_id=eq.${storedMri}`,
        },
        () => {
          loadIdentity();
        }
      )
      .on("broadcast", { event: "admission_alert" }, () => {
        loadIdentity();
      })
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [supabase]);

  const navItems = [
    { href: "/patient/dashboard", label: "Home", icon: "home" },
    { href: "/patient/timeline", label: "Timeline", icon: "timeline" },
    { href: "/patient/records", label: "Reports", icon: "description" },
    { href: "/patient/chat", label: "Chat", icon: "forum" },
    { href: "/patient/bills", label: "Bills", icon: "receipt_long" },
    { href: "/patient/opd", label: "OPD", icon: "schedule" },
    { href: "/patient/profile", label: "Profile", icon: "person" },
  ];

  return (
    <div className="min-h-screen bg-[#F5F9FE] text-[#172B45] font-body flex flex-col pb-24 md:pb-8">
      {/* Unified Navy Top Navigation Header */}
      <header className="sticky top-0 z-30 bg-[#173B67] text-white shadow-sm">
        <div className="max-w-4xl mx-auto flex items-center justify-between px-4 sm:px-6 py-3">
          <Link href="/patient/dashboard" className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-white/15 border border-white/20 flex items-center justify-center text-white">
              <span className="material-symbols-outlined text-[22px]">vital_signs</span>
            </div>
            <div>
              <div className="flex items-center gap-1.5">
                <span className="font-headline font-bold text-base sm:text-lg text-white leading-tight">
                  MediRelay
                </span>
                <span className="bg-[#EAF3FC]/20 text-[#EAF3FC] text-[10px] font-bold px-1.5 py-0.5 rounded uppercase tracking-wider">
                  {mri}
                </span>
              </div>
              <p className="text-[11px] text-[#EAF3FC]/80 leading-none hidden sm:block">
                Your Complete Medical History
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
                    pathname.startsWith("/patient/appointments") ||
                    pathname.startsWith("/patient/summary") ||
                    pathname.startsWith("/patient/handoff") ||
                    pathname.startsWith("/patient/providers")));

              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold transition-colors ${
                    isActive
                      ? "bg-[#2878C8] text-white shadow-xs"
                      : "text-[#EAF3FC]/90 hover:text-white hover:bg-white/10"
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
              className="relative p-2 rounded-xl bg-white/10 hover:bg-white/20 transition text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
            >
              <span className="material-symbols-outlined text-[21px]">notifications</span>
              {unreadCount > 0 && (
                <span className="absolute top-1.5 right-1.5 w-2.5 h-2.5 bg-rose-500 rounded-full ring-2 ring-[#173B67]" />
              )}
            </Link>
            <Link
              href="/patient/profile"
              aria-label="Patient profile"
              className="relative focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60 rounded-xl"
            >
              <div className="w-9 h-9 rounded-xl bg-[#FFFFFF] text-[#173B67] font-bold flex items-center justify-center text-xs shadow-sm">
                {patientName.slice(0, 2).toUpperCase()}
              </div>
              <span className="absolute bottom-0 right-0 w-2.5 h-2.5 bg-emerald-400 rounded-full ring-2 ring-[#173B67]" />
            </Link>
          </div>
        </div>
      </header>

      {/* Main Screen Content */}
      <main className="flex-1 w-full max-w-4xl mx-auto">{children}</main>

      {/* Mobile Sticky Bottom Navigation Bar */}
      <nav
        aria-label="Mobile navigation"
        className="md:hidden fixed bottom-0 left-0 right-0 bg-[#FFFFFF]/95 backdrop-blur-md border-t border-[#DCE7F2] px-3 py-2 z-40 grid grid-cols-5 items-center shadow-lg"
      >
        {navItems.slice(0, 2).map((item) => {
          const isActive = pathname === item.href;
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`flex flex-col items-center justify-center py-1 rounded-xl transition-all ${
                isActive ? "text-[#2878C8] font-bold" : "text-[#64748B] hover:text-[#172B45]"
              }`}
            >
              <span className="material-symbols-outlined text-[22px]">{item.icon}</span>
              <span className="text-[11px] mt-0.5">{item.label}</span>
            </Link>
          );
        })}

        <div className="flex justify-center">
          <Link
            href="/patient/records"
            aria-label="Reports and AI Summary"
            className="-mt-6 w-12 h-12 rounded-full bg-[#2878C8] hover:bg-[#173B67] text-white flex items-center justify-center shadow-lg ring-4 ring-[#F5F9FE] transition"
          >
            <span className="material-symbols-outlined text-[24px]">add</span>
          </Link>
        </div>

        {navItems.slice(2).filter((i) => i.href !== "/patient/chat" && i.href !== "/patient/bills" && i.href !== "/patient/opd").map((item) => {
          const isActive =
            pathname === item.href ||
            (item.href === "/patient/records" &&
              (pathname.startsWith("/patient/labs") ||
                pathname.startsWith("/patient/prescriptions") ||
                pathname.startsWith("/patient/imaging") ||
                pathname.startsWith("/patient/appointments") ||
                pathname.startsWith("/patient/summary") ||
                pathname.startsWith("/patient/handoff") ||
                pathname.startsWith("/patient/providers")));
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`flex flex-col items-center justify-center py-1 rounded-xl transition-all ${
                isActive ? "text-[#2878C8] font-bold" : "text-[#64748B] hover:text-[#172B45]"
              }`}
            >
              <span className="material-symbols-outlined text-[22px]">{item.icon}</span>
              <span className="text-[11px] mt-0.5">{item.label}</span>
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
