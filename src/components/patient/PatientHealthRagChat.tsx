"use client";

import React, { useState, useRef, useEffect } from "react";
import {
  MessageSquare,
  Sparkles,
  Send,
  X,
  Bot,
  User,
  ShieldCheck,
  Loader2,
  FileText,
  HelpCircle,
} from "lucide-react";

interface Message {
  id: string;
  sender: "user" | "ai";
  text: string;
  sources?: string[];
  timestamp: string;
}

interface PatientHealthRagChatProps {
  mediRelayId: string;
  patientName?: string;
}

export function PatientHealthRagChat({
  mediRelayId,
  patientName = "Patient",
}: PatientHealthRagChatProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [messages, setMessages] = useState<Message[]>([
    {
      id: "welcome",
      sender: "ai",
      text: `Hello ${patientName}! I am your MediRelay Clinical Health Assistant. I have indexed your verified medical history, laboratory tests, and doctor consultations. What would you like to know about your health records?`,
      timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
    },
  ]);

  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (isOpen) {
      messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [messages, isOpen]);

  const handleSend = async (questionText?: string) => {
    const q = questionText || input.trim();
    if (!q || loading) return;

    const userMsg: Message = {
      id: Date.now().toString(),
      sender: "user",
      text: q,
      timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
    };

    setMessages((prev) => [...prev, userMsg]);
    if (!questionText) setInput("");
    setLoading(true);

    try {
      const resp = await fetch("/api/ai/patient-rag", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          medi_relay_id: mediRelayId,
          question: q,
        }),
      });

      const data = await resp.json();

      const aiMsg: Message = {
        id: (Date.now() + 1).toString(),
        sender: "ai",
        text: data.ok && data.answer
          ? data.answer
          : "I encountered an issue analyzing your health records. Please try again.",
        sources: data.grounded_records || [],
        timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
      };

      setMessages((prev) => [...prev, aiMsg]);
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          id: (Date.now() + 1).toString(),
          sender: "ai",
          text: "Network error connecting to MediRelay RAG service. Please check your internet connection.",
          timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  const sampleQuestions = [
    "Summarize my latest CBC lab report",
    "Do I have any abnormal test results?",
    "What allergies or emergency notes are on file?",
  ];

  return (
    <>
      {/* Trigger Button inside Dashboard matching unified Navy/Blue AI Health Summary card */}
      <div className="bg-[#FFFFFF] rounded-2xl p-4 sm:p-5 border border-[#DCE7F2] shadow-xs flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-12 h-12 rounded-2xl bg-[#173B67] text-white flex items-center justify-center shrink-0 shadow-sm">
            <Sparkles className="w-6 h-6 text-[#EAF3FC]" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h3 className="font-headline font-bold text-sm text-[#172B45]">
                Patient Health Summary
              </h3>
              <span className="text-[10px] font-bold font-mono px-2 py-0.5 rounded-full bg-[#EAF3FC] text-[#173B67] border border-[#DCE7F2]">
                AI Grounded
              </span>
            </div>
            <p className="text-xs text-[#64748B] mt-0.5">
              AI-generated insights from your lab tests, consultations, and medications.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setIsOpen(true)}
          className="bg-[#2878C8] hover:bg-[#173B67] text-white font-semibold rounded-xl text-xs py-2.5 px-4 shrink-0 flex items-center gap-2 shadow-xs transition"
        >
          <MessageSquare className="w-4 h-4" />
          <span>Ask Health Assistant</span>
        </button>
      </div>

      {/* Slide-out / Modal Drawer */}
      {isOpen && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-200">
          <div className="w-full sm:max-w-2xl h-[92vh] sm:h-[80vh] bg-light-surface rounded-t-2xl sm:rounded-2xl shadow-2xl border border-light-outline/40 flex flex-col overflow-hidden">
            {/* Header */}
            <div className="px-5 py-3.5 bg-light-surface-container-low border-b border-light-outline/40 flex items-center justify-between shrink-0">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-primary text-white flex items-center justify-center">
                  <Bot className="w-5 h-5 text-cyan-200" />
                </div>
                <div>
                  <h3 className="font-headline font-bold text-sm text-light-on-surface flex items-center gap-2">
                    <span>Clinical Q&A Assistant</span>
                    <span className="text-[10px] font-mono font-bold bg-success-container text-success px-2 py-0.5 rounded-full">
                      Verified Vault
                    </span>
                  </h3>
                  <p className="text-[11px] text-light-on-surface-variant">
                    Grounded on MediRelay ID: <strong className="font-mono text-primary">{mediRelayId}</strong>
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setIsOpen(false)}
                className="p-1.5 rounded-lg text-light-on-surface-variant hover:text-light-on-surface hover:bg-light-surface-container transition"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Messages Scroll Area */}
            <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4 bg-slate-50/50">
              {messages.map((m) => (
                <div
                  key={m.id}
                  className={`flex gap-3 text-xs ${m.sender === "user" ? "justify-end" : "justify-start"}`}
                >
                  {m.sender === "ai" && (
                    <div className="w-7 h-7 rounded-lg bg-primary text-white flex items-center justify-center shrink-0 mt-0.5">
                      <Sparkles className="w-4 h-4 text-cyan-200" />
                    </div>
                  )}

                  <div
                    className={`max-w-[85%] sm:max-w-[75%] rounded-2xl p-3.5 space-y-2 leading-relaxed ${
                      m.sender === "user"
                        ? "bg-primary text-white rounded-br-none shadow-xs"
                        : "bg-light-surface text-light-on-surface border border-light-outline/50 rounded-tl-none shadow-xs"
                    }`}
                  >
                    <p className="whitespace-pre-wrap">{m.text}</p>
                    <span
                      className={`text-[9px] block text-right font-mono ${
                        m.sender === "user" ? "text-white/70" : "text-light-on-surface-variant"
                      }`}
                    >
                      {m.timestamp}
                    </span>
                  </div>

                  {m.sender === "user" && (
                    <div className="w-7 h-7 rounded-lg bg-slate-200 text-slate-700 flex items-center justify-center shrink-0 mt-0.5">
                      <User className="w-4 h-4" />
                    </div>
                  )}
                </div>
              ))}

              {loading && (
                <div className="flex items-center gap-2 text-xs text-primary font-medium p-3 bg-white border border-light-outline/40 rounded-2xl w-fit shadow-xs">
                  <Loader2 className="w-4 h-4 animate-spin text-primary" />
                  <span>Searching and verifying patient medical history...</span>
                </div>
              )}

              <div ref={messagesEndRef} />
            </div>

            {/* Quick Sample Questions */}
            <div className="px-4 py-2 bg-light-surface border-t border-light-outline/40 flex items-center gap-1.5 overflow-x-auto no-scrollbar shrink-0">
              <span className="text-[10px] font-bold text-light-on-surface-variant uppercase shrink-0">
                Suggested:
              </span>
              {sampleQuestions.map((sq, i) => (
                <button
                  key={i}
                  type="button"
                  onClick={() => handleSend(sq)}
                  disabled={loading}
                  className="px-2.5 py-1 rounded-full bg-light-surface-container hover:bg-primary-container hover:text-primary text-light-on-surface text-[11px] font-medium whitespace-nowrap border border-light-outline/40 transition shrink-0"
                >
                  {sq}
                </button>
              ))}
            </div>

            {/* Input Bar */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleSend();
              }}
              className="p-3 sm:p-4 bg-light-surface border-t border-light-outline/40 flex items-center gap-2 shrink-0"
            >
              <input
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="Ask about lab results, diagnoses, blood count..."
                disabled={loading}
                className="flex-1 rounded-xl border border-light-outline/70 bg-light-surface px-3.5 py-2.5 text-xs font-medium focus:border-primary focus:ring-2 focus:ring-primary/20 focus:outline-none transition"
              />
              <button
                type="submit"
                disabled={!input.trim() || loading}
                className="btn-primary p-2.5 rounded-xl disabled:opacity-50 transition"
                title="Send Message"
              >
                <Send className="w-4 h-4" />
              </button>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
