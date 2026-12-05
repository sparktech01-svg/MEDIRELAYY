"use client";

import React, { useState } from "react";
import { Languages, Loader2, AlertCircle } from "lucide-react";
import { INDIAN_LANGUAGES } from "@/lib/data/indian-languages";

interface IndianLanguageTranslatorProps {
  originalText: string;
  onTranslationChange?: (translated: string, lang: string) => void;
  className?: string;
}

export function IndianLanguageTranslator({
  originalText,
  onTranslationChange,
  className = "",
}: IndianLanguageTranslatorProps) {
  const [selectedLang, setSelectedLang] = useState("en");
  const [loading, setLoading] = useState(false);
  const [translatedText, setTranslatedText] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleTranslate = async (lang: string) => {
    setSelectedLang(lang);
    setError(null);

    if (lang === "en") {
      setTranslatedText(null);
      if (onTranslationChange) onTranslationChange(originalText, "en");
      return;
    }

    if (!originalText.trim()) {
      setError("No text available to translate.");
      return;
    }

    setLoading(true);
    try {
      const resp = await fetch("/api/ai/translate-bhashini", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          text: originalText,
          target_language: lang,
        }),
      });

      const data = await resp.json().catch(() => ({}));
      if (resp.ok && data.ok && data.translated_text) {
        setTranslatedText(data.translated_text);
        if (onTranslationChange) {
          onTranslationChange(data.translated_text, lang);
        }
      } else {
        setError(data?.error || `Translation failed (HTTP ${resp.status}). Check GEMINI_API_KEY.`);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Network error while translating.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className={`space-y-2 ${className}`}>
      {/* Language Selector Pills */}
      <div className="flex items-center gap-1.5 flex-wrap">
        <div className="flex items-center gap-1 text-[11px] font-bold text-[#64748B] uppercase tracking-wider mr-1">
          <Languages className="w-3.5 h-3.5 text-[#2878C8]" />
          <span>Translate:</span>
        </div>

        <button
          type="button"
          onClick={() => handleTranslate("en")}
          className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition border ${
            selectedLang === "en"
              ? "bg-[#2878C8] text-white border-[#2878C8] shadow-xs"
              : "bg-[#F5F9FE] hover:bg-[#EAF3FC] text-[#172B45] border-[#DCE7F2]"
          }`}
        >
          English
        </button>

        {Object.entries(INDIAN_LANGUAGES).slice(0, 6).map(([code, info]) => (
          <button
            key={code}
            type="button"
            onClick={() => handleTranslate(code)}
            disabled={loading}
            className={`px-2.5 py-1 rounded-lg text-[11px] font-medium transition flex items-center gap-1 border disabled:opacity-60 ${
              selectedLang === code
                ? "bg-[#2878C8] text-white border-[#2878C8] shadow-xs"
                : "bg-[#F5F9FE] hover:bg-[#EAF3FC] text-[#172B45] border-[#DCE7F2]"
            }`}
          >
            <span>{info.script}</span>
            <span className="opacity-70 text-[9px]">({info.name.slice(0, 2)})</span>
          </button>
        ))}

        {loading && (
          <div className="flex items-center gap-1 text-[11px] text-[#2878C8] font-medium pl-1">
            <Loader2 className="w-3 h-3 animate-spin" />
            <span>Translating...</span>
          </div>
        )}
      </div>

      {/* Error Message */}
      {error && (
        <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-[11px] flex items-center gap-1.5">
          <AlertCircle className="w-3.5 h-3.5 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Translated Content Banner */}
      {translatedText && selectedLang !== "en" && (
        <div className="p-3 rounded-xl bg-[#EAF3FC] border border-[#2878C8]/30 text-xs text-[#172B45] space-y-1">
          <div className="flex items-center justify-between text-[10px] font-bold text-[#173B67] uppercase">
            <span>
              Regional Translation ({INDIAN_LANGUAGES[selectedLang as keyof typeof INDIAN_LANGUAGES]?.name})
            </span>
            <span className="text-[9px] font-normal lowercase text-[#64748B]">
              bhashini / indic model
            </span>
          </div>
          <p className="font-medium leading-relaxed">{translatedText}</p>
        </div>
      )}
    </div>
  );
}
