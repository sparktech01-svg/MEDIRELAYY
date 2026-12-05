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
  Sparkles,
  FilePlus2,
  ShieldCheck,
  Link2,
  Bell,
  RefreshCw,
  CheckCircle2,
  MessageSquare,
  Receipt,
  Clock,
} from "lucide-react";
import { createClient } from "@/utils/supabase/client";
import { formatDate } from "@/lib/api";
import { Spinner, StatCard } from "@/components/ui";
import { MaleDoctorAvatar } from "@/components/illustrations/DoctorIllustrations";

export default function HospitalDashboard() {
  const supabase = createClient();
  const [hospitalName, setHospitalName] = useState("City Care Hospital");
  const [hospitalId, setHospitalId] = useState("HOSP-001");
  const [stats, setStats] = useState({
    patients: 0,
    consultations: 0,
    prescriptions: 0,
    labs: 0,
    imaging: 0,
    appointments: 0,
  });
  const [recentActivity, setRecentActivity] = useState<any[]>([]);
  const [integrations, setIntegrations] = useState<any[]>([]);
  const [admissions, setAdmissions] = useState<any[]>([]);
  const [bills, setBills] = useState<any[]>([]);
  const [opdQueue, setOpdQueue] = useState<any[]>([]);
  const [syncingHms, setSyncingHms] = useState(false);
  const [loading, setLoading] = useState(true);

  const loadStats = async (hId: string) => {
    try {
      const [
        { count: patientsCount },
        { count: consultationsCount },
        { count: prescriptionsCount },
        { count: labsCount },
        { count: imagingCount },
        { count: appointmentsCount },
        { data: activity },
        intResp,
        admResp,
        billResp,
        opdResp,
      ] = await Promise.all([
        supabase.from("patients").select("*", { count: "exact", head: true }),
        supabase.from("consultations").select("*", { count: "exact", head: true }),
        supabase.from("prescriptions").select("*", { count: "exact", head: true }),
        supabase.from("lab_reports").select("*", { count: "exact", head: true }),
        supabase.from("imaging_reports").select("*", { count: "exact", head: true }),
        supabase.from("appointments").select("*", { count: "exact", head: true }),
        supabase.from("patient_timeline").select("*").order("created_at", { ascending: false }).limit(5),
        fetch(`/api/hospital/integrations?hospital_id=${encodeURIComponent(hId)}`).then((r) => r.json()).catch(() => null),
        fetch("/api/admissions?portal=hospital", { cache: "no-store" }).then((r) => r.json()).catch(() => null),
        fetch("/api/billing?portal=hospital", { cache: "no-store" }).then((r) => r.json()).catch(() => null),
        fetch("/api/opd/registrations?portal=hospital", { cache: "no-store" }).then((r) => r.json()).catch(() => null),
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
      if (intResp?.ok) {
        setIntegrations(intResp.integrations || []);
      }
      if (admResp?.ok) {
        setAdmissions(admResp.conversations || []);
      }
      if (billResp?.ok) {
        setBills(billResp.bills || []);
      }
      if (opdResp?.ok) {
        setOpdQueue(opdResp.registrations || []);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let hId = "HOSP-001";
    try {
      const stored = localStorage.getItem("medirelay_current_hospital");
      if (stored) {
        const parsed = JSON.parse(stored);
        if (parsed.name) setHospitalName(parsed.name);
        if (parsed.hospital_id) {
          hId = parsed.hospital_id;
          setHospitalId(hId);
        }
      }
    } catch {}
    loadStats(hId);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleQuickHmsSync = async () => {
    if (integrations.length === 0) return;
    setSyncingHms(true);
    try {
      for (const item of integrations) {
        await fetch("/api/hospital/integrations", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ id: item.id, hospital_id: hospitalId }),
        }).catch(() => {});
      }
      await loadStats(hospitalId);
    } finally {
      setSyncingHms(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-[50vh] flex flex-col items-center justify-center">
        <Spinner className="w-8 h-8 text-[#2878C8]" />
        <p className="text-xs text-[#64748B] mt-2">Loading clinical workspace...</p>
      </div>
    );
  }

  const activeAdmissionsCount = admissions.filter((a) => a.admission_status === "admitted").length;
  const unreadChatCount = admissions.reduce((acc, a) => acc + (a.unread_count || 0), 0);
  const pendingBillsCount = bills.filter((b) => b.payment_status !== "Paid").length;
  const opdWaitingCount = opdQueue.filter(
    (q) => q.queue_status === "Waiting" || q.queue_status === "In Consultation"
  ).length;

  const providerTiles = [
    {
      href: "/hospital/search",
      title: "Patient History Search",
      subtitle: `${stats.patients} registered`,
      icon: Search,
    },
    {
      href: "/hospital/consultations",
      title: "Record Reconstruction",
      subtitle: "Consultations & notes",
      icon: FilePlus2,
    },
    {
      href: "/hospital/labs",
      title: "Incoming Records",
      subtitle: "AI Lab OCR & upload",
      icon: Microscope,
    },
    {
      href: "/hospital/integrations",
      title: "Data Source Integration",
      subtitle: "HMS API connectors",
      icon: Link2,
    },
    {
      href: "/hospital/records/MR-1001?tab=sources",
      title: "Source Verification",
      subtitle: "Provenance & signoff",
      icon: ShieldCheck,
    },
    {
      href: "/hospital/handoff",
      title: "AI Handoff Reports",
      subtitle: "Generate clinical summary",
      icon: Sparkles,
    },
    {
      href: "/hospital/chat",
      title: "Admission Chat Management",
      subtitle:
        activeAdmissionsCount > 0
          ? `${activeAdmissionsCount} active${unreadChatCount > 0 ? ` • ${unreadChatCount} unread` : ""}`
          : "Admit & message patients",
      icon: MessageSquare,
    },
    {
      href: "/hospital/billing",
      title: "Billing Management",
      subtitle:
        bills.length > 0
          ? `${bills.length} bills • ${pendingBillsCount} pending`
          : "Invoices & payment status",
      icon: Receipt,
    },
    {
      href: "/hospital/opd",
      title: "OPD Queue Management",
      subtitle:
        opdWaitingCount > 0
          ? `${opdWaitingCount} active in queue`
          : "Doctor-wise queues & wait ETA",
      icon: Clock,
    },
  ];

  return (
    <div className="space-y-6">
      {/* Unified Navy/Blue Provider Welcome Header */}
      <div className="bg-gradient-to-br from-[#173B67] to-[#2878C8] text-white rounded-2xl p-5 shadow-md flex items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <MaleDoctorAvatar className="w-14 h-14 shrink-0 ring-2 ring-white/30 rounded-full" />
          <div>
            <h1 className="font-headline text-xl font-bold tracking-tight">
              Hi, Dr. Arun
            </h1>
            <p className="text-xs text-[#EAF3FC] font-medium">
              Healthcare Provider • <span className="font-semibold text-white">{hospitalName}</span>{" "}
              <span className="font-mono text-[11px] text-[#EAF3FC]/80">({hospitalId})</span>
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <Link
            href="/hospital/notifications"
            aria-label="Provider alerts"
            className="p-2.5 rounded-xl bg-white/15 border border-white/20 text-white hover:bg-white/25 transition"
          >
            <Bell className="w-5 h-5" />
          </Link>
        </div>
      </div>

      {/* Live HMS Database Connector Bar */}
      <div className="bg-[#FFFFFF] border border-[#DCE7F2] rounded-2xl p-3.5 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 text-xs">
          <div className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${integrations.length > 0 ? "bg-emerald-50 text-emerald-600" : "bg-[#EAF3FC] text-[#2878C8]"}`}>
            {integrations.length > 0 ? <CheckCircle2 className="w-4 h-4" /> : <Link2 className="w-4 h-4" />}
          </div>
          <div>
            {integrations.length > 0 ? (
              <>
                <p className="font-bold text-[#172B45]">
                  HMS Connected: {integrations[0].source_name}
                </p>
                <p className="text-[11px] text-[#64748B]">
                  {integrations[0].records_synced} clinical records synced • {integrations[0].integration_type}
                </p>
              </>
            ) : (
              <>
                <p className="font-bold text-[#172B45]">External HMS Database Not Linked</p>
                <p className="text-[11px] text-[#64748B]">
                  Connect your Demo HMS API to import patient records into this dashboard.
                </p>
              </>
            )}
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {integrations.length > 0 && (
            <button
              type="button"
              onClick={handleQuickHmsSync}
              disabled={syncingHms}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#EAF3FC] hover:bg-[#DCE7F2] text-[#173B67] font-bold text-xs transition disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${syncingHms ? "animate-spin" : ""}`} />
              <span>{syncingHms ? "Syncing..." : "Sync HMS Now"}</span>
            </button>
          )}
          <Link
            href="/hospital/integrations"
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#2878C8] hover:bg-[#173B67] text-white font-bold text-xs transition"
          >
            <Link2 className="w-3.5 h-3.5" />
            <span>{integrations.length > 0 ? "Manage Sources" : "Connect HMS API"}</span>
          </Link>
        </div>
      </div>

      {/* Admission Chat Management Bar */}
      <div className="bg-[#FFFFFF] border border-[#DCE7F2] rounded-2xl p-3.5 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 text-xs">
          <div className="w-9 h-9 rounded-xl bg-[#EAF3FC] text-[#2878C8] flex items-center justify-center shrink-0">
            <MessageSquare className="w-4 h-4" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <p className="font-bold text-[#172B45]">Admission Chat Management</p>
              {unreadChatCount > 0 && (
                <span className="bg-rose-500 text-white text-[10px] font-bold px-2 py-0.5 rounded-full">
                  {unreadChatCount} unread
                </span>
              )}
            </div>
            <p className="text-[11px] text-[#64748B]">
              {activeAdmissionsCount > 0
                ? `${activeAdmissionsCount} active inpatient admission${activeAdmissionsCount === 1 ? "" : "s"} open for temporary messaging`
                : "Register inpatient admissions to start temporary admission chats until discharge"}
            </p>
          </div>
        </div>
        <Link
          href="/hospital/chat"
          className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#173B67] hover:bg-[#2878C8] text-white font-bold text-xs transition shrink-0"
        >
          <MessageSquare className="w-3.5 h-3.5" />
          <span>Manage Admissions &amp; Chat</span>
        </Link>
      </div>

      {/* 2x3 Clinical Action Grid (Unified White Cards + Light Blue Icons) */}
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
        {providerTiles.map((tile) => {
          const Icon = tile.icon;
          return (
            <Link
              key={tile.title}
              href={tile.href}
              className="bg-[#FFFFFF] border border-[#DCE7F2] hover:border-[#2878C8] rounded-2xl p-4 shadow-xs hover:shadow-md transition flex flex-col items-center text-center"
            >
              <div className="w-12 h-12 rounded-2xl flex items-center justify-center mb-2.5 bg-[#EAF3FC] text-[#2878C8]">
                <Icon className="w-6 h-6" />
              </div>
              <span className="font-headline text-xs sm:text-sm font-bold text-[#172B45] leading-snug">
                {tile.title}
              </span>
              <span className="text-[11px] text-[#64748B] mt-0.5">{tile.subtitle}</span>
            </Link>
          );
        })}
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

      {/* Recent Activity Timeline */}
      <div className="bg-[#FFFFFF] border border-[#DCE7F2] rounded-2xl p-5 space-y-4 shadow-xs">
        <div className="flex items-center justify-between">
          <h3 className="font-headline font-bold text-sm text-[#172B45] flex items-center gap-2">
            <Activity className="w-4 h-4 text-[#2878C8]" /> Recent Clinical Encounters
          </h3>
          <span className="text-xs text-[#64748B]">Live Hospital Feed</span>
        </div>

        <div className="divide-y divide-[#DCE7F2]">
          {recentActivity.map((item, idx) => (
            <div key={item.id || idx} className="py-3 flex items-center justify-between text-xs gap-3">
              <div className="min-w-0">
                <p className="font-bold text-[#172B45] truncate">{item.title}</p>
                <p className="text-[#64748B] mt-0.5 line-clamp-1">{item.description}</p>
              </div>
              <div className="text-right shrink-0">
                <Link
                  href={`/hospital/records/${item.medi_relay_id}`}
                  className="font-mono text-[#173B67] font-bold bg-[#EAF3FC] hover:bg-[#DCE7F2] px-2.5 py-0.5 rounded-full text-[11px] border border-[#DCE7F2]"
                >
                  {item.medi_relay_id}
                </Link>
                <p className="text-[10px] text-[#64748B] mt-1">{formatDate(item.event_date)}</p>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
