"use client";

import React, { useState } from "react";
import { Languages, Loader2, Check } from "lucide-react";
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

  const handleTranslate = async (lang: string) => {
    setSelectedLang(lang);

    if (lang === "en") {
      setTranslatedText(null);
      if (onTranslationChange) onTranslationChange(originalText, "en");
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

      const data = await resp.json();
      if (data.ok && data.translated_text) {
        setTranslatedText(data.translated_text);
        if (onTranslationChange) {
          onTranslationChange(data.translated_text, lang);
        }
      }
    } catch (err) {
      console.error("Translation request failed:", err);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className={`space-y-2 ${className}`}>
      {/* Language Selector Pills */}
      <div className="flex items-center gap-1.5 flex-wrap">
        <div className="flex items-center gap-1 text-[11px] font-bold text-light-on-surface-variant uppercase tracking-wider mr-1">
          <Languages className="w-3.5 h-3.5 text-primary" />
          <span>Translate:</span>
        </div>

        <button
          type="button"
          onClick={() => handleTranslate("en")}
          className={`px-2 py-0.5 rounded-lg text-[11px] font-semibold transition ${
            selectedLang === "en"
              ? "bg-primary text-white shadow-xs"
              : "bg-light-surface-container hover:bg-light-surface-container-high text-light-on-surface"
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
            className={`px-2 py-0.5 rounded-lg text-[11px] font-medium transition flex items-center gap-1 ${
              selectedLang === code
                ? "bg-primary text-white shadow-xs"
                : "bg-light-surface-container hover:bg-primary-container/40 text-light-on-surface"
            }`}
          >
            <span>{info.script}</span>
            <span className="opacity-70 text-[9px]">({info.name.slice(0, 2)})</span>
          </button>
        ))}

        {loading && (
          <div className="flex items-center gap-1 text-[11px] text-primary font-medium pl-1">
            <Loader2 className="w-3 h-3 animate-spin" />
            <span>Translating...</span>
          </div>
        )}
      </div>

      {/* Translated Content Banner */}
      {translatedText && selectedLang !== "en" && (
        <div className="p-3 rounded-xl bg-primary-container/30 border border-primary/25 text-xs text-light-on-surface space-y-1 animate-in fade-in duration-150">
          <div className="flex items-center justify-between text-[10px] font-bold text-primary uppercase">
            <span>
              Regional Translation ({INDIAN_LANGUAGES[selectedLang as keyof typeof INDIAN_LANGUAGES]?.name})
            </span>
            <span className="text-[9px] font-normal lowercase text-light-on-surface-variant">
              bhashini / indic model
            </span>
          </div>
          <p className="font-medium leading-relaxed">{translatedText}</p>
        </div>
      )}
    </div>
  );
}
