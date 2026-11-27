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
    { href: "/hospital/consultations", label: "New Consultation", icon: Stethoscope },
    { href: "/hospital/prescriptions", label: "Prescriptions", icon: Pill },
    { href: "/hospital/labs", label: "AI Lab Reports", icon: Microscope },
    { href: "/hospital/imaging", label: "Imaging Reports", icon: ImageIcon },
    { href: "/hospital/followups", label: "Follow-ups", icon: Calendar },
    { href: "/hospital/notifications", label: "Facility Alerts", icon: Building2 },
    { href: "/hospital/profile", label: "Hospital Profile", icon: HospitalIcon },
  ];

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col md:flex-row">
      {/* Desktop Sidebar */}
      <aside className="hidden md:flex w-64 bg-slate-900 text-slate-300 flex-col justify-between shrink-0 h-screen sticky top-0">
        <div>
          <div className="p-5 border-b border-slate-800 flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-accent-600 text-white flex items-center justify-center font-bold">
              <Building2 className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm font-bold text-white truncate">{hospitalName}</h2>
              <span className="text-[10px] font-mono text-accent-400 font-semibold">{hospitalId}</span>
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
                      ? "bg-accent-600 text-white font-semibold"
                      : "text-slate-400 hover:text-slate-200 hover:bg-slate-800/60"
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </nav>
        </div>

        <div className="p-4 border-t border-slate-800">
          <button
            onClick={handleLogout}
            className="flex items-center gap-2 text-xs text-slate-400 hover:text-error-400 w-full transition-colors"
          >
            <LogOut className="w-4 h-4" /> Sign Out
          </button>
        </div>
      </aside>

      {/* Mobile Top Header */}
      <header className="md:hidden bg-slate-900 text-white p-4 flex items-center justify-between sticky top-0 z-40 shadow-sm">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-accent-600 flex items-center justify-center font-bold">
            <Building2 className="w-4 h-4" />
          </div>
          <div>
            <h2 className="text-xs font-bold leading-tight truncate max-w-[200px]">{hospitalName}</h2>
            <span className="text-[10px] text-accent-400 font-mono">{hospitalId}</span>
          </div>
        </div>
        <button
          type="button"
          aria-label={drawerOpen ? "Close menu" : "Open menu"}
          onClick={() => setDrawerOpen(!drawerOpen)}
          className="p-1.5 rounded-lg bg-slate-800 text-slate-300 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-400"
        >
          {drawerOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
        </button>
      </header>

      {/* Mobile Navigation Drawer */}
      {drawerOpen && (
        <div className="md:hidden fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex">
          <div className="w-72 bg-slate-900 text-slate-300 h-full p-4 flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between pb-4 border-b border-slate-800">
                <span className="text-xs font-bold text-white uppercase tracking-wider">Hospital Menu</span>
                <button
                  type="button"
                  aria-label="Close menu"
                  onClick={() => setDrawerOpen(false)}
                  className="text-slate-400 hover:text-white p-1 rounded-lg"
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
                        isActive ? "bg-accent-600 text-white font-semibold" : "text-slate-400 hover:bg-slate-800"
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
              className="flex items-center gap-2 text-xs text-error-400 p-2 hover:bg-slate-800 rounded-xl"
            >
              <LogOut className="w-4 h-4" /> Sign Out
            </button>
          </div>
          <div className="flex-1" onClick={() => setDrawerOpen(false)} />
        </div>
      )}

      {/* Main Content Area */}
      <main className="flex-1 max-w-5xl p-4 md:p-8 mx-auto w-full">{children}</main>
    </div>
  );
}
