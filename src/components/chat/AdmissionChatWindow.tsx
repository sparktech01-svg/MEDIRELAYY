"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  Send,
  Lock,
  Check,
  CheckCheck,
  Building2,
  User,
  Calendar,
  LogOut,
  AlertCircle,
  Clock,
  RefreshCw,
} from "lucide-react";
import { createClient } from "@/utils/supabase/client";
import { formatDate, formatDateTime } from "@/lib/api";
import type { AdmissionChatMessage, AdmissionConversationSummary } from "@/types";
import { Spinner } from "@/components/ui";

interface AdmissionChatWindowProps {
  portal: "patient" | "hospital";
  conversationId: string;
  senderName: string;
  onStatusChange?: () => void;
  onDischargeClick?: (conversation: AdmissionConversationSummary) => void;
  discharging?: boolean;
}

export function AdmissionChatWindow({
  portal,
  conversationId,
  senderName,
  onStatusChange,
  onDischargeClick,
  discharging = false,
}: AdmissionChatWindowProps) {
  const supabase = createClient();
  const [conversation, setConversation] = useState<AdmissionConversationSummary | null>(null);
  const [messages, setMessages] = useState<AdmissionChatMessage[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const channelRef = useRef<ReturnType<typeof supabase.channel> | null>(null);

  const markAsRead = useCallback(async () => {
    try {
      const res = await fetch(`/api/chats/${encodeURIComponent(conversationId)}/read`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ portal }),
      });
      if (res.ok) {
        const d = await res.json().catch(() => null);
        if (d?.marked_count > 0) {
          channelRef.current?.send({
            type: "broadcast",
            event: "chat_updated",
            payload: { conversationId, kind: "read" },
          });
          onStatusChange?.();
        }
      }
    } catch {
      // Non-blocking read marker
    }
  }, [conversationId, portal, onStatusChange]);

  const loadChat = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      setError(null);
      try {
        const res = await fetch(
          `/api/chats/${encodeURIComponent(conversationId)}/messages?portal=${portal}`,
          { cache: "no-store" }
        );
        const data = await res.json();
        if (!res.ok || !data.ok) {
          throw new Error(data?.error || "Unable to load admission chat.");
        }
        setConversation(data.conversation);
        const loadedMsgs: AdmissionChatMessage[] = data.messages || [];
        setMessages(loadedMsgs);

        const hasUnreadIncoming = loadedMsgs.some(
          (m) => m.sender_role !== portal && !m.read_at
        );
        if (hasUnreadIncoming) {
          await markAsRead();
        }
      } catch (err: unknown) {
        setError(err instanceof Error ? err.message : "Failed to load conversation.");
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [conversationId, portal, markAsRead]
  );

  useEffect(() => {
    loadChat(false);
  }, [loadChat]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length]);

  useEffect(() => {
    const channel = supabase
      .channel(`admission-chat:${conversationId}`, {
        config: { broadcast: { self: false } },
      })
      .on("broadcast", { event: "chat_updated" }, () => {
        loadChat(true);
        onStatusChange?.();
      })
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "admission_chat_messages",
          filter: `conversation_id=eq.${conversationId}`,
        },
        () => {
          loadChat(true);
          onStatusChange?.();
        }
      )
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "admission_conversations",
          filter: `id=eq.${conversationId}`,
        },
        () => {
          loadChat(true);
          onStatusChange?.();
        }
      )
      .subscribe();

    channelRef.current = channel;

    // Lightweight background sync fallback while visible
    const interval = setInterval(() => {
      if (typeof document !== "undefined" && document.visibilityState === "visible") {
        loadChat(true);
      }
    }, 8000);

    return () => {
      clearInterval(interval);
      channelRef.current = null;
      supabase.removeChannel(channel);
    };
  }, [conversationId, supabase, loadChat, onStatusChange]);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = draft.trim();
    if (!clean || sending) return;

    setSendError(null);
    setSending(true);
    try {
      const res = await fetch(`/api/chats/${encodeURIComponent(conversationId)}/messages`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          portal,
          sender_name: senderName,
          message_text: clean,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        if (data?.closed) {
          await loadChat(true);
        }
        throw new Error(data?.error || "Failed to send message.");
      }

      setDraft("");
      if (data.message) {
        setMessages((prev) => [...prev, data.message]);
      } else {
        await loadChat(true);
      }

      channelRef.current?.send({
        type: "broadcast",
        event: "chat_updated",
        payload: { conversationId, kind: "message" },
      });

      if (conversation) {
        const targetAlertChannel =
          portal === "hospital"
            ? `admission-alerts:patient:${conversation.medi_relay_id}`
            : `admission-alerts:hospital:${conversation.hospital_id}`;
        const alertChan = supabase.channel(targetAlertChannel);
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
      }

      onStatusChange?.();
    } catch (err: unknown) {
      setSendError(err instanceof Error ? err.message : "Could not send message.");
    } finally {
      setSending(false);
    }
  };

  if (loading) {
    return (
      <div className="bg-[#FFFFFF] border border-[#DCE7F2] rounded-2xl p-8 flex flex-col items-center justify-center min-h-[380px]">
        <Spinner className="w-7 h-7 text-[#2878C8]" />
        <p className="text-xs text-[#64748B] mt-2">Loading admission conversation...</p>
      </div>
    );
  }

  if (error || !conversation) {
    return (
      <div className="bg-[#FFFFFF] border border-rose-200 rounded-2xl p-6 text-center space-y-2 min-h-[280px] flex flex-col items-center justify-center">
        <AlertCircle className="w-7 h-7 text-rose-500" />
        <p className="text-xs font-semibold text-rose-700">
          {error || "Conversation unavailable."}
        </p>
      </div>
    );
  }

  const isClosed =
    conversation.conversation_status === "closed" ||
    conversation.admission_status === "discharged";

  const todayIso = new Date().toISOString().slice(0, 10);
  const pastExpectedDate =
    !isClosed &&
    Boolean(conversation.expected_discharge_date) &&
    String(conversation.expected_discharge_date) < todayIso;

  return (
    <div className="bg-[#FFFFFF] border border-[#DCE7F2] rounded-2xl shadow-xs flex flex-col overflow-hidden h-[560px] max-h-[75vh]">
      {/* Conversation Header */}
      <div className="bg-[#F5F9FE] border-b border-[#DCE7F2] px-4 py-3.5 space-y-2 shrink-0">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-2.5 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-[#EAF3FC] text-[#2878C8] flex items-center justify-center shrink-0">
              {portal === "patient" ? (
                <Building2 className="w-5 h-5" />
              ) : (
                <User className="w-5 h-5" />
              )}
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="font-headline font-bold text-sm text-[#172B45] truncate">
                  {portal === "patient"
                    ? conversation.hospital_name
                    : conversation.patient_name}
                </h2>
                <span className="font-mono text-[10px] font-bold bg-[#FFFFFF] text-[#173B67] border border-[#DCE7F2] px-2 py-0.5 rounded-full">
                  {conversation.admission_code}
                </span>
              </div>
              <p className="text-[11px] text-[#64748B] font-mono mt-0.5">
                {portal === "patient"
                  ? `Hospital ID: ${conversation.hospital_id}`
                  : `Patient ID: ${conversation.medi_relay_id}`}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => loadChat(true)}
              aria-label="Refresh chat"
              title="Refresh messages"
              className="p-1.5 rounded-lg bg-[#FFFFFF] border border-[#DCE7F2] text-[#2878C8] hover:bg-[#EAF3FC] transition"
            >
              <RefreshCw className="w-3.5 h-3.5" />
            </button>

            {portal === "hospital" && !isClosed && onDischargeClick && (
              <button
                type="button"
                disabled={discharging}
                onClick={() => onDischargeClick(conversation)}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold text-[11px] transition disabled:opacity-50"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>{discharging ? "Discharging..." : "Mark Discharged"}</span>
              </button>
            )}
          </div>
        </div>

        {/* Admission Dates & Lifecycle Badge */}
        <div className="flex items-center justify-between gap-2 flex-wrap text-[11px]">
          <div className="flex items-center gap-3 flex-wrap text-[#64748B]">
            <span className="inline-flex items-center gap-1">
              <Calendar className="w-3 h-3 text-[#2878C8]" />
              Admitted: <strong className="text-[#172B45]">{formatDate(conversation.admission_date)}</strong>
            </span>
            {conversation.expected_discharge_date && (
              <span className="inline-flex items-center gap-1">
                <Clock className="w-3 h-3 text-[#2878C8]" />
                Expected Discharge:{" "}
                <strong className="text-[#172B45]">
                  {formatDate(conversation.expected_discharge_date)}
                </strong>
              </span>
            )}
            {conversation.actual_discharge_date && (
              <span className="inline-flex items-center gap-1 text-slate-700">
                Actual Discharge:{" "}
                <strong>{formatDate(conversation.actual_discharge_date)}</strong>
              </span>
            )}
          </div>

          {isClosed ? (
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-slate-200/80 text-slate-700 font-bold text-[10px]">
              <Lock className="w-3 h-3" />
              Discharged • Chat Closed
            </span>
          ) : pastExpectedDate ? (
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-amber-800 font-bold text-[10px]">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
              Past Expected Date • Chat Still Active
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 font-bold text-[10px]">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
              Active Admission Chat
            </span>
          )}
        </div>

        {conversation.admission_notes && (
          <p className="text-[11px] text-[#64748B] bg-[#FFFFFF] border border-[#DCE7F2] rounded-xl px-2.5 py-1.5">
            <strong className="text-[#173B67]">Ward / Notes:</strong> {conversation.admission_notes}
          </p>
        )}
      </div>

      {/* Messages Feed */}
      <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-[#F5F9FE]/60">
        {messages.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center px-6 py-10 space-y-2">
            <div className="w-11 h-11 rounded-2xl bg-[#EAF3FC] text-[#2878C8] flex items-center justify-center">
              {portal === "patient" ? <Building2 className="w-5 h-5" /> : <User className="w-5 h-5" />}
            </div>
            <p className="font-headline font-bold text-xs text-[#172B45]">
              Admission Chat Activated
            </p>
            <p className="text-[11px] text-[#64748B] max-w-xs">
              {isClosed
                ? "No messages were exchanged during this admission."
                : "Send a message below to coordinate directly during this hospital stay."}
            </p>
          </div>
        ) : (
          messages.map((msg) => {
            const isSelf = msg.sender_role === portal;
            return (
              <div
                key={msg.id}
                className={`flex flex-col ${isSelf ? "items-end" : "items-start"}`}
              >
                <div
                  className={`max-w-[82%] sm:max-w-[74%] px-3.5 py-2.5 shadow-xs text-xs ${
                    isSelf
                      ? "bg-[#173B67] text-white rounded-2xl rounded-br-xs"
                      : "bg-[#FFFFFF] border border-[#DCE7F2] text-[#172B45] rounded-2xl rounded-bl-xs"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <span
                      className={`text-[10px] font-bold ${
                        isSelf ? "text-[#EAF3FC]" : "text-[#2878C8]"
                      }`}
                    >
                      {msg.sender_name}{" "}
                      <span className="opacity-75 font-normal">
                        ({msg.sender_role === "hospital" ? "Hospital Staff" : "Patient"})
                      </span>
                    </span>
                  </div>
                  <p className="whitespace-pre-wrap break-words leading-relaxed">
                    {msg.message_text}
                  </p>
                  <div
                    className={`mt-1.5 flex items-center justify-end gap-1 text-[10px] ${
                      isSelf ? "text-[#EAF3FC]/80" : "text-[#64748B]"
                    }`}
                  >
                    <span>{formatDateTime(msg.created_at)}</span>
                    {isSelf && (
                      <span
                        title={msg.read_at ? `Read ${formatDateTime(msg.read_at)}` : "Sent"}
                        className="inline-flex items-center gap-0.5"
                      >
                        {msg.read_at ? (
                          <CheckCheck className="w-3.5 h-3.5 text-emerald-300" />
                        ) : (
                          <Check className="w-3.5 h-3.5 opacity-75" />
                        )}
                      </span>
                    )}
                  </div>
                </div>
              </div>
            );
          })
        )}
        <div ref={bottomRef} />
      </div>

      {/* Footer: Composer or Closed Banner */}
      {isClosed ? (
        <div className="bg-slate-100 border-t border-[#DCE7F2] px-4 py-3 flex items-center gap-2.5 text-xs text-slate-700 shrink-0">
          <Lock className="w-4 h-4 text-slate-500 shrink-0" />
          <p>
            <strong>Conversation closed on discharge</strong>
            {conversation.actual_discharge_date
              ? ` (${formatDate(conversation.actual_discharge_date)})`
              : ""}
            . Previous messages remain visible for your records, and new messages are disabled.
          </p>
        </div>
      ) : (
        <form
          onSubmit={handleSend}
          className="bg-[#FFFFFF] border-t border-[#DCE7F2] p-3 space-y-2 shrink-0"
        >
          {sendError && (
            <div className="text-[11px] font-medium text-rose-700 bg-rose-50 border border-rose-200 rounded-xl px-3 py-1.5">
              {sendError}
            </div>
          )}
          <div className="flex items-end gap-2">
            <textarea
              rows={2}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  handleSend(e);
                }
              }}
              placeholder={
                portal === "patient"
                  ? `Message ${conversation.hospital_name} care team...`
                  : `Reply to ${conversation.patient_name}...`
              }
              maxLength={2000}
              className="flex-1 resize-none bg-[#F5F9FE] border border-[#DCE7F2] rounded-xl px-3 py-2 text-xs text-[#172B45] focus:border-[#2878C8] focus:ring-2 focus:ring-[#2878C8]/20 focus:outline-none"
            />
            <button
              type="submit"
              disabled={sending || !draft.trim()}
              className="bg-[#2878C8] hover:bg-[#173B67] text-white font-bold px-4 py-2.5 rounded-xl text-xs flex items-center gap-1.5 shadow-xs transition disabled:opacity-50 shrink-0"
            >
              <Send className="w-3.5 h-3.5" />
              <span>{sending ? "Sending..." : "Send"}</span>
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
