"use client";

import { Suspense, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  ArrowLeft,
  Plus,
  Search,
  User,
  Lock,
  Calendar,
  LogOut,
  MessageSquare,
  AlertCircle,
  CheckCircle2,
  BedDouble,
} from "lucide-react";
import { createClient } from "@/utils/supabase/client";
import { formatDate, searchPatientByMR } from "@/lib/api";
import type { AdmissionConversationSummary, Patient } from "@/types";
import { Modal, Spinner } from "@/components/ui";
import { AdmissionChatWindow } from "@/components/chat/AdmissionChatWindow";

function HospitalAdmissionChatContent() {
  const supabase = createClient();
  const searchParams = useSearchParams();
  const initialConvId = searchParams.get("conversation");
  const initialMriParam = searchParams.get("mri");

  const [hospitalId, setHospitalId] = useState("HOSP-001");
  const [hospitalName, setHospitalName] = useState("City Care Hospital");
  const [staffName, setStaffName] = useState("Dr. Arun");
  const [conversations, setConversations] = useState<AdmissionConversationSummary[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(initialConvId);
  const [filterTab, setFilterTab] = useState<"all" | "admitted" | "discharged">("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Register Admission Modal State
  const [admitModalOpen, setAdmitModalOpen] = useState(Boolean(initialMriParam));
  const [mriInput, setMriInput] = useState(initialMriParam?.toUpperCase() || "");
  const [lookedUpPatient, setLookedUpPatient] = useState<Patient | null>(null);
  const [lookupPending, setLookupPending] = useState(false);
  const [admissionCode, setAdmissionCode] = useState("");
  const [admissionDate, setAdmissionDate] = useState(new Date().toISOString().slice(0, 10));
  const [expectedDischargeDate, setExpectedDischargeDate] = useState("");
  const [admissionNotes, setAdmissionNotes] = useState("");
  const [creating, setCreating] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // Discharge Confirmation Modal State
  const [dischargeTarget, setDischargeTarget] = useState<AdmissionConversationSummary | null>(null);
  const [actualDischargeDate, setActualDischargeDate] = useState(new Date().toISOString().slice(0, 10));
  const [discharging, setDischarging] = useState(false);

  const loadConversations = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const res = await fetch("/api/admissions?portal=hospital", { cache: "no-store" });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        throw new Error(data?.error || "Unable to load hospital admissions.");
      }

      const list: AdmissionConversationSummary[] = data.conversations || [];
      setConversations(list);
      setError(null);

      setSelectedId((prev) => {
        if (prev && list.some((c) => c.conversation_id === prev)) return prev;
        if (initialConvId && list.some((c) => c.conversation_id === initialConvId)) {
          return initialConvId;
        }
        return list[0]?.conversation_id || null;
      });
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to load admissions.");
    } finally {
      if (!silent) setLoading(false);
    }
  }, [initialConvId]);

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
    loadConversations(false);

    const channel = supabase
      .channel(`admission-alerts:hospital:${hId}`)
      .on("broadcast", { event: "admission_alert" }, () => {
        loadConversations(true);
      })
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "notifications",
          filter: `hospital_id=eq.${hId}`,
        },
        () => {
          loadConversations(true);
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [supabase, loadConversations]);

  const handlePatientLookup = async (mri: string) => {
    const clean = mri.trim().toUpperCase();
    if (!clean) {
      setLookedUpPatient(null);
      return;
    }
    setLookupPending(true);
    try {
      const p = await searchPatientByMR(clean);
      setLookedUpPatient(p);
    } catch {
      setLookedUpPatient(null);
    } finally {
      setLookupPending(false);
    }
  };

  useEffect(() => {
    if (initialMriParam) {
      handlePatientLookup(initialMriParam);
    }
  }, [initialMriParam]);

  const notifyPatientRealtime = (mri: string, conversationId: string) => {
    const alertChan = supabase.channel(`admission-alerts:patient:${mri.toUpperCase()}`);
    alertChan.subscribe((status) => {
      if (status === "SUBSCRIBED") {
        alertChan
          .send({
            type: "broadcast",
            event: "admission_alert",
            payload: { conversationId },
          })
          .finally(() => {
            supabase.removeChannel(alertChan);
          });
      }
    });
  };

  const handleCreateAdmission = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setCreating(true);
    try {
      const res = await fetch("/api/admissions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          hospital_id: hospitalId,
          medi_relay_id: mriInput.trim().toUpperCase(),
          admission_code: admissionCode.trim() || undefined,
          admission_date: admissionDate,
          expected_discharge_date: expectedDischargeDate || null,
          admission_notes: admissionNotes.trim() || null,
          admitted_by_staff: staffName,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        throw new Error(data?.error || "Failed to register patient admission.");
      }

      const newConvId = data.conversation?.id;
      const patientMri = data.admission?.medi_relay_id || mriInput.trim().toUpperCase();

      setAdmitModalOpen(false);
      setMriInput("");
      setLookedUpPatient(null);
      setAdmissionCode("");
      setExpectedDischargeDate("");
      setAdmissionNotes("");

      await loadConversations(true);
      if (newConvId) {
        setSelectedId(newConvId);
        notifyPatientRealtime(patientMri, newConvId);
      }
    } catch (err: unknown) {
      setFormError(err instanceof Error ? err.message : "Could not create admission.");
    } finally {
      setCreating(false);
    }
  };

  const handleConfirmDischarge = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!dischargeTarget) return;
    setDischarging(true);
    try {
      const res = await fetch(
        `/api/admissions/${encodeURIComponent(dischargeTarget.admission_id)}/discharge`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ actual_discharge_date: actualDischargeDate }),
        }
      );
      const data = await res.json();
      if (!res.ok || !data.ok) {
        throw new Error(data?.error || "Failed to discharge patient.");
      }

      const convId = dischargeTarget.conversation_id;
      const patientMri = dischargeTarget.medi_relay_id;

      // Broadcast immediate close state to open chat windows & patient alerts
      const chatChan = supabase.channel(`admission-chat:${convId}`);
      chatChan.subscribe((status) => {
        if (status === "SUBSCRIBED") {
          chatChan
            .send({
              type: "broadcast",
              event: "chat_updated",
              payload: { conversationId: convId, kind: "discharged" },
            })
            .finally(() => supabase.removeChannel(chatChan));
        }
      });
      notifyPatientRealtime(patientMri, convId);

      setDischargeTarget(null);
      await loadConversations(true);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Discharge failed.");
    } finally {
      setDischarging(false);
    }
  };

  const filteredConversations = conversations.filter((c) => {
    if (filterTab === "admitted" && c.admission_status !== "admitted") return false;
    if (filterTab === "discharged" && c.admission_status !== "discharged") return false;
    if (searchQuery.trim()) {
      const q = searchQuery.trim().toLowerCase();
      return (
        c.patient_name.toLowerCase().includes(q) ||
        c.medi_relay_id.toLowerCase().includes(q) ||
        c.admission_code.toLowerCase().includes(q)
      );
    }
    return true;
  });

  const activeCount = conversations.filter((c) => c.admission_status === "admitted").length;
  const totalUnread = conversations.reduce((acc, c) => acc + (c.unread_count || 0), 0);

  if (loading) {
    return (
      <div className="min-h-[50vh] flex flex-col items-center justify-center">
        <Spinner className="w-8 h-8 text-[#2878C8]" />
        <p className="text-xs text-[#64748B] mt-2">Loading admission conversations...</p>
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
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="font-headline text-xl font-bold text-[#172B45]">
                Admission Chat Management
              </h1>
              {totalUnread > 0 && (
                <span className="bg-rose-500 text-white text-[10px] font-bold px-2 py-0.5 rounded-full">
                  {totalUnread} unread
                </span>
              )}
            </div>
            <p className="text-xs text-[#64748B]">
              {hospitalName} ({hospitalId}) • {activeCount} active admission{activeCount === 1 ? "" : "s"}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => {
            setFormError(null);
            setAdmitModalOpen(true);
          }}
          className="inline-flex items-center justify-center gap-1.5 bg-[#2878C8] hover:bg-[#173B67] text-white font-bold px-4 py-2.5 rounded-xl text-xs shadow-xs transition shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>Register Admission</span>
        </button>
      </div>

      {error && (
        <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 flex items-start gap-2.5 text-xs text-amber-900">
          <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {/* Search & Lifecycle Filters */}
      <div className="flex flex-col sm:flex-row gap-2.5 items-stretch sm:items-center justify-between">
        <div className="relative flex-1 max-w-sm">
          <Search className="w-4 h-4 text-[#2878C8] absolute left-3 top-2.5" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search patient, MR-ID, or ADM-ID..."
            className="w-full bg-[#FFFFFF] border border-[#DCE7F2] rounded-xl pl-9 pr-3 py-2 text-xs text-[#172B45] focus:border-[#2878C8] focus:outline-none"
          />
        </div>

        <div className="flex items-center gap-1.5 bg-[#EAF3FC] p-1 rounded-xl border border-[#DCE7F2] text-xs">
          {[
            { key: "all", label: `All (${conversations.length})` },
            { key: "admitted", label: `Admitted (${activeCount})` },
            { key: "discharged", label: `Discharged (${conversations.length - activeCount})` },
          ].map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setFilterTab(tab.key as "all" | "admitted" | "discharged")}
              className={`px-3 py-1.5 rounded-lg font-semibold transition ${
                filterTab === tab.key
                  ? "bg-[#FFFFFF] text-[#173B67] shadow-xs"
                  : "text-[#64748B] hover:text-[#172B45]"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {conversations.length === 0 ? (
        <div className="bg-[#FFFFFF] border border-[#DCE7F2] rounded-2xl p-8 text-center space-y-3 shadow-xs">
          <div className="w-12 h-12 rounded-2xl bg-[#EAF3FC] text-[#2878C8] flex items-center justify-center mx-auto">
            <BedDouble className="w-6 h-6" />
          </div>
          <h2 className="font-headline font-bold text-sm text-[#172B45]">
            No Patient Admissions Registered for {hospitalName}
          </h2>
          <p className="text-xs text-[#64748B] max-w-md mx-auto">
            Register an inpatient admission to automatically activate an isolated temporary chat between{" "}
            <strong>{hospitalName}</strong> and the admitted patient until actual discharge.
          </p>
          <button
            type="button"
            onClick={() => setAdmitModalOpen(true)}
            className="inline-flex items-center gap-1.5 bg-[#2878C8] hover:bg-[#173B67] text-white font-bold px-4 py-2.5 rounded-xl text-xs transition"
          >
            <Plus className="w-4 h-4" />
            <span>Register First Admission</span>
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          {/* Admitted Patients & Conversations List */}
          <div className="lg:col-span-5 space-y-2.5">
            {filteredConversations.length === 0 ? (
              <div className="bg-[#FFFFFF] border border-[#DCE7F2] rounded-2xl p-6 text-center text-xs text-[#64748B]">
                No admissions match your filter.
              </div>
            ) : (
              filteredConversations.map((conv) => {
                const isClosed =
                  conv.conversation_status === "closed" || conv.admission_status === "discharged";
                const isSelected = selectedId === conv.conversation_id;

                return (
                  <button
                    key={conv.conversation_id}
                    type="button"
                    onClick={() => setSelectedId(conv.conversation_id)}
                    className={`w-full text-left rounded-2xl p-3.5 border transition shadow-xs ${
                      isSelected
                        ? "bg-[#EAF3FC] border-[#2878C8] ring-1 ring-[#2878C8]/30"
                        : "bg-[#FFFFFF] border-[#DCE7F2] hover:border-[#2878C8]/60"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-start gap-2.5 min-w-0">
                        <div
                          className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                            isClosed
                              ? "bg-slate-100 text-slate-500"
                              : "bg-[#FFFFFF] border border-[#DCE7F2] text-[#2878C8]"
                          }`}
                        >
                          <User className="w-4 h-4" />
                        </div>
                        <div className="min-w-0">
                          <h3 className="font-headline font-bold text-xs text-[#172B45] truncate">
                            {conv.patient_name}
                          </h3>
                          <p className="text-[11px] font-mono text-[#64748B]">
                            {conv.medi_relay_id} • {conv.admission_code}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        {conv.unread_count > 0 && (
                          <span className="bg-rose-500 text-white text-[10px] font-bold px-2 py-0.5 rounded-full">
                            {conv.unread_count} new
                          </span>
                        )}
                        {isClosed ? (
                          <span className="inline-flex items-center gap-1 bg-slate-100 text-slate-600 text-[10px] font-bold px-2 py-0.5 rounded-full">
                            <Lock className="w-2.5 h-2.5" />
                            Discharged
                          </span>
                        ) : (
                          <span className="bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-bold px-2 py-0.5 rounded-full">
                            Admitted
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="mt-2 flex items-center gap-3 text-[10px] text-[#64748B]">
                      <span className="inline-flex items-center gap-1">
                        <Calendar className="w-3 h-3 text-[#2878C8]" />
                        {formatDate(conv.admission_date)}
                      </span>
                      {conv.expected_discharge_date && !isClosed && (
                        <span>Exp: {formatDate(conv.expected_discharge_date)}</span>
                      )}
                      {conv.actual_discharge_date && isClosed && (
                        <span>Discharged: {formatDate(conv.actual_discharge_date)}</span>
                      )}
                    </div>

                    {conv.last_message_preview && (
                      <p className="mt-1.5 text-[11px] text-[#172B45]/80 line-clamp-1">
                        <span className="font-semibold text-[#2878C8]">
                          {conv.last_message_sender_role === "hospital" ? "Hospital: " : "Patient: "}
                        </span>
                        {conv.last_message_preview}
                      </p>
                    )}
                  </button>
                );
              })
            )}
          </div>

          {/* Selected Chat Thread */}
          <div className="lg:col-span-7">
            {selectedId ? (
              <AdmissionChatWindow
                key={selectedId}
                portal="hospital"
                conversationId={selectedId}
                senderName={`${staffName} (${hospitalName})`}
                onStatusChange={() => loadConversations(true)}
                onDischargeClick={(conv) => {
                  setActualDischargeDate(new Date().toISOString().slice(0, 10));
                  setDischargeTarget(conv);
                }}
                discharging={discharging}
              />
            ) : (
              <div className="bg-[#FFFFFF] border border-[#DCE7F2] rounded-2xl p-8 text-center space-y-2 text-xs text-[#64748B]">
                <MessageSquare className="w-6 h-6 text-[#2878C8] mx-auto" />
                <p>Select an admitted patient to open their conversation.</p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Register Patient Admission Modal */}
      <Modal
        open={admitModalOpen}
        onClose={() => setAdmitModalOpen(false)}
        title="Register Patient Admission & Chat"
      >
        <form onSubmit={handleCreateAdmission} className="space-y-3.5 text-xs">
          {formError && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 font-medium">
              {formError}
            </div>
          )}

          <div className="bg-[#F5F9FE] border border-[#DCE7F2] rounded-xl p-2.5 flex items-center justify-between text-[11px]">
            <span className="text-[#64748B]">Admitting Hospital</span>
            <span className="font-bold text-[#173B67]">
              {hospitalName} ({hospitalId})
            </span>
          </div>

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
                {lookupPending ? "Checking..." : "Verify ID"}
              </button>
            </div>
            {lookedUpPatient && (
              <div className="flex items-center gap-1.5 text-[11px] text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg px-2.5 py-1.5 mt-1">
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                <span>
                  Verified: <strong>{lookedUpPatient.full_name}</strong> ({lookedUpPatient.gender || "Patient"},{" "}
                  {lookedUpPatient.blood_group || "N/A"})
                </span>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="font-semibold text-[#64748B]">
                Admission ID <span className="font-normal">(optional)</span>
              </label>
              <input
                type="text"
                value={admissionCode}
                onChange={(e) => setAdmissionCode(e.target.value.toUpperCase())}
                placeholder="Auto-generated ADM-YYYY-XXXX"
                className="w-full bg-[#F5F9FE] border border-[#DCE7F2] rounded-xl px-3 py-2 font-mono uppercase text-[#172B45] focus:border-[#2878C8] focus:outline-none"
              />
            </div>

            <div className="space-y-1">
              <label className="font-semibold text-[#64748B]">Admitting Staff</label>
              <input
                type="text"
                value={staffName}
                onChange={(e) => setStaffName(e.target.value)}
                className="w-full bg-[#F5F9FE] border border-[#DCE7F2] rounded-xl px-3 py-2 text-[#172B45] focus:border-[#2878C8] focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="font-semibold text-[#64748B]">Admission Date *</label>
              <input
                type="date"
                required
                value={admissionDate}
                onChange={(e) => setAdmissionDate(e.target.value)}
                className="w-full bg-[#F5F9FE] border border-[#DCE7F2] rounded-xl px-3 py-2 text-[#172B45] focus:border-[#2878C8] focus:outline-none"
              />
            </div>

            <div className="space-y-1">
              <label className="font-semibold text-[#64748B]">Expected Discharge Date</label>
              <input
                type="date"
                value={expectedDischargeDate}
                onChange={(e) => setExpectedDischargeDate(e.target.value)}
                className="w-full bg-[#F5F9FE] border border-[#DCE7F2] rounded-xl px-3 py-2 text-[#172B45] focus:border-[#2878C8] focus:outline-none"
              />
            </div>
          </div>

          <p className="text-[11px] text-[#64748B] bg-[#EAF3FC]/70 border border-[#DCE7F2] rounded-xl px-3 py-2">
            An independent chat opens immediately upon admission and remains active until you explicitly mark the patient as <strong>Actually Discharged</strong> (passing the expected date does not close the chat).
          </p>

          <div className="space-y-1">
            <label className="font-semibold text-[#64748B]">Ward / Admission Notes</label>
            <textarea
              rows={2}
              value={admissionNotes}
              onChange={(e) => setAdmissionNotes(e.target.value)}
              placeholder="e.g. Ward 3B, Bed 12 — Post-operative monitoring"
              className="w-full bg-[#F5F9FE] border border-[#DCE7F2] rounded-xl px-3 py-2 text-[#172B45] focus:border-[#2878C8] focus:outline-none"
            />
          </div>

          <button
            type="submit"
            disabled={creating}
            className="w-full bg-[#2878C8] hover:bg-[#173B67] text-white font-bold py-3 rounded-xl flex items-center justify-center gap-2 transition disabled:opacity-60"
          >
            <Plus className="w-4 h-4" />
            <span>{creating ? "Creating Admission & Chat..." : "Admit Patient & Activate Chat"}</span>
          </button>
        </form>
      </Modal>

      {/* Discharge Confirmation Modal */}
      <Modal
        open={Boolean(dischargeTarget)}
        onClose={() => setDischargeTarget(null)}
        title="Confirm Patient Discharge"
      >
        {dischargeTarget && (
          <form onSubmit={handleConfirmDischarge} className="space-y-4 text-xs">
            <div className="bg-rose-50 border border-rose-200 rounded-xl p-3 text-rose-900 space-y-1">
              <p className="font-bold">
                Discharging {dischargeTarget.patient_name} ({dischargeTarget.medi_relay_id})
              </p>
              <p className="text-[11px]">
                Admission <strong>{dischargeTarget.admission_code}</strong> will be marked as{" "}
                <strong>Discharged</strong> and its temporary conversation will automatically close (read-only).
              </p>
            </div>

            <div className="space-y-1">
              <label className="font-semibold text-[#64748B]">Actual Discharge Date *</label>
              <input
                type="date"
                required
                value={actualDischargeDate}
                onChange={(e) => setActualDischargeDate(e.target.value)}
                className="w-full bg-[#F5F9FE] border border-[#DCE7F2] rounded-xl px-3 py-2 text-[#172B45] focus:border-[#2878C8] focus:outline-none"
              />
            </div>

            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setDischargeTarget(null)}
                className="px-4 py-2 rounded-xl border border-[#DCE7F2] text-[#64748B] font-semibold hover:bg-[#F5F9FE]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={discharging}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold transition disabled:opacity-50"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>{discharging ? "Closing Chat..." : "Confirm Discharge & Close Chat"}</span>
              </button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}

export default function HospitalAdmissionChatPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-[50vh] flex flex-col items-center justify-center">
          <Spinner className="w-8 h-8 text-[#2878C8]" />
          <p className="text-xs text-[#64748B] mt-2">Loading admission chat management...</p>
        </div>
      }
    >
      <HospitalAdmissionChatContent />
    </Suspense>
  );
}
