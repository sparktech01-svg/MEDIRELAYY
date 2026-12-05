"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Clock,
  Building2,
  Stethoscope,
  RefreshCw,
  AlertCircle,
  CheckCircle2,
  Info,
  Siren,
} from "lucide-react";
import { createClient } from "@/utils/supabase/client";
import { formatDate, formatDateTime } from "@/lib/api";
import type {
  DoctorAvailabilityStatus,
  HospitalDepartment,
  OpdDoctorOption,
  OpdRegistration,
} from "@/types";
import { Spinner } from "@/components/ui";

interface OpdHospitalOption {
  hospital_id: string;
  name: string;
  city: string | null;
  state: string | null;
}

function doctorAvailabilityLabel(status?: DoctorAvailabilityStatus) {
  switch (status) {
    case "on_break":
      return { text: "On Break", cls: "bg-amber-50 text-amber-800 border-amber-200" };
    case "unavailable":
      return { text: "Unavailable", cls: "bg-rose-50 text-rose-700 border-rose-200" };
    case "in_emergency":
      return { text: "Emergency Hold", cls: "bg-rose-50 text-rose-700 border-rose-200" };
    default:
      return { text: "Available", cls: "bg-emerald-50 text-emerald-700 border-emerald-200" };
  }
}

export default function PatientOpdPage() {
  const supabase = createClient();

  const [hospitals, setHospitals] = useState<OpdHospitalOption[]>([]);
  const [departments, setDepartments] = useState<HospitalDepartment[]>([]);
  const [doctors, setDoctors] = useState<OpdDoctorOption[]>([]);
  const [registrations, setRegistrations] = useState<OpdRegistration[]>([]);

  const [selectedHospitalId, setSelectedHospitalId] = useState("");
  const [selectedDepartmentId, setSelectedDepartmentId] = useState("");
  const [selectedDoctorId, setSelectedDoctorId] = useState("");
  const [complaint, setComplaint] = useState("");

  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [createdMsg, setCreatedMsg] = useState<string | null>(null);

  const loadData = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const [optRes, regRes] = await Promise.all([
        fetch("/api/opd/options", { cache: "no-store" }).then((r) => r.json()),
        fetch("/api/opd/registrations?portal=patient", { cache: "no-store" }).then((r) => r.json()),
      ]);

      if (!optRes?.ok) {
        throw new Error(optRes?.error || "Unable to load hospital directory.");
      }

      const hospList: OpdHospitalOption[] = optRes.hospitals || [];
      const deptList: HospitalDepartment[] = optRes.departments || [];
      const docList: OpdDoctorOption[] = optRes.doctors || [];

      setHospitals(hospList);
      setDepartments(deptList);
      setDoctors(docList);

      if (regRes?.ok) {
        setRegistrations(regRes.registrations || []);
      } else if (regRes?.error) {
        setError(regRes.error);
      }

      setSelectedHospitalId((prevHosp) => {
        const hId = prevHosp || hospList[0]?.hospital_id || "";
        const hDepts = deptList.filter((d) => d.hospital_id === hId);
        setSelectedDepartmentId((prevDept) => {
          const dId =
            prevDept && hDepts.some((d) => d.id === prevDept)
              ? prevDept
              : hDepts[0]?.id || "";
          const dDocs = docList.filter(
            (doc) => doc.hospital_id === hId && (!dId || doc.department_id === dId)
          );
          setSelectedDoctorId((prevDoc) =>
            prevDoc && dDocs.some((doc) => doc.id === prevDoc)
              ? prevDoc
              : dDocs[0]?.id || ""
          );
          return dId;
        });
        return hId;
      });
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to load OPD information.");
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData(false);
  }, [loadData]);

  // Real-time updates for patient tokens & doctor queue movements
  useEffect(() => {
    const mri = (
      (typeof window !== "undefined" && localStorage.getItem("medirelay_current_mri")) ||
      "MR-1001"
    ).toUpperCase();

    const activeDoctorIds = Array.from(
      new Set(
        registrations
          .filter((r) => r.queue_status === "Waiting" || r.queue_status === "In Consultation")
          .map((r) => r.doctor_id)
      )
    );

    const channels = activeDoctorIds.map((docId) =>
      supabase
        .channel(`opd-queue:doctor:${docId}`)
        .on("broadcast", { event: "opd_updated" }, () => {
          loadData(true);
        })
        .subscribe()
    );

    const notifChannel = supabase
      .channel(`opd-patient-notif:${mri}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "notifications",
          filter: `medi_relay_id=eq.${mri}`,
        },
        () => {
          loadData(true);
        }
      )
      .subscribe();

    const interval = setInterval(() => {
      if (typeof document !== "undefined" && document.visibilityState === "visible") {
        loadData(true);
      }
    }, 10000);

    return () => {
      clearInterval(interval);
      channels.forEach((ch) => supabase.removeChannel(ch));
      supabase.removeChannel(notifChannel);
    };
  }, [supabase, registrations, loadData]);

  const handleHospitalChange = (hId: string) => {
    setSelectedHospitalId(hId);
    const hDepts = departments.filter((d) => d.hospital_id === hId);
    const nextDept = hDepts[0]?.id || "";
    setSelectedDepartmentId(nextDept);
    const dDocs = doctors.filter(
      (doc) => doc.hospital_id === hId && (!nextDept || doc.department_id === nextDept)
    );
    setSelectedDoctorId(dDocs[0]?.id || "");
  };

  const handleDepartmentChange = (deptId: string) => {
    setSelectedDepartmentId(deptId);
    const dDocs = doctors.filter(
      (doc) => doc.hospital_id === selectedHospitalId && doc.department_id === deptId
    );
    setSelectedDoctorId(dDocs[0]?.id || "");
  };

  const handleRegisterOpd = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setCreatedMsg(null);
    setSubmitting(true);

    try {
      const res = await fetch("/api/opd/registrations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          portal: "patient",
          hospital_id: selectedHospitalId,
          doctor_id: selectedDoctorId,
          priority_type: "normal",
          chief_complaint: complaint.trim() || null,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        throw new Error(data?.error || "Unable to generate OPD token.");
      }

      setComplaint("");
      setCreatedMsg(`OPD Token ${data.registration?.token_number} generated successfully!`);
      await loadData(true);

      // Broadcast refresh to hospital queue dashboard
      const hChan = supabase.channel(`opd-queue:hospital:${selectedHospitalId}`);
      hChan.subscribe((s) => {
        if (s === "SUBSCRIBED") {
          hChan
            .send({ type: "broadcast", event: "opd_updated", payload: { doctorId: selectedDoctorId } })
            .finally(() => supabase.removeChannel(hChan));
        }
      });
    } catch (err: unknown) {
      setFormError(err instanceof Error ? err.message : "OPD registration failed.");
    } finally {
      setSubmitting(false);
    }
  };

  const hospitalDepts = departments.filter((d) => d.hospital_id === selectedHospitalId);
  const deptDoctors = doctors.filter(
    (doc) =>
      doc.hospital_id === selectedHospitalId &&
      (!selectedDepartmentId || doc.department_id === selectedDepartmentId)
  );

  const activeTokens = registrations.filter(
    (r) => r.queue_status === "Waiting" || r.queue_status === "In Consultation"
  );
  const pastTokens = registrations.filter(
    (r) =>
      r.queue_status === "Completed" ||
      r.queue_status === "Cancelled" ||
      r.queue_status === "Missed"
  );

  if (loading) {
    return (
      <div className="min-h-[60vh] flex flex-col items-center justify-center p-6">
        <Spinner className="w-8 h-8 text-[#2878C8]" />
        <p className="text-xs text-[#64748B] mt-2">Loading OPD queue &amp; doctor availability...</p>
      </div>
    );
  }

  return (
    <div className="px-4 sm:px-6 pt-5 pb-8 space-y-5">
      {/* Header */}
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Link
            href="/patient/dashboard"
            aria-label="Back to dashboard"
            className="p-2 rounded-xl bg-[#FFFFFF] border border-[#DCE7F2] text-[#64748B] hover:text-[#2878C8] transition"
          >
            <ArrowLeft className="w-4 h-4" />
          </Link>
          <div>
            <h1 className="font-headline text-xl font-bold text-[#172B45]">
              OPD Registration &amp; Queue
            </h1>
            <p className="text-xs text-[#64748B]">
              Book doctor-wise OPD tokens and track live waiting time estimates
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => loadData(true)}
          aria-label="Refresh queue"
          className="p-2 rounded-xl bg-[#FFFFFF] border border-[#DCE7F2] text-[#2878C8] hover:bg-[#EAF3FC] transition"
        >
          <RefreshCw className="w-4 h-4" />
        </button>
      </div>

      {/* Variability Disclaimer */}
      <div className="bg-[#EAF3FC] border border-[#DCE7F2] rounded-2xl p-3.5 flex items-start gap-2.5 text-xs text-[#173B67]">
        <Info className="w-4 h-4 text-[#2878C8] shrink-0 mt-0.5" />
        <p>
          Estimated waiting and consultation times are calculated per doctor using their historical consultation durations and live queue progress. Estimates can change depending on actual hospital conditions, emergencies, or doctor breaks.
        </p>
      </div>

      {error && (
        <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 flex items-start gap-2.5 text-xs text-amber-900">
          <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {/* Active OPD Tokens / Live Queue Tracking */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="font-headline font-bold text-sm text-[#172B45]">
            My OPD Token &amp; Live Queue Tracking
          </h2>
          <span className="text-[11px] font-mono font-bold text-[#2878C8]">
            {activeTokens.length} Active
          </span>
        </div>

        {activeTokens.length === 0 ? (
          <div className="bg-[#FFFFFF] border border-[#DCE7F2] rounded-2xl p-5 text-center text-xs text-[#64748B] shadow-xs">
            You do not have an active OPD queue token right now. Register below to generate one.
          </div>
        ) : (
          <div className="space-y-3">
            {activeTokens.map((tok) => {
              const docAvail = doctorAvailabilityLabel(tok.doctor_availability_status);
              const inConsult = tok.queue_status === "In Consultation";

              return (
                <div
                  key={tok.id}
                  className="bg-[#FFFFFF] border-2 border-[#DCE7F2] rounded-2xl p-4 shadow-xs space-y-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="space-y-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span
                          className={`font-mono text-xs font-bold px-2.5 py-0.5 rounded-full ${
                            tok.priority_type === "emergency"
                              ? "bg-rose-600 text-white"
                              : "bg-[#173B67] text-white"
                          }`}
                        >
                          {tok.token_number}
                        </span>
                        <span
                          className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full border ${
                            inConsult
                              ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                              : "bg-[#EAF3FC] text-[#2878C8] border-[#DCE7F2]"
                          }`}
                        >
                          {inConsult ? "Now In Consultation" : tok.queue_status}
                        </span>
                        {tok.priority_type === "emergency" && (
                          <span className="inline-flex items-center gap-1 text-[10px] font-bold text-rose-700 bg-rose-50 border border-rose-200 px-2 py-0.5 rounded-full">
                            <Siren className="w-3 h-3" /> Priority
                          </span>
                        )}
                      </div>
                      <h3 className="font-headline font-bold text-sm text-[#172B45]">
                        {tok.doctor_name}{" "}
                        <span className="text-xs font-normal text-[#2878C8]">
                          • {tok.department_name}
                        </span>
                      </h3>
                      <p className="text-[11px] text-[#64748B] flex items-center gap-1">
                        <Building2 className="w-3.5 h-3.5 text-[#2878C8]" />
                        <span>{tok.hospital_name || tok.hospital_id}</span>
                      </p>
                    </div>

                    <span
                      className={`text-[10px] font-bold px-2 py-0.5 rounded-full border shrink-0 ${docAvail.cls}`}
                    >
                      Doctor: {docAvail.text}
                    </span>
                  </div>

                  {tok.doctor_status_note && tok.doctor_availability_status !== "available" && (
                    <div className="text-[11px] bg-amber-50 border border-amber-200 text-amber-900 rounded-xl px-3 py-1.5">
                      Notice: {tok.doctor_status_note}
                    </div>
                  )}

                  {!inConsult && (
                    <div className="grid grid-cols-3 gap-2 bg-[#F5F9FE] border border-[#DCE7F2] rounded-xl p-3 text-center text-xs">
                      <div>
                        <span className="text-[10px] text-[#64748B] block">Patients Ahead</span>
                        <strong className="font-headline text-base text-[#172B45]">
                          {tok.patients_ahead_count}
                        </strong>
                      </div>
                      <div>
                        <span className="text-[10px] text-[#64748B] block">Est. Waiting</span>
                        <strong className="font-headline text-base text-[#2878C8]">
                          ~{Math.round(Number(tok.predicted_wait_minutes || 0))} min
                        </strong>
                      </div>
                      <div>
                        <span className="text-[10px] text-[#64748B] block">Est. Consult Time</span>
                        <strong className="font-mono text-[11px] text-[#173B67]">
                          {new Date(tok.estimated_consultation_at).toLocaleTimeString("en-IN", {
                            hour: "2-digit",
                            minute: "2-digit",
                          })}
                        </strong>
                      </div>
                    </div>
                  )}

                  <div className="flex items-center justify-between text-[10px] text-[#64748B]">
                    <span>Registered: {formatDateTime(tok.registered_at)}</span>
                    <span>Queue Date: {formatDate(tok.queue_date)}</span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* New OPD Registration Form */}
      <section className="bg-[#FFFFFF] border border-[#DCE7F2] rounded-2xl p-5 shadow-xs space-y-4">
        <div className="flex items-center gap-2 border-b border-[#DCE7F2] pb-2.5">
          <div className="w-9 h-9 rounded-xl bg-[#EAF3FC] text-[#2878C8] flex items-center justify-center">
            <Stethoscope className="w-5 h-5" />
          </div>
          <div>
            <h2 className="font-headline font-bold text-sm text-[#172B45]">
              Register for OPD Consultation
            </h2>
            <p className="text-[11px] text-[#64748B]">
              Choose hospital, department, and doctor to generate an instant OPD token
            </p>
          </div>
        </div>

        {createdMsg && (
          <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{createdMsg}</span>
          </div>
        )}

        {formError && (
          <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-medium">
            {formError}
          </div>
        )}

        <form onSubmit={handleRegisterOpd} className="space-y-3.5 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="font-semibold text-[#64748B]">1. Select Hospital *</label>
              <select
                required
                value={selectedHospitalId}
                onChange={(e) => handleHospitalChange(e.target.value)}
                className="w-full bg-[#F5F9FE] border border-[#DCE7F2] rounded-xl px-3 py-2.5 text-[#172B45] focus:border-[#2878C8] focus:outline-none"
              >
                {hospitals.map((h) => (
                  <option key={h.hospital_id} value={h.hospital_id}>
                    {h.name} ({h.hospital_id})
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <label className="font-semibold text-[#64748B]">2. Select Department *</label>
              <select
                required
                value={selectedDepartmentId}
                onChange={(e) => handleDepartmentChange(e.target.value)}
                className="w-full bg-[#F5F9FE] border border-[#DCE7F2] rounded-xl px-3 py-2.5 text-[#172B45] focus:border-[#2878C8] focus:outline-none"
              >
                {hospitalDepts.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="space-y-2">
            <label className="font-semibold text-[#64748B] block">
              3. Choose Preferred Doctor *
            </label>
            {deptDoctors.length === 0 ? (
              <p className="text-xs text-[#64748B] bg-[#F5F9FE] rounded-xl p-3">
                No doctors listed for this department.
              </p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {deptDoctors.map((doc) => {
                  const badge = doctorAvailabilityLabel(doc.availability_status);
                  const isChosen = selectedDoctorId === doc.id;
                  return (
                    <button
                      key={doc.id}
                      type="button"
                      onClick={() => setSelectedDoctorId(doc.id)}
                      className={`text-left p-3 rounded-xl border transition ${
                        isChosen
                          ? "bg-[#EAF3FC] border-[#2878C8] ring-1 ring-[#2878C8]/30"
                          : "bg-[#F5F9FE] border-[#DCE7F2] hover:border-[#2878C8]/60"
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <span className="font-bold text-[#172B45]">{doc.name}</span>
                        <span
                          className={`text-[10px] font-bold px-2 py-0.5 rounded-full border shrink-0 ${badge.cls}`}
                        >
                          {badge.text}
                        </span>
                      </div>
                      <p className="text-[11px] text-[#64748B] mt-0.5">
                        {doc.specialization || "OPD Consultant"}
                      </p>
                      {doc.status_note && doc.availability_status !== "available" && (
                        <p className="text-[10px] text-amber-800 mt-1">{doc.status_note}</p>
                      )}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <div className="space-y-1">
            <label className="font-semibold text-[#64748B]">4. Symptoms / Reason for Visit</label>
            <input
              type="text"
              value={complaint}
              onChange={(e) => setComplaint(e.target.value)}
              placeholder="e.g. Fever & cough since 2 days, or follow-up check"
              className="w-full bg-[#F5F9FE] border border-[#DCE7F2] rounded-xl px-3 py-2.5 text-[#172B45] focus:border-[#2878C8] focus:outline-none"
            />
          </div>

          <button
            type="submit"
            disabled={submitting || !selectedDoctorId}
            className="w-full bg-[#2878C8] hover:bg-[#173B67] text-white font-bold py-3 rounded-xl flex items-center justify-center gap-2 shadow-xs transition disabled:opacity-60"
          >
            <Clock className="w-4 h-4" />
            <span>
              {submitting ? "Generating Token & Wait Estimate..." : "Generate OPD Queue Token"}
            </span>
          </button>
        </form>
      </section>

      {/* Past / Closed OPD Tokens */}
      {pastTokens.length > 0 && (
        <section className="space-y-2.5">
          <h2 className="font-headline font-bold text-sm text-[#64748B]">
            Previous OPD Visits ({pastTokens.length})
          </h2>
          <div className="bg-[#FFFFFF] border border-[#DCE7F2] rounded-2xl divide-y divide-[#DCE7F2] shadow-xs">
            {pastTokens.slice(0, 8).map((tok) => (
              <div
                key={tok.id}
                className="p-3.5 flex items-center justify-between gap-3 text-xs"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-bold text-[#173B67]">{tok.token_number}</span>
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-100 text-slate-700">
                      {tok.queue_status}
                    </span>
                  </div>
                  <p className="font-semibold text-[#172B45] mt-0.5 truncate">
                    {tok.doctor_name} • {tok.hospital_name || tok.hospital_id}
                  </p>
                </div>
                <div className="text-right text-[11px] text-[#64748B] shrink-0">
                  <p>{formatDate(tok.queue_date)}</p>
                  {tok.actual_duration_minutes !== null && (
                    <p className="text-emerald-700 font-medium">
                      {tok.actual_duration_minutes} min
                    </p>
                  )}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
