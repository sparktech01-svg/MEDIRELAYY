"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  Users,
  Stethoscope,
  Pill,
  Microscope,
  ImageIcon,
  Calendar,
  Search,
  Activity,
  ArrowRight,
} from "lucide-react";
import { createClient } from "@/utils/supabase/client";
import { formatDate } from "@/lib/api";
import { Spinner, StatCard } from "@/components/ui";

export default function HospitalDashboard() {
  const supabase = createClient();
  const [stats, setStats] = useState({
    patients: 0,
    consultations: 0,
    prescriptions: 0,
    labs: 0,
    imaging: 0,
    appointments: 0,
  });
  const [recentActivity, setRecentActivity] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function loadStats() {
      try {
        const [
          { count: patientsCount },
          { count: consultationsCount },
          { count: prescriptionsCount },
          { count: labsCount },
          { count: imagingCount },
          { count: appointmentsCount },
          { data: activity },
        ] = await Promise.all([
          supabase.from("patients").select("*", { count: "exact", head: true }),
          supabase.from("consultations").select("*", { count: "exact", head: true }),
          supabase.from("prescriptions").select("*", { count: "exact", head: true }),
          supabase.from("lab_reports").select("*", { count: "exact", head: true }),
          supabase.from("imaging_reports").select("*", { count: "exact", head: true }),
          supabase.from("appointments").select("*", { count: "exact", head: true }),
          supabase.from("patient_timeline").select("*").order("created_at", { ascending: false }).limit(5),
        ]);

        setStats({
          patients: patientsCount || 5,
          consultations: consultationsCount || 0,
          prescriptions: prescriptionsCount || 0,
          labs: labsCount || 0,
          imaging: imagingCount || 0,
          appointments: appointmentsCount || 0,
        });
        setRecentActivity(activity || []);
      } catch (err) {
        console.error(err);
      } finally {
        setLoading(false);
      }
    }
    loadStats();
  }, [supabase]);

  if (loading) {
    return (
      <div className="min-h-[50vh] flex flex-col items-center justify-center">
        <Spinner className="w-8 h-8 text-accent-600" />
        <p className="text-xs text-slate-500 mt-2">Loading hospital statistics...</p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Clinical Dashboard</h1>
          <p className="text-xs text-slate-500">Overview of patient encounters and department workload</p>
        </div>
        <Link href="/hospital/search" className="btn-primary bg-accent-600 hover:bg-accent-700 text-xs py-2">
          <Search className="w-4 h-4" /> Patient Lookup
        </Link>
      </div>

      {/* 6 Stats Grid */}
      <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
        <StatCard icon={<Users className="w-5 h-5" />} label="Registered Patients" value={stats.patients} color="cyan" />
        <StatCard icon={<Stethoscope className="w-5 h-5" />} label="Consultations" value={stats.consultations} color="blue" />
        <StatCard icon={<Pill className="w-5 h-5" />} label="Prescriptions" value={stats.prescriptions} color="green" />
        <StatCard icon={<Microscope className="w-5 h-5" />} label="Lab Reports" value={stats.labs} color="amber" />
        <StatCard icon={<ImageIcon className="w-5 h-5" />} label="Imaging Reports" value={stats.imaging} color="blue" />
        <StatCard icon={<Calendar className="w-5 h-5" />} label="Follow-up Visits" value={stats.appointments} color="cyan" />
      </div>

      {/* Quick Action Buttons */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <Link href="/hospital/consultations" className="card p-3 text-center hover:border-accent-200 transition-colors">
          <Stethoscope className="w-5 h-5 mx-auto text-accent-600 mb-1" />
          <span className="text-xs font-semibold text-slate-800">Add Consult</span>
        </Link>
        <Link href="/hospital/prescriptions" className="card p-3 text-center hover:border-accent-200 transition-colors">
          <Pill className="w-5 h-5 mx-auto text-success-600 mb-1" />
          <span className="text-xs font-semibold text-slate-800">New Rx</span>
        </Link>
        <Link href="/hospital/labs" className="card p-3 text-center hover:border-accent-200 transition-colors">
          <Microscope className="w-5 h-5 mx-auto text-amber-600 mb-1" />
          <span className="text-xs font-semibold text-slate-800">AI Lab Upload</span>
        </Link>
        <Link href="/hospital/followups" className="card p-3 text-center hover:border-accent-200 transition-colors">
          <Calendar className="w-5 h-5 mx-auto text-primary-600 mb-1" />
          <span className="text-xs font-semibold text-slate-800">Book Visit</span>
        </Link>
      </div>

      {/* Recent Activity Timeline */}
      <div className="card p-5 space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="section-title">
            <Activity className="w-4 h-4 text-accent-600" /> Recent Clinical Encounters
          </h3>
          <span className="text-xs text-slate-400">Live Hospital Feed</span>
        </div>

        <div className="divide-y divide-slate-100">
          {recentActivity.map((item, idx) => (
            <div key={item.id || idx} className="py-3 flex items-center justify-between text-xs">
              <div>
                <p className="font-bold text-slate-800">{item.title}</p>
                <p className="text-slate-500 mt-0.5">{item.description}</p>
              </div>
              <div className="text-right shrink-0">
                <span className="font-mono text-accent-700 font-bold bg-accent-50 px-2 py-0.5 rounded text-[11px]">
                  {item.medi_relay_id}
                </span>
                <p className="text-[10px] text-slate-400 mt-1">{formatDate(item.event_date)}</p>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
