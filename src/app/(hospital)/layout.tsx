"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Building2,
  LayoutDashboard,
  Search,
  Stethoscope,
  Pill,
  Microscope,
  ImageIcon,
  Calendar,
  LogOut,
  Menu,
  X,
  Hospital as HospitalIcon,
  Bell,
  Link2,
  Sparkles,
  MessageSquare,
  Receipt,
  Clock,
} from "lucide-react";

export default function HospitalLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [hospitalName, setHospitalName] = useState("City Care Hospital");
  const [hospitalId, setHospitalId] = useState("HOSP-001");

  useEffect(() => {
    try {
      const stored = localStorage.getItem("medirelay_current_hospital");
      if (stored) {
        const parsed = JSON.parse(stored);
        setHospitalName(parsed.name || "Hospital");
        setHospitalId(parsed.hospital_id || "HOSP-001");
      }
    } catch {}
  }, []);

  const handleLogout = () => {
    document.cookie = "medirelay_hospital_id=; path=/; max-age=0";
    localStorage.removeItem("medirelay_current_hospital");
    router.push("/");
  };

  const navLinks = [
    { href: "/hospital/dashboard", label: "Dashboard", icon: LayoutDashboard },
    { href: "/hospital/search", label: "Patient Search", icon: Search },
    { href: "/hospital/consultations", label: "Record Reconstruction", icon: Stethoscope },
    { href: "/hospital/prescriptions", label: "Prescriptions", icon: Pill },
    { href: "/hospital/labs", label: "Incoming Records", icon: Microscope },
    { href: "/hospital/imaging", label: "Imaging Reports", icon: ImageIcon },
    { href: "/hospital/integrations", label: "Data Source Integration", icon: Link2 },
    { href: "/hospital/handoff", label: "AI Handoff Reports", icon: Sparkles },
    { href: "/hospital/chat", label: "Admission Chat", icon: MessageSquare },
    { href: "/hospital/billing", label: "Billing Management", icon: Receipt },
    { href: "/hospital/opd", label: "OPD Queue Management", icon: Clock },
    { href: "/hospital/followups", label: "Follow-ups", icon: Calendar },
    { href: "/hospital/notifications", label: "Facility Alerts", icon: Bell },
    { href: "/hospital/profile", label: "Hospital Profile", icon: HospitalIcon },
  ];

  const mobileBottomLinks = [
    { href: "/hospital/dashboard", label: "Home", icon: LayoutDashboard },
    { href: "/hospital/search", label: "Patients", icon: Search },
    { href: "/hospital/integrations", label: "Integrations", icon: Link2 },
    { href: "/hospital/profile", label: "Profile", icon: HospitalIcon },
  ];

  return (
    <div className="min-h-screen bg-[#F5F9FE] text-[#172B45] flex flex-col md:flex-row pb-20 md:pb-0">
      {/* Unified Desktop Sidebar */}
      <aside className="hidden md:flex w-64 bg-[#FFFFFF] border-r border-[#DCE7F2] text-[#172B45] flex-col justify-between shrink-0 h-screen sticky top-0">
        <div className="overflow-y-auto">
          <div className="p-5 border-b border-[#DCE7F2] bg-[#173B67] text-white flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-white/15 border border-white/20 text-white flex items-center justify-center font-bold shadow-xs">
              <Building2 className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm font-bold text-white truncate">{hospitalName}</h2>
              <span className="text-[10px] font-mono text-[#EAF3FC] font-bold">{hospitalId}</span>
            </div>
          </div>

          <nav aria-label="Hospital navigation" className="p-3 space-y-1">
            {navLinks.map((item) => {
              const Icon = item.icon;
              const isActive = pathname === item.href;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`flex items-center gap-3 px-3 py-2.5 rounded-xl text-xs font-medium transition-all ${
                    isActive
                      ? "bg-[#2878C8] text-white font-semibold shadow-xs"
                      : "text-[#64748B] hover:text-[#173B67] hover:bg-[#EAF3FC]"
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </nav>
        </div>

        <div className="p-4 border-t border-[#DCE7F2]">
          <button
            onClick={handleLogout}
            className="flex items-center gap-2 text-xs text-[#64748B] hover:text-rose-600 w-full transition-colors font-semibold"
          >
            <LogOut className="w-4 h-4" /> Sign Out
          </button>
        </div>
      </aside>

      {/* Unified Navy Mobile Top Header */}
      <header className="md:hidden bg-[#173B67] text-white px-4 py-3 flex items-center justify-between sticky top-0 z-40 shadow-sm">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-white/15 border border-white/20 text-white flex items-center justify-center font-bold">
            <Building2 className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-xs font-bold leading-tight truncate max-w-[190px]">{hospitalName}</h2>
            <span className="text-[10px] text-[#EAF3FC]/85 font-mono font-semibold">
              {hospitalId} • Healthcare Provider
            </span>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Link
            href="/hospital/notifications"
            aria-label="Facility alerts"
            className="p-2 rounded-xl bg-white/10 text-white hover:bg-white/20 transition"
          >
            <Bell className="w-4 h-4" />
          </Link>
          <button
            type="button"
            aria-label={drawerOpen ? "Close menu" : "Open menu"}
            onClick={() => setDrawerOpen(!drawerOpen)}
            className="p-2 rounded-xl bg-white/15 text-white hover:bg-white/25 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
          >
            {drawerOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </header>

      {/* Mobile Navigation Drawer */}
      {drawerOpen && (
        <div className="md:hidden fixed inset-0 z-50 bg-[#172B45]/45 backdrop-blur-xs flex">
          <div className="w-72 bg-[#FFFFFF] text-[#172B45] h-full p-4 flex flex-col justify-between shadow-2xl overflow-y-auto border-r border-[#DCE7F2]">
            <div>
              <div className="flex items-center justify-between pb-4 border-b border-[#DCE7F2]">
                <span className="text-xs font-bold text-[#173B67] uppercase tracking-wider">
                  Clinical Workspace
                </span>
                <button
                  type="button"
                  aria-label="Close menu"
                  onClick={() => setDrawerOpen(false)}
                  className="text-[#64748B] hover:text-[#172B45] p-1 rounded-lg"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <nav className="mt-4 space-y-1">
                {navLinks.map((item) => {
                  const Icon = item.icon;
                  const isActive = pathname === item.href;
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={() => setDrawerOpen(false)}
                      className={`flex items-center gap-3 px-3 py-2.5 rounded-xl text-xs font-medium ${
                        isActive
                          ? "bg-[#2878C8] text-white font-semibold"
                          : "text-[#64748B] hover:bg-[#EAF3FC] hover:text-[#173B67]"
                      }`}
                    >
                      <Icon className="w-4 h-4 shrink-0" />
                      <span>{item.label}</span>
                    </Link>
                  );
                })}
              </nav>
            </div>
            <button
              onClick={handleLogout}
              className="flex items-center gap-2 text-xs text-rose-600 p-2 mt-4 hover:bg-rose-50 rounded-xl font-semibold"
            >
              <LogOut className="w-4 h-4" /> Sign Out
            </button>
          </div>
          <div className="flex-1" onClick={() => setDrawerOpen(false)} />
        </div>
      )}

      {/* Main Content Area */}
      <main className="flex-1 max-w-5xl p-4 md:p-8 mx-auto w-full">{children}</main>

      {/* Mobile Bottom Navigation Bar */}
      <nav
        aria-label="Provider mobile navigation"
        className="md:hidden fixed bottom-0 left-0 right-0 bg-[#FFFFFF]/95 backdrop-blur-md border-t border-[#DCE7F2] px-4 py-2 z-40 grid grid-cols-4 items-center shadow-lg"
      >
        {mobileBottomLinks.map((item) => {
          const Icon = item.icon;
          const isActive = pathname === item.href;
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`flex flex-col items-center justify-center py-1 rounded-xl transition ${
                isActive ? "text-[#2878C8] font-bold" : "text-[#64748B] hover:text-[#172B45]"
              }`}
            >
              <Icon className="w-5 h-5" />
              <span className="text-[11px] mt-0.5">{item.label}</span>
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
