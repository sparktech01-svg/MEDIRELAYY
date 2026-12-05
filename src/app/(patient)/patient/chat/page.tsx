"use client";

import { Suspense, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  ArrowLeft,
  Building2,
  Lock,
  MessageSquare,
  AlertCircle,
  Calendar,
} from "lucide-react";
import { createClient } from "@/utils/supabase/client";
import { fetchPatientByMediRelayId, formatDate } from "@/lib/api";
import type { AdmissionConversationSummary, Patient } from "@/types";
import { Spinner } from "@/components/ui";
import { AdmissionChatWindow } from "@/components/chat/AdmissionChatWindow";

function PatientAdmissionChatContent() {
  const supabase = createClient();
  const searchParams = useSearchParams();
  const initialConvId = searchParams.get("conversation");

  const [patient, setPatient] = useState<Patient | null>(null);
  const [conversations, setConversations] = useState<AdmissionConversationSummary[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(initialConvId);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadConversations = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const mri = localStorage.getItem("medirelay_current_mri") || "MR-1001";
      const [pat, convRes] = await Promise.all([
        fetchPatientByMediRelayId(mri).catch(() => null),
        fetch("/api/admissions?portal=patient", { cache: "no-store" }).then((r) => r.json()),
      ]);
      if (pat) setPatient(pat);

      if (!convRes.ok) {
        throw new Error(convRes.error || "Unable to load admission chats.");
      }

      const list: AdmissionConversationSummary[] = convRes.conversations || [];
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
      setError(err instanceof Error ? err.message : "Failed to load admission conversations.");
    } finally {
      if (!silent) setLoading(false);
    }
  }, [initialConvId]);

  useEffect(() => {
    loadConversations(false);
  }, [loadConversations]);

  useEffect(() => {
    const mri = (localStorage.getItem("medirelay_current_mri") || "MR-1001").toUpperCase();
    const channel = supabase
      .channel(`admission-alerts:patient:${mri}`)
      .on("broadcast", { event: "admission_alert" }, () => {
        loadConversations(true);
      })
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "notifications",
          filter: `medi_relay_id=eq.${mri}`,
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

  const activeList = conversations.filter(
    (c) => c.conversation_status === "active" && c.admission_status === "admitted"
  );
  const pastList = conversations.filter(
    (c) => c.conversation_status === "closed" || c.admission_status === "discharged"
  );

  if (loading) {
    return (
      <div className="min-h-[60vh] flex flex-col items-center justify-center p-6">
        <Spinner className="w-8 h-8 text-[#2878C8]" />
        <p className="text-xs text-[#64748B] mt-2">Loading hospital admission chats...</p>
      </div>
    );
  }

  return (
    <div className="px-4 sm:px-6 pt-5 pb-8 space-y-5">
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
            <h1 className="font-headline text-xl font-bold text-[#172B45]">Admission Chat</h1>
            <p className="text-xs text-[#64748B]">
              Temporary inpatient messaging tied to each hospital stay
            </p>
          </div>
        </div>
        <span className="text-[11px] font-mono font-bold bg-[#EAF3FC] text-[#173B67] px-2.5 py-1 rounded-full border border-[#DCE7F2]">
          {activeList.length} Active
        </span>
      </div>

      {error && (
        <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 flex items-start gap-2.5 text-xs text-amber-900">
          <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {conversations.length === 0 ? (
        <div className="bg-[#FFFFFF] border border-[#DCE7F2] rounded-2xl p-8 text-center space-y-3 shadow-xs">
          <div className="w-12 h-12 rounded-2xl bg-[#EAF3FC] text-[#2878C8] flex items-center justify-center mx-auto">
            <MessageSquare className="w-6 h-6" />
          </div>
          <h2 className="font-headline font-bold text-sm text-[#172B45]">
            No Hospital Admission Conversations Yet
          </h2>
          <p className="text-xs text-[#64748B] max-w-sm mx-auto">
            When a hospital registers your inpatient admission using your MediRelay ID (
            <span className="font-mono font-semibold text-[#173B67]">
              {patient?.medi_relay_id || "MR-1001"}
            </span>
            ), a temporary chat with that hospital automatically opens here until your actual discharge.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          {/* Conversations List */}
          <div className="lg:col-span-5 space-y-4">
            {activeList.length > 0 && (
              <div className="space-y-2">
                <h2 className="text-[11px] font-bold uppercase tracking-wider text-[#173B67] px-1">
                  Active Hospital Admissions ({activeList.length})
                </h2>
                {activeList.map((conv) => (
                  <ConversationCard
                    key={conv.conversation_id}
                    conv={conv}
                    selected={selectedId === conv.conversation_id}
                    onSelect={() => setSelectedId(conv.conversation_id)}
                  />
                ))}
              </div>
            )}

            {pastList.length > 0 && (
              <div className="space-y-2">
                <h2 className="text-[11px] font-bold uppercase tracking-wider text-[#64748B] px-1">
                  Previous Admissions — Read Only ({pastList.length})
                </h2>
                {pastList.map((conv) => (
                  <ConversationCard
                    key={conv.conversation_id}
                    conv={conv}
                    selected={selectedId === conv.conversation_id}
                    onSelect={() => setSelectedId(conv.conversation_id)}
                  />
                ))}
              </div>
            )}
          </div>

          {/* Active Chat Thread */}
          <div className="lg:col-span-7">
            {selectedId ? (
              <AdmissionChatWindow
                key={selectedId}
                portal="patient"
                conversationId={selectedId}
                senderName={patient?.full_name || "Patient"}
                onStatusChange={() => loadConversations(true)}
              />
            ) : (
              <div className="bg-[#FFFFFF] border border-[#DCE7F2] rounded-2xl p-8 text-center text-xs text-[#64748B]">
                Select an admission conversation to view messages.
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function ConversationCard({
  conv,
  selected,
  onSelect,
}: {
  conv: AdmissionConversationSummary;
  selected: boolean;
  onSelect: () => void;
}) {
  const isClosed =
    conv.conversation_status === "closed" || conv.admission_status === "discharged";

  return (
    <button
      type="button"
      onClick={onSelect}
      className={`w-full text-left rounded-2xl p-3.5 border transition shadow-xs ${
        selected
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
            <Building2 className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <h3 className="font-headline font-bold text-xs text-[#172B45] truncate">
              {conv.hospital_name}
            </h3>
            <p className="text-[11px] font-mono text-[#64748B]">{conv.admission_code}</p>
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
              Closed
            </span>
          ) : (
            <span className="bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-bold px-2 py-0.5 rounded-full">
              Active
            </span>
          )}
        </div>
      </div>

      <div className="mt-2 flex items-center gap-3 text-[10px] text-[#64748B]">
        <span className="inline-flex items-center gap-1">
          <Calendar className="w-3 h-3 text-[#2878C8]" />
          Admitted {formatDate(conv.admission_date)}
        </span>
        {conv.expected_discharge_date && !isClosed && (
          <span>Exp. discharge {formatDate(conv.expected_discharge_date)}</span>
        )}
        {conv.actual_discharge_date && isClosed && (
          <span>Discharged {formatDate(conv.actual_discharge_date)}</span>
        )}
      </div>

      {conv.last_message_preview && (
        <p className="mt-1.5 text-[11px] text-[#172B45]/80 line-clamp-1">
          <span className="font-semibold text-[#2878C8]">
            {conv.last_message_sender_role === "patient" ? "You: " : "Staff: "}
          </span>
          {conv.last_message_preview}
        </p>
      )}
    </button>
  );
}

export default function PatientAdmissionChatPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-[60vh] flex flex-col items-center justify-center p-6">
          <Spinner className="w-8 h-8 text-[#2878C8]" />
          <p className="text-xs text-[#64748B] mt-2">Loading admission chat...</p>
        </div>
      }
    >
      <PatientAdmissionChatContent />
    </Suspense>
  );
}
