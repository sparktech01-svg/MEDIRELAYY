"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Building2, Phone, Mail, MapPin, LogOut } from "lucide-react";
import { createClient } from "@/utils/supabase/client";
import { StatCard } from "@/components/ui";

export default function HospitalProfile() {
  const router = useRouter();
  const supabase = createClient();
  const [hospital, setHospital] = useState({
    name: "City Care Hospital",
    hospital_id: "HOSP-001",
    address: "12 Marine Drive, Kochi",
    city: "Kochi",
    state: "Kerala",
    phone: "0484-2200100",
    email: "admin@citycare.demo",
  });

  const [counts, setCounts] = useState({
    doctors: 3,
    consultations: 0,
    prescriptions: 0,
  });

  useEffect(() => {
    try {
      const stored = localStorage.getItem("medirelay_current_hospital");
      if (stored) setHospital(JSON.parse(stored));
    } catch {}

    async function loadStats() {
      const [{ count: cCount }, { count: prCount }] = await Promise.all([
        supabase.from("consultations").select("*", { count: "exact", head: true }),
        supabase.from("prescriptions").select("*", { count: "exact", head: true }),
      ]);
      setCounts({
        doctors: 3,
        consultations: cCount || 0,
        prescriptions: prCount || 0,
      });
    }
    loadStats();
  }, [supabase]);

  const handleLogout = () => {
    document.cookie = "medirelay_hospital_id=; path=/; max-age=0";
    localStorage.removeItem("medirelay_current_hospital");
    router.push("/");
  };

  return (
    <div className="space-y-6 max-w-2xl mx-auto">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Hospital Profile</h1>
        <p className="text-xs text-slate-500">Registry credentials and facility parameters</p>
      </div>

      <div className="bg-gradient-to-br from-[#173B67] to-[#2878C8] text-white rounded-2xl p-6 shadow-md flex items-center gap-4">
        <div className="w-16 h-16 rounded-2xl bg-white/15 border border-white/25 text-white flex items-center justify-center font-bold text-2xl shrink-0">
          <Building2 className="w-8 h-8" />
        </div>
        <div>
          <h2 className="font-headline text-lg font-bold text-white">{hospital.name}</h2>
          <p className="text-xs font-mono text-[#EAF3FC] font-semibold">{hospital.hospital_id}</p>
          <p className="text-xs text-[#EAF3FC]/85 mt-1">{hospital.address}</p>
        </div>
      </div>

      <div className="grid grid-cols-3 gap-3">
        <StatCard icon={<Building2 className="w-5 h-5" />} label="Staff Doctors" value={counts.doctors} color="cyan" />
        <StatCard icon={<Building2 className="w-5 h-5" />} label="Consultations" value={counts.consultations} color="blue" />
        <StatCard icon={<Building2 className="w-5 h-5" />} label="Prescriptions" value={counts.prescriptions} color="green" />
      </div>

      <div className="card p-5 space-y-3 text-xs">
        <h3 className="font-semibold uppercase tracking-wider text-slate-500">Contact Details</h3>
        <div className="space-y-2">
          <div className="flex items-center gap-2 text-slate-700">
            <Phone className="w-4 h-4 text-slate-400" />
            <span>{hospital.phone}</span>
          </div>
          <div className="flex items-center gap-2 text-slate-700">
            <Mail className="w-4 h-4 text-slate-400" />
            <span>{hospital.email}</span>
          </div>
          <div className="flex items-center gap-2 text-slate-700">
            <MapPin className="w-4 h-4 text-slate-400" />
            <span>{hospital.address}, {hospital.city}, {hospital.state}</span>
          </div>
        </div>
      </div>

      <button
        onClick={handleLogout}
        className="btn-secondary text-error-600 hover:text-error-700 hover:bg-error-50 border-error-200 w-full text-xs py-2.5"
      >
        <LogOut className="w-4 h-4" /> Sign Out of Hospital Portal
      </button>
    </div>
  );
}
