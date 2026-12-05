"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Plus,
  Siren,
  Clock,
  Users,
  Stethoscope,
  Play,
  CheckCircle2,
  XCircle,
  UserX,
  Coffee,
  AlertCircle,
  RefreshCw,
  Activity,
} from "lucide-react";
import { createClient } from "@/utils/supabase/client";
import { formatDateTime, searchPatientByMR } from "@/lib/api";
import type {
  DoctorAvailabilityStatus,
  DoctorQueueSummaryStat,
  HospitalDepartment,
  OpdDoctorOption,
  OpdRegistration,
  Patient,
} from "@/types";
import { Modal, Spinner } from "@/components/ui";

function availabilityBadge(status: DoctorAvailabilityStatus) {
  switch (status) {
    case "on_break":
      return {
        label: "On Break",
        cls: "bg-amber-50 text-amber-800 border-amber-200",
      };
    case "unavailable":
      return {
        label: "Unavailable",
        cls: "bg-rose-50 text-rose-700 border-rose-200",
      };
    case "in_emergency":
      return {
        label: "Emergency Hold",
        cls: "bg-rose-50 text-rose-700 border-rose-200",
      };
    default:
      return {
        label: "Available",
        cls: "bg-emerald-50 text-emerald-700 border-emerald-200",
      };
  }
}

function queueStatusBadge(status: OpdRegistration["queue_status"]) {
  switch (status) {
    case "In Consultation":
      return "bg-[#2878C8] text-white border-[#2878C8]";
    case "Completed":
      return "bg-emerald-50 text-emerald-700 border-emerald-200";
    case "Cancelled":
      return "bg-slate-100 text-slate-600 border-slate-200";
    case "Missed":
      return "bg-rose-50 text-rose-700 border-rose-200";
    default:
      return "bg-[#EAF3FC] text-[#173B67] border-[#DCE7F2]";
  }
}

export default function HospitalOpdQueuePage() {
  const supabase = createClient();
  const [hospitalId, setHospitalId] = useState("HOSP-001");
  const [hospitalName, setHospitalName] = useState("City Care Hospital");
  const [staffName, setStaffName] = useState("Dr. Arun");

  const [departments, setDepartments] = useState<HospitalDepartment[]>([]);
  const [doctors, setDoctors] = useState<OpdDoctorOption[]>([]);
  const [registrations, setRegistrations] = useState<OpdRegistration[]>([]);
  const [historyStats, setHistoryStats] = useState<DoctorQueueSummaryStat[]>([]);
  const [selectedDoctorId, setSelectedDoctorId] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<string>("active");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  // Register Normal / Emergency Modal
  const [registerModalMode, setRegisterModalMode] = useState<"normal" | "emergency" | null>(null);
  const [mriInput, setMriInput] = useState("");
  const [verifiedPatient, setVerifiedPatient] = useState<Patient | null>(null);
  const [lookupPending, setLookupPending] = useState(false);
  const [selectedDeptId, setSelectedDeptId] = useState("");
  const [regDoctorId, setRegDoctorId] = useState("");
  const [complaint, setComplaint] = useState("");
  const [submittingReg, setSubmittingReg] = useState(false);
  const [regError, setRegError] = useState<string | null>(null);

  // Doctor Availability Modal
  const [availDoctor, setAvailDoctor] = useState<OpdDoctorOption | null>(null);
  const [availStatus, setAvailStatus] = useState<DoctorAvailabilityStatus>("available");
  const [breakMins, setBreakMins] = useState("15");
  const [delayMins, setDelayMins] = useState("0");
  const [availNote, setAvailNote] = useState("");
  const [savingAvail, setSavingAvail] = useState(false);

  const loadOpdData = useCallback(async (hId: string, silent = false) => {
    if (!silent) setLoading(true);
    try {
      const [optRes, regRes] = await Promise.all([
        fetch("/api/opd/options", { cache: "no-store" }).then((r) => r.json()),
        fetch("/api/opd/registrations?portal=hospital", { cache: "no-store" }).then((r) => r.json()),
      ]);

      if (!optRes?.ok) {
        throw new Error(optRes?.error || "Unable to load hospital doctors & departments.");
      }
      if (!regRes?.ok) {
        throw new Error(regRes?.error || "Unable to load OPD queues.");
      }

      const hospDepts = (optRes.departments || []).filter(
        (d: HospitalDepartment) => d.hospital_id.toUpperCase() === hId
      );
      const hospDocs = (optRes.doctors || []).filter(
        (d: OpdDoctorOption) => d.hospital_id.toUpperCase() === hId
      );

      setDepartments(hospDepts);
      setDoctors(hospDocs);
      setRegistrations(regRes.registrations || []);
      setHistoryStats(regRes.history_stats || []);
      setError(null);

      if (hospDepts.length > 0 && !selectedDeptId) {
        setSelectedDeptId(hospDepts[0].id);
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to load OPD dashboard.");
    } finally {
      if (!silent) setLoading(false);
    }
  }, [selectedDeptId]);

  useEffect(() => {
    let hId = "HOSP-001";
    try {
      const stored = localStorage.getItem("medirelay_current_hospital");
      if (stored) {
        const parsed = JSON.parse(stored);
        if (parsed.hospital_id) hId = parsed.hospital_id.toUpperCase();
        if (parsed.name) setHospitalName(parsed.name);
        if (parsed.staff_name) setStaffName(parsed.staff_name);
      }
    } catch {}
    setHospitalId(hId);
    loadOpdData(hId, false);

    const channel = supabase
      .channel(`opd-queue:hospital:${hId}`)
      .on("broadcast", { event: "opd_updated" }, () => {
        loadOpdData(hId, true);
      })
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "opd_registrations",
          filter: `hospital_id=eq.${hId}`,
        },
        () => {
          loadOpdData(hId, true);
        }
      )
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "doctor_availability",
          filter: `hospital_id=eq.${hId}`,
        },
        () => {
          loadOpdData(hId, true);
        }
      )
      .subscribe();

    const interval = setInterval(() => {
      if (typeof document !== "undefined" && document.visibilityState === "visible") {
        loadOpdData(hId, true);
      }
    }, 15000);

    return () => {
      clearInterval(interval);
      supabase.removeChannel(channel);
    };
  }, [supabase, loadOpdData]);

  const broadcastDoctorQueueUpdate = (doctorId: string) => {
    const ch1 = supabase.channel(`opd-queue:hospital:${hospitalId}`);
    ch1.subscribe((s) => {
      if (s === "SUBSCRIBED") {
        ch1.send({ type: "broadcast", event: "opd_updated", payload: { doctorId } }).finally(() =>
          supabase.removeChannel(ch1)
        );
      }
    });
    const ch2 = supabase.channel(`opd-queue:doctor:${doctorId}`);
    ch2.subscribe((s) => {
      if (s === "SUBSCRIBED") {
        ch2.send({ type: "broadcast", event: "opd_updated", payload: { doctorId } }).finally(() =>
          supabase.removeChannel(ch2)
        );
      }
    });
  };

  const openRegisterModal = (mode: "normal" | "emergency") => {
    setRegError(null);
    setMriInput("");
    setVerifiedPatient(null);
    setComplaint("");
    if (doctors.length > 0) {
      const firstDoc = selectedDoctorId !== "all"
        ? doctors.find((d) => d.id === selectedDoctorId) || doctors[0]
        : doctors[0];
      setSelectedDeptId(firstDoc.department_id || departments[0]?.id || "");
      setRegDoctorId(firstDoc.id);
    }
    setRegisterModalMode(mode);
  };

  const handlePatientLookup = async (raw: string) => {
    const clean = raw.trim().toUpperCase();
    if (!clean) {
      setVerifiedPatient(null);
      return;
    }
    setLookupPending(true);
    try {
      const p = await searchPatientByMR(clean);
      setVerifiedPatient(p);
    } catch {
      setVerifiedPatient(null);
    } finally {
      setLookupPending(false);
    }
  };

  const handleCreateRegistration = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!registerModalMode) return;
    setRegError(null);
    setSubmittingReg(true);

    try {
      const res = await fetch("/api/opd/registrations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          portal: "hospital",
          hospital_id: hospitalId,
          doctor_id: regDoctorId,
          medi_relay_id: mriInput.trim().toUpperCase(),
          priority_type: registerModalMode,
          chief_complaint: complaint.trim() || null,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        throw new Error(data?.error || "Unable to register OPD token.");
      }

      setRegisterModalMode(null);
      await loadOpdData(hospitalId, true);
      broadcastDoctorQueueUpdate(regDoctorId);
    } catch (err: unknown) {
      setRegError(err instanceof Error ? err.message : "Failed to register OPD patient.");
    } finally {
      setSubmittingReg(false);
    }
  };

  const handleUpdateTokenStatus = async (
    reg: OpdRegistration,
    newStatus: OpdRegistration["queue_status"]
  ) => {
    setBusyId(reg.id);
    setError(null);
    try {
      const res = await fetch(`/api/opd/registrations/${encodeURIComponent(reg.id)}/status`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ queue_status: newStatus }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        throw new Error(data?.error || "Unable to update token status.");
      }
      await loadOpdData(hospitalId, true);
      broadcastDoctorQueueUpdate(reg.doctor_id);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Status update failed.");
    } finally {
      setBusyId(null);
    }
  };

  const openAvailabilityModal = (doc: OpdDoctorOption) => {
    setAvailDoctor(doc);
    setAvailStatus(doc.availability_status || "available");
    setBreakMins(String(doc.break_duration_minutes || 15));
    setDelayMins(String(doc.manual_delay_minutes || 0));
    setAvailNote(doc.status_note || "");
  };

  const handleSaveAvailability = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!availDoctor) return;
    setSavingAvail(true);
    try {
      const res = await fetch(
        `/api/opd/doctors/${encodeURIComponent(availDoctor.id)}/availability`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            availability_status: availStatus,
            break_duration_minutes: availStatus === "on_break" ? Number(breakMins) || 15 : 0,
            manual_delay_minutes: Number(delayMins) || 0,
            status_note: availNote.trim() || null,
            staff_name: staffName,
          }),
        }
      );
      const data = await res.json();
      if (!res.ok || !data.ok) {
        throw new Error(data?.error || "Failed to update availability.");
      }
      const docId = availDoctor.id;
      setAvailDoctor(null);
      await loadOpdData(hospitalId, true);
      broadcastDoctorQueueUpdate(docId);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Availability update failed.");
    } finally {
      setSavingAvail(false);
    }
  };

  const getDoctorMetrics = (doc: OpdDoctorOption) => {
    const docRegs = registrations.filter((r) => r.doctor_id === doc.id);
    const waiting = docRegs.filter((r) => r.queue_status === "Waiting");
    const current = docRegs.find((r) => r.queue_status === "In Consultation") || null;
    const stat = historyStats.find((s) => s.doctor_id === doc.id);

    const hasDocAvg = (stat?.doctor_completed_count || 0) >= 3 && stat?.doctor_avg_minutes;
    const avgDuration = hasDocAvg
      ? Number(stat!.doctor_avg_minutes)
      : Number(stat?.department_avg_minutes || stat?.default_avg_minutes || 12);

    const lastWaiting = waiting[waiting.length - 1];
    const currentWaitForNew = lastWaiting
      ? Math.round(Number(lastWaiting.predicted_wait_minutes || 0) + avgDuration)
      : current
      ? Math.round(avgDuration * 0.5)
      : doc.availability_status === "on_break"
      ? doc.break_duration_minutes || 10
      : doc.availability_status === "unavailable" || doc.availability_status === "in_emergency"
      ? Math.max(doc.manual_delay_minutes || 0, 20)
      : doc.manual_delay_minutes || 0;

    return {
      totalToday: docRegs.length,
      waitingCount: waiting.length,
      current,
      avgDuration,
      avgSource: hasDocAvg ? "Doctor History" : "Dept Fallback",
      nextWaitMinutes: currentWaitForNew,
    };
  };

  const modalDoctors = doctors.filter((d) =>
    selectedDeptId ? d.department_id === selectedDeptId : true
  );

  const visibleRegistrations = registrations.filter((r) => {
    if (selectedDoctorId !== "all" && r.doctor_id !== selectedDoctorId) return false;
    if (statusFilter === "active") {
      return r.queue_status === "Waiting" || r.queue_status === "In Consultation";
    }
    if (statusFilter === "done") {
      return (
        r.queue_status === "Completed" ||
        r.queue_status === "Cancelled" ||
        r.queue_status === "Missed"
      );
    }
    return true;
  });

  if (loading) {
    return (
      <div className="min-h-[50vh] flex flex-col items-center justify-center">
        <Spinner className="w-8 h-8 text-[#2878C8]" />
        <p className="text-xs text-[#64748B] mt-2">Loading live doctor-wise OPD queues...</p>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Link
            href="/hospital/dashboard"
            aria-label="Back to dashboard"
            className="p-2 rounded-xl bg-[#FFFFFF] border border-[#DCE7F2] text-[#64748B] hover:text-[#2878C8] transition"
          >
            <ArrowLeft className="w-4 h-4" />
          </Link>
          <div>
            <h1 className="font-headline text-xl font-bold text-[#172B45]">
              OPD Queue Management
            </h1>
            <p className="text-xs text-[#64748B]">
              {hospitalName} ({hospitalId}) • Independent Doctor-Wise Queues &amp; Wait Estimation
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={() => loadOpdData(hospitalId, true)}
            aria-label="Refresh queues"
            className="p-2.5 rounded-xl bg-[#FFFFFF] border border-[#DCE7F2] text-[#2878C8] hover:bg-[#EAF3FC] transition"
          >
            <RefreshCw className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => openRegisterModal("emergency")}
            className="inline-flex items-center gap-1.5 bg-rose-600 hover:bg-rose-700 text-white font-bold px-3.5 py-2.5 rounded-xl text-xs shadow-xs transition"
          >
            <Siren className="w-4 h-4" />
            <span>Emergency Priority</span>
          </button>
          <button
            type="button"
            onClick={() => openRegisterModal("normal")}
            className="inline-flex items-center gap-1.5 bg-[#2878C8] hover:bg-[#173B67] text-white font-bold px-3.5 py-2.5 rounded-xl text-xs shadow-xs transition"
          >
            <Plus className="w-4 h-4" />
            <span>Register OPD Patient</span>
          </button>
        </div>
      </div>

      {/* Predictor Transparency Notice */}
      <div className="bg-[#EAF3FC] border border-[#DCE7F2] rounded-2xl p-3.5 flex items-start gap-2.5 text-xs text-[#173B67]">
        <Activity className="w-4 h-4 text-[#2878C8] shrink-0 mt-0.5" />
        <p>
          <strong>Prediction Engine (`historical-average-v1`):</strong> Each doctor maintains an independent queue. Waiting times use that doctor&apos;s historical consultation duration average (or department fallback when &lt; 3 completed consultations), current consultation elapsed progress, time-of-day workload factor, emergency priority, breaks, and delays. Structured for future ML regression upgrade.
        </p>
      </div>

      {error && (
        <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 flex items-start gap-2.5 text-xs text-amber-900">
          <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {/* Doctor-Wise Queue Summary Cards */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between">
          <h2 className="font-headline font-bold text-sm text-[#172B45]">
            Doctor-Wise Live Queues ({doctors.length})
          </h2>
          {selectedDoctorId !== "all" && (
            <button
              type="button"
              onClick={() => setSelectedDoctorId("all")}
              className="text-xs font-semibold text-[#2878C8] hover:underline"
            >
              Show All Doctors
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {doctors.map((doc) => {
            const metrics = getDoctorMetrics(doc);
            const badge = availabilityBadge(doc.availability_status);
            const isSelected = selectedDoctorId === doc.id;
            const deptName =
              departments.find((d) => d.id === doc.department_id)?.name ||
              doc.specialization ||
              "General Medicine";

            return (
              <div
                key={doc.id}
                onClick={() => setSelectedDoctorId(isSelected ? "all" : doc.id)}
                className={`bg-[#FFFFFF] rounded-2xl p-4 border shadow-xs transition cursor-pointer space-y-3 ${
                  isSelected
                    ? "border-[#2878C8] ring-2 ring-[#2878C8]/20 bg-[#F5F9FE]"
                    : "border-[#DCE7F2] hover:border-[#2878C8]/60"
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h3 className="font-headline font-bold text-sm text-[#172B45] truncate">
                      {doc.name}
                    </h3>
                    <p className="text-[11px] font-semibold text-[#2878C8]">{deptName}</p>
                  </div>
                  <span
                    className={`text-[10px] font-bold px-2 py-0.5 rounded-full border shrink-0 ${badge.cls}`}
                  >
                    {badge.label}
                  </span>
                </div>

                <div className="grid grid-cols-3 gap-2 text-center bg-[#F5F9FE] border border-[#DCE7F2] rounded-xl p-2 text-xs">
                  <div>
                    <span className="text-[10px] text-[#64748B] block">Registered</span>
                    <strong className="font-headline text-[#172B45]">{metrics.totalToday}</strong>
                  </div>
                  <div>
                    <span className="text-[10px] text-[#64748B] block">Waiting</span>
                    <strong className="font-headline text-[#2878C8]">{metrics.waitingCount}</strong>
                  </div>
                  <div>
                    <span className="text-[10px] text-[#64748B] block">Next Est. Wait</span>
                    <strong className="font-headline text-[#173B67]">
                      ~{metrics.nextWaitMinutes}m
                    </strong>
                  </div>
                </div>

                <div className="text-[11px] space-y-1 text-[#64748B]">
                  <div className="flex justify-between">
                    <span>Current Patient:</span>
                    <strong className="text-[#172B45]">
                      {metrics.current
                        ? `${metrics.current.token_number} (${metrics.current.patient_name || metrics.current.medi_relay_id})`
                        : "Idle"}
                    </strong>
                  </div>
                  <div className="flex justify-between">
                    <span>Avg Duration ({metrics.avgSource}):</span>
                    <strong className="font-mono text-[#173B67]">{metrics.avgDuration} min</strong>
                  </div>
                </div>

                <div className="pt-1 flex items-center justify-between gap-2 border-t border-[#DCE7F2]">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      openAvailabilityModal(doc);
                    }}
                    className="inline-flex items-center gap-1 text-[11px] font-bold text-[#173B67] bg-[#EAF3FC] hover:bg-[#DCE7F2] px-2.5 py-1.5 rounded-lg transition"
                  >
                    <Coffee className="w-3.5 h-3.5 text-[#2878C8]" />
                    <span>Availability / Break</span>
                  </button>
                  <span className="text-[10px] font-semibold text-[#2878C8]">
                    {isSelected ? "Filtered" : "Click to filter queue"}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Queue List Table/Cards */}
      <div className="bg-[#FFFFFF] border border-[#DCE7F2] rounded-2xl p-4 shadow-xs space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Users className="w-4 h-4 text-[#2878C8]" />
            <h2 className="font-headline font-bold text-sm text-[#172B45]">
              {selectedDoctorId === "all"
                ? "Daily Registrations Across Doctors"
                : `Queue — ${doctors.find((d) => d.id === selectedDoctorId)?.name || "Doctor"}`}
            </h2>
          </div>

          <div className="flex items-center gap-1 bg-[#EAF3FC] p-1 rounded-xl border border-[#DCE7F2] text-xs">
            {[
              { key: "active", label: "Active Queue" },
              { key: "done", label: "Completed / Closed" },
              { key: "all", label: "All Today" },
            ].map((t) => (
              <button
                key={t.key}
                type="button"
                onClick={() => setStatusFilter(t.key)}
                className={`px-3 py-1 rounded-lg font-semibold transition ${
                  statusFilter === t.key
                    ? "bg-[#FFFFFF] text-[#173B67] shadow-xs"
                    : "text-[#64748B] hover:text-[#172B45]"
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>

        {visibleRegistrations.length === 0 ? (
          <div className="p-8 text-center text-xs text-[#64748B]">
            No OPD tokens in this view for today. Click <strong>Register OPD Patient</strong> or{" "}
            <strong>Emergency Priority</strong> above to add one.
          </div>
        ) : (
          <div className="divide-y divide-[#DCE7F2]">
            {visibleRegistrations.map((reg) => {
              const isBusy = busyId === reg.id;
              return (
                <div
                  key={reg.id}
                  className="py-3.5 flex flex-col md:flex-row md:items-center justify-between gap-3"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span
                        className={`font-mono text-xs font-bold px-2.5 py-0.5 rounded-full border ${
                          reg.priority_type === "emergency"
                            ? "bg-rose-600 text-white border-rose-600"
                            : "bg-[#173B67] text-white border-[#173B67]"
                        }`}
                      >
                        {reg.token_number}
                      </span>
                      <span
                        className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${queueStatusBadge(
                          reg.queue_status
                        )}`}
                      >
                        {reg.queue_status}
                      </span>
                      {reg.priority_type === "emergency" && (
                        <span className="inline-flex items-center gap-1 text-[10px] font-bold text-rose-700 bg-rose-50 border border-rose-200 px-2 py-0.5 rounded-full">
                          <Siren className="w-3 h-3" /> Emergency Priority
                        </span>
                      )}
                      <span className="text-[11px] font-semibold text-[#2878C8]">
                        {reg.doctor_name} ({reg.department_name})
                      </span>
                    </div>

                    <div className="text-xs font-bold text-[#172B45]">
                      {reg.patient_name || "Patient"}{" "}
                      <span className="font-mono font-normal text-[#64748B]">
                        ({reg.medi_relay_id})
                      </span>
                    </div>

                    <div className="flex items-center gap-3 flex-wrap text-[11px] text-[#64748B]">
                      <span>Registered: {formatDateTime(reg.registered_at)}</span>
                      {reg.queue_status === "Waiting" && (
                        <>
                          <span>
                            Ahead: <strong className="text-[#172B45]">{reg.patients_ahead_count}</strong>
                          </span>
                          <span className="inline-flex items-center gap-1 text-[#173B67] font-semibold">
                            <Clock className="w-3 h-3 text-[#2878C8]" />
                            Est. Wait: ~{Math.round(Number(reg.predicted_wait_minutes || 0))} min (
                            {formatDateTime(reg.estimated_consultation_at)})
                          </span>
                        </>
                      )}
                      {reg.queue_status === "Completed" && reg.actual_duration_minutes !== null && (
                        <span className="text-emerald-700 font-semibold">
                          Actual Duration: {reg.actual_duration_minutes} min
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Consultation Status Controls */}
                  <div className="flex items-center gap-1.5 flex-wrap shrink-0">
                    {reg.queue_status === "Waiting" && (
                      <>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleUpdateTokenStatus(reg, "In Consultation")}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-[#2878C8] hover:bg-[#173B67] text-white font-bold text-[11px] transition disabled:opacity-50"
                        >
                          <Play className="w-3 h-3" /> Start Consult
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleUpdateTokenStatus(reg, "Missed")}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-amber-300 bg-amber-50 text-amber-800 font-semibold text-[11px] hover:bg-amber-100 disabled:opacity-50"
                        >
                          <UserX className="w-3 h-3" /> Missed
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleUpdateTokenStatus(reg, "Cancelled")}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-[#DCE7F2] text-[#64748B] font-semibold text-[11px] hover:bg-slate-50 disabled:opacity-50"
                        >
                          <XCircle className="w-3 h-3" /> Cancel
                        </button>
                      </>
                    )}

                    {reg.queue_status === "In Consultation" && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleUpdateTokenStatus(reg, "Completed")}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-[11px] transition disabled:opacity-50"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" /> Complete &amp; Record Duration
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Register OPD / Emergency Modal */}
      <Modal
        open={Boolean(registerModalMode)}
        onClose={() => setRegisterModalMode(null)}
        title={
          registerModalMode === "emergency"
            ? "Emergency Priority Registration"
            : "Register OPD Patient Token"
        }
      >
        <form onSubmit={handleCreateRegistration} className="space-y-3.5 text-xs">
          {registerModalMode === "emergency" && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 flex items-start gap-2">
              <Siren className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              <p>
                Issues an <strong>EMG-XXX</strong> priority token placed ahead of the normal OPD queue for the selected doctor and recalculates waiting patients&apos; estimates immediately.
              </p>
            </div>
          )}

          {regError && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 font-medium">
              {regError}
            </div>
          )}

          <div className="space-y-1">
            <label className="font-semibold text-[#64748B]">Patient MediRelay ID *</label>
            <div className="flex gap-2">
              <input
                type="text"
                required
                value={mriInput}
                onChange={(e) => setMriInput(e.target.value.toUpperCase())}
                onBlur={() => handlePatientLookup(mriInput)}
                placeholder="e.g. MR-1001"
                className="flex-1 bg-[#F5F9FE] border border-[#DCE7F2] rounded-xl px-3 py-2 font-mono uppercase text-[#172B45] focus:border-[#2878C8] focus:outline-none"
              />
              <button
                type="button"
                onClick={() => handlePatientLookup(mriInput)}
                disabled={lookupPending || !mriInput.trim()}
                className="px-3 py-2 rounded-xl bg-[#EAF3FC] hover:bg-[#DCE7F2] text-[#173B67] font-bold transition disabled:opacity-50"
              >
                {lookupPending ? "Checking..." : "Verify"}
              </button>
            </div>
            {verifiedPatient && (
              <div className="flex items-center gap-1.5 text-[11px] text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg px-2.5 py-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                <span>
                  Verified: <strong>{verifiedPatient.full_name}</strong> ({verifiedPatient.medi_relay_id})
                </span>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="font-semibold text-[#64748B]">Department *</label>
              <select
                value={selectedDeptId}
                onChange={(e) => {
                  const dId = e.target.value;
                  setSelectedDeptId(dId);
                  const firstMatch = doctors.find((d) => d.department_id === dId);
                  if (firstMatch) setRegDoctorId(firstMatch.id);
                }}
                className="w-full bg-[#F5F9FE] border border-[#DCE7F2] rounded-xl px-3 py-2 text-[#172B45] focus:border-[#2878C8] focus:outline-none"
              >
                {departments.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <label className="font-semibold text-[#64748B]">Doctor *</label>
              <select
                required
                value={regDoctorId}
                onChange={(e) => setRegDoctorId(e.target.value)}
                className="w-full bg-[#F5F9FE] border border-[#DCE7F2] rounded-xl px-3 py-2 text-[#172B45] focus:border-[#2878C8] focus:outline-none"
              >
                {modalDoctors.map((doc) => (
                  <option key={doc.id} value={doc.id}>
                    {doc.name} ({availabilityBadge(doc.availability_status).label})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="space-y-1">
            <label className="font-semibold text-[#64748B]">
              {registerModalMode === "emergency" ? "Emergency Triage Note *" : "Visit Reason / Symptoms"}
            </label>
            <textarea
              rows={2}
              required={registerModalMode === "emergency"}
              value={complaint}
              onChange={(e) => setComplaint(e.target.value)}
              placeholder={
                registerModalMode === "emergency"
                  ? "Brief emergency presentation..."
                  : "Optional OPD visit reason..."
              }
              className="w-full bg-[#F5F9FE] border border-[#DCE7F2] rounded-xl px-3 py-2 text-[#172B45] focus:border-[#2878C8] focus:outline-none"
            />
          </div>

          <button
            type="submit"
            disabled={submittingReg}
            className={`w-full text-white font-bold py-3 rounded-xl flex items-center justify-center gap-2 transition disabled:opacity-60 ${
              registerModalMode === "emergency"
                ? "bg-rose-600 hover:bg-rose-700"
                : "bg-[#2878C8] hover:bg-[#173B67]"
            }`}
          >
            {registerModalMode === "emergency" ? <Siren className="w-4 h-4" /> : <Stethoscope className="w-4 h-4" />}
            <span>
              {submittingReg
                ? "Issuing Token & Calculating Wait..."
                : registerModalMode === "emergency"
                ? "Issue Emergency Priority Token"
                : "Generate OPD Queue Token"}
            </span>
          </button>
        </form>
      </Modal>

      {/* Doctor Availability & Break Modal */}
      <Modal
        open={Boolean(availDoctor)}
        onClose={() => setAvailDoctor(null)}
        title={availDoctor ? `Availability — ${availDoctor.name}` : "Doctor Availability"}
      >
        {availDoctor && (
          <form onSubmit={handleSaveAvailability} className="space-y-3.5 text-xs">
            <div className="space-y-1">
              <label className="font-semibold text-[#64748B]">Availability Status *</label>
              <select
                value={availStatus}
                onChange={(e) => setAvailStatus(e.target.value as DoctorAvailabilityStatus)}
                className="w-full bg-[#F5F9FE] border border-[#DCE7F2] rounded-xl px-3 py-2 text-[#172B45]"
              >
                <option value="available">Available (Normal Consultation)</option>
                <option value="on_break">On Break</option>
                <option value="in_emergency">Attending Emergency (OPD Hold)</option>
                <option value="unavailable">Temporarily Unavailable</option>
              </select>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {availStatus === "on_break" && (
                <div className="space-y-1">
                  <label className="font-semibold text-[#64748B]">Break Duration (minutes)</label>
                  <input
                    type="number"
                    min="1"
                    max="180"
                    value={breakMins}
                    onChange={(e) => setBreakMins(e.target.value)}
                    className="w-full bg-[#F5F9FE] border border-[#DCE7F2] rounded-xl px-3 py-2"
                  />
                </div>
              )}

              <div className="space-y-1">
                <label className="font-semibold text-[#64748B]">Additional Queue Delay (min)</label>
                <input
                  type="number"
                  min="0"
                  max="180"
                  value={delayMins}
                  onChange={(e) => setDelayMins(e.target.value)}
                  className="w-full bg-[#F5F9FE] border border-[#DCE7F2] rounded-xl px-3 py-2"
                />
              </div>
            </div>

            <div className="space-y-1">
              <label className="font-semibold text-[#64748B]">Status / Delay Note</label>
              <input
                type="text"
                value={availNote}
                onChange={(e) => setAvailNote(e.target.value)}
                placeholder="e.g. Ward rounds / 15-minute lunch break"
                className="w-full bg-[#F5F9FE] border border-[#DCE7F2] rounded-xl px-3 py-2"
              />
            </div>

            <button
              type="submit"
              disabled={savingAvail}
              className="w-full bg-[#173B67] hover:bg-[#2878C8] text-white font-bold py-3 rounded-xl transition disabled:opacity-50"
            >
              {savingAvail
                ? "Updating & Recalculating Queue..."
                : "Save Availability & Recalculate Wait Times"}
            </button>
          </form>
        )}
      </Modal>
    </div>
  );
}
