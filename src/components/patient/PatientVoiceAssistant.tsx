"use client";

import React, { useState, useEffect, useRef } from "react";
import { Mic, MicOff, Volume2, VolumeX, Sparkles, X, MessageSquare, Loader2 } from "lucide-react";
import type { Patient, LabReport } from "@/types";

interface PatientVoiceAssistantProps {
  patient: Patient | null;
  recentLabs?: LabReport[];
}

export function PatientVoiceAssistant({ patient, recentLabs = [] }: PatientVoiceAssistantProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [transcript, setTranscript] = useState("");
  const [response, setResponse] = useState<string | null>(null);
  const [isThinking, setIsThinking] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [supported, setSupported] = useState(true);

  const recognitionRef = useRef<any>(null);

  useEffect(() => {
    // Check Web Speech API availability
    const SpeechRecognition =
      (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;

    if (!SpeechRecognition) {
      setSupported(false);
      return;
    }

    const recognition = new SpeechRecognition();
    recognition.continuous = false;
    recognition.interimResults = true;
    recognition.lang = "en-IN"; // Default to Indian English

    recognition.onresult = (event: any) => {
      const current = event.resultIndex;
      const text = event.results[current][0].transcript;
      setTranscript(text);

      if (event.results[current].isFinal) {
        processVoiceCommand(text);
      }
    };

    recognition.onerror = (event: any) => {
      console.warn("[VoiceAssistant] Speech error:", event.error);
      setIsListening(false);
    };

    recognition.onend = () => {
      setIsListening(false);
    };

    recognitionRef.current = recognition;
  }, [recentLabs, patient]);

  const toggleListening = () => {
    if (isListening) {
      recognitionRef.current?.stop();
      setIsListening(false);
    } else {
      setTranscript("");
      setResponse(null);
      stopSpeaking();
      try {
        recognitionRef.current?.start();
        setIsListening(true);
      } catch (err) {
        console.error("Speech start error", err);
      }
    }
  };

  const stopSpeaking = () => {
    if ("speechSynthesis" in window) {
      window.speechSynthesis.cancel();
      setIsSpeaking(false);
    }
  };

  const speakText = (text: string) => {
    if (!("speechSynthesis" in window)) return;
    stopSpeaking();

    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = "en-IN";
    utterance.rate = 1.0;
    utterance.pitch = 1.0;

    utterance.onstart = () => setIsSpeaking(true);
    utterance.onend = () => setIsSpeaking(false);
    utterance.onerror = () => setIsSpeaking(false);

    window.speechSynthesis.speak(utterance);
  };

  const processVoiceCommand = (userQuery: string) => {
    setIsThinking(true);
    const query = userQuery.toLowerCase();

    setTimeout(() => {
      let reply = "";

      // 1. Inquiries about platelet count
      if (query.includes("platelet")) {
        const found = recentLabs
          .flatMap((l) => l.lab_report_parameters || [])
          .find((p) => (p.parameter_name || "").toLowerCase().includes("platelet"));

        if (found) {
          reply = `Your latest platelet count is ${found.measured_value} ${found.unit}. The standard reference range is ${found.reference_range || "150,000 to 410,000"}. ${
            found.abnormal_flag && found.abnormal_flag.toLowerCase() !== "normal"
              ? `This is currently marked ${found.abnormal_flag}, so follow up with your doctor.`
              : "This is within normal healthy limits."
          }`;
        } else {
          reply = "I couldn't locate a platelet count in your recent laboratory reports.";
        }
      }
      // 2. Inquiries about hemoglobin / anemia / RBC
      else if (query.includes("hemoglobin") || query.includes("hb") || query.includes("blood count")) {
        const hb = recentLabs
          .flatMap((l) => l.lab_report_parameters || [])
          .find((p) => {
            const name = (p.parameter_name || "").toLowerCase();
            return name.includes("hemoglobin") || name.includes("hb");
          });

        if (hb) {
          reply = `Your hemoglobin level is ${hb.measured_value} ${hb.unit}. Reference range is ${hb.reference_range || "13.0 to 17.0"}. It is currently ${hb.abnormal_flag || "normal"}.`;
        } else {
          reply = "No hemoglobin values were recorded in your latest test results.";
        }
      }
      // 3. Inquiries about WBC / White blood cells / infection
      else if (query.includes("wbc") || query.includes("white blood")) {
        const wbc = recentLabs
          .flatMap((l) => l.lab_report_parameters || [])
          .find((p) => (p.parameter_name || "").toLowerCase().includes("wbc"));

        if (wbc) {
          reply = `Your Total WBC count is ${wbc.measured_value} ${wbc.unit}. The reference range is ${wbc.reference_range || "4,000 to 11,000"}. Status is ${wbc.abnormal_flag || "normal"}.`;
        } else {
          reply = "I didn't find WBC counts in your records.";
        }
      }
      // 4. Inquiries about abnormal or flagged results
      else if (query.includes("abnormal") || query.includes("flag") || query.includes("problem") || query.includes("issue")) {
        const abnormalParams = recentLabs
          .flatMap((l) => l.lab_report_parameters || [])
          .filter((p) => p.abnormal_flag && p.abnormal_flag.toLowerCase() !== "normal");

        if (abnormalParams.length > 0) {
          const list = abnormalParams
            .map((p) => `${p.parameter_name || "Parameter"} at ${p.measured_value} ${p.unit} (${p.abnormal_flag})`)
            .join(", ");
          reply = `You have ${abnormalParams.length} flagged test parameters: ${list}. Please review them with your physician.`;
        } else {
          reply = "Good news! All parameters across your latest diagnostic reports are in normal range.";
        }
      }
      // 5. Inquiries about patient identity / MediRelay ID
      else if (query.includes("id") || query.includes("who am i") || query.includes("profile")) {
        reply = `You are logged in as ${patient?.full_name || "Patient"}, with unique MediRelay ID ${patient?.medi_relay_id || "MR-1001"}. Your registered blood group is ${patient?.blood_group || "O+"}.`;
      }
      // 6. General fallback
      else {
        reply = `I heard: "${userQuery}". You can ask me questions like: "What is my platelet count?", "Do I have any abnormal lab values?", or "Check my hemoglobin level".`;
      }

      setResponse(reply);
      setIsThinking(false);
      speakText(reply);
    }, 400);
  };

  return (
    <>
      {/* Floating Assistant Trigger Pill */}
      <button
        type="button"
        onClick={() => setIsOpen(true)}
        className="fixed bottom-6 right-6 z-40 bg-primary hover:bg-primary-hover text-on-primary p-3.5 rounded-full shadow-lg hover:shadow-xl transition-all duration-200 flex items-center gap-2 group focus:outline-none focus:ring-4 focus:ring-primary/20"
        title="Open AI Medical Voice Assistant"
      >
        <div className="relative">
          <Mic className="w-5 h-5 text-white" />
          <span className="absolute -top-1 -right-1 w-2.5 h-2.5 bg-secondary rounded-full animate-ping" />
        </div>
        <span className="text-xs font-bold pr-1 hidden sm:inline">Voice Assistant</span>
      </button>

      {/* Voice Assistant Modal Drawer */}
      {isOpen && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-3 sm:p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-150">
          <div className="w-full max-w-lg bg-light-surface rounded-2xl shadow-2xl border border-light-outline/50 overflow-hidden flex flex-col">
            {/* Header */}
            <div className="px-5 py-3.5 bg-primary text-on-primary flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-white/10 flex items-center justify-center">
                  <Sparkles className="w-4 h-4 text-cyan-300" />
                </div>
                <div>
                  <h3 className="font-headline font-bold text-sm">MediRelay Voice Assistant</h3>
                  <p className="text-[10px] text-cyan-100">
                    Voice-Powered Lab & Clinical Inquiries
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  stopSpeaking();
                  setIsOpen(false);
                }}
                className="p-1 rounded-lg text-white/80 hover:text-white hover:bg-white/10 transition"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Conversation Display */}
            <div className="p-5 space-y-4 min-h-[160px] max-h-[300px] overflow-y-auto bg-light-surface-container-low/50">
              {!supported ? (
                <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-xs">
                  Your browser does not support the Web Speech API. For full hands-free voice inquiries, please open MediRelay in Google Chrome or Microsoft Edge.
                </div>
              ) : transcript || response || isListening ? (
                <div className="space-y-3 text-xs">
                  {transcript && (
                    <div className="flex items-start gap-2 text-light-on-surface">
                      <div className="w-6 h-6 rounded-full bg-light-surface-container flex items-center justify-center shrink-0">
                        <MessageSquare className="w-3.5 h-3.5 text-primary" />
                      </div>
                      <div className="bg-light-surface p-3 rounded-xl border border-light-outline/40 shadow-2xs flex-1">
                        <span className="text-[10px] uppercase font-bold text-light-on-surface-variant block mb-0.5">
                          You said:
                        </span>
                        <p className="font-medium">{transcript}</p>
                      </div>
                    </div>
                  )}

                  {isThinking && (
                    <div className="flex items-center gap-2 text-xs text-primary font-medium p-2">
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Reviewing patient records...</span>
                    </div>
                  )}

                  {response && (
                    <div className="flex items-start gap-2 text-light-on-surface">
                      <div className="w-6 h-6 rounded-full bg-primary-container text-primary flex items-center justify-center shrink-0">
                        <Sparkles className="w-3.5 h-3.5" />
                      </div>
                      <div className="bg-primary-container/30 border border-primary/20 p-3.5 rounded-xl shadow-2xs flex-1">
                        <div className="flex items-center justify-between mb-1">
                          <span className="text-[10px] uppercase font-bold text-primary">
                            Medical Assistant
                          </span>
                          {isSpeaking && (
                            <button
                              type="button"
                              onClick={stopSpeaking}
                              className="text-primary hover:text-primary-hover flex items-center gap-1 text-[10px] font-semibold"
                            >
                              <VolumeX className="w-3 h-3" />
                              <span>Stop Audio</span>
                            </button>
                          )}
                        </div>
                        <p className="font-medium text-light-on-surface leading-relaxed">
                          {response}
                        </p>
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                <div className="text-center py-4 text-xs text-light-on-surface-variant space-y-2">
                  <p className="font-semibold text-light-on-surface">Try asking out loud:</p>
                  <div className="flex flex-wrap gap-1.5 justify-center">
                    <button
                      type="button"
                      onClick={() => processVoiceCommand("What is my platelet count?")}
                      className="px-2.5 py-1 rounded-full bg-light-surface border border-light-outline/60 text-[11px] hover:border-primary transition"
                    >
                      &quot;What is my platelet count?&quot;
                    </button>
                    <button
                      type="button"
                      onClick={() => processVoiceCommand("Do I have any abnormal lab values?")}
                      className="px-2.5 py-1 rounded-full bg-light-surface border border-light-outline/60 text-[11px] hover:border-primary transition"
                    >
                      &quot;Any abnormal values?&quot;
                    </button>
                    <button
                      type="button"
                      onClick={() => processVoiceCommand("What is my hemoglobin level?")}
                      className="px-2.5 py-1 rounded-full bg-light-surface border border-light-outline/60 text-[11px] hover:border-primary transition"
                    >
                      &quot;Check my hemoglobin&quot;
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Mic Controls */}
            <div className="p-4 bg-light-surface border-t border-light-outline/40 flex items-center justify-between">
              <span className="text-[11px] text-light-on-surface-variant font-medium">
                {isListening ? "Listening... Speak now" : "Tap microphone to speak"}
              </span>

              <button
                type="button"
                onClick={toggleListening}
                disabled={!supported}
                className={`w-12 h-12 rounded-full flex items-center justify-center transition shadow-md ${
                  isListening
                    ? "bg-error text-white animate-pulse"
                    : "bg-primary hover:bg-primary-hover text-white"
                }`}
              >
                {isListening ? <MicOff className="w-6 h-6" /> : <Mic className="w-6 h-6" />}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
