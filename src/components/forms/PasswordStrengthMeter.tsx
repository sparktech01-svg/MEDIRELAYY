"use client";

import React, { useMemo } from "react";
import { Check, ShieldAlert, ShieldCheck } from "lucide-react";

interface PasswordStrengthMeterProps {
  password: string;
}

export function PasswordStrengthMeter({ password }: PasswordStrengthMeterProps) {
  const analysis = useMemo(() => {
    let score = 0;
    const rules = {
      length: password.length >= 8,
      hasUpper: /[A-Z]/.test(password),
      hasLower: /[a-z]/.test(password),
      hasNumber: /[0-9]/.test(password),
      hasSpecial: /[^A-Za-z0-9]/.test(password),
    };

    if (rules.length) score += 1;
    if (rules.hasUpper && rules.hasLower) score += 1;
    if (rules.hasNumber) score += 1;
    if (rules.hasSpecial) score += 1;

    let label = "Too Weak";
    let colorClass = "bg-error text-error";
    let percent = "25%";

    if (score === 1) {
      label = "Weak";
      colorClass = "bg-amber-500 text-amber-600";
      percent = "25%";
    } else if (score === 2) {
      label = "Fair";
      colorClass = "bg-amber-500 text-amber-600";
      percent = "50%";
    } else if (score === 3) {
      label = "Good";
      colorClass = "bg-primary text-primary";
      percent = "75%";
    } else if (score >= 4) {
      label = "Strong";
      colorClass = "bg-success text-success";
      percent = "100%";
    }

    return { score, rules, label, colorClass, percent };
  }, [password]);

  if (!password) {
    return null;
  }

  return (
    <div className="mt-2 space-y-2 p-2.5 rounded-xl bg-light-surface-container/60 border border-light-outline/40">
      <div className="flex items-center justify-between text-xs">
        <div className="flex items-center gap-1.5 font-semibold">
          {analysis.score >= 3 ? (
            <ShieldCheck className="w-4 h-4 text-success" />
          ) : (
            <ShieldAlert className="w-4 h-4 text-amber-500" />
          )}
          <span className="text-light-on-surface-variant">Strength:</span>
          <span className={`font-bold ${analysis.colorClass.split(" ")[1]}`}>
            {analysis.label}
          </span>
        </div>
        <span className="text-[11px] text-light-on-surface-variant">
          {analysis.score}/4 criteria met
        </span>
      </div>

      {/* Progress Bars */}
      <div className="grid grid-cols-4 gap-1.5 h-1.5">
        {[1, 2, 3, 4].map((step) => (
          <div
            key={step}
            className={`h-full rounded-full transition-all duration-300 ${
              analysis.score >= step
                ? analysis.colorClass.split(" ")[0]
                : "bg-light-outline/40"
            }`}
          />
        ))}
      </div>

      {/* Checklist */}
      <div className="grid grid-cols-2 gap-x-2 gap-y-1 pt-1 text-[11px]">
        <div className={`flex items-center gap-1 ${analysis.rules.length ? "text-success font-medium" : "text-light-on-surface-variant/70"}`}>
          <Check className={`w-3 h-3 ${analysis.rules.length ? "opacity-100" : "opacity-30"}`} />
          <span>At least 8 chars</span>
        </div>
        <div className={`flex items-center gap-1 ${analysis.rules.hasUpper && analysis.rules.hasLower ? "text-success font-medium" : "text-light-on-surface-variant/70"}`}>
          <Check className={`w-3 h-3 ${analysis.rules.hasUpper && analysis.rules.hasLower ? "opacity-100" : "opacity-30"}`} />
          <span>Upper & lowercase</span>
        </div>
        <div className={`flex items-center gap-1 ${analysis.rules.hasNumber ? "text-success font-medium" : "text-light-on-surface-variant/70"}`}>
          <Check className={`w-3 h-3 ${analysis.rules.hasNumber ? "opacity-100" : "opacity-30"}`} />
          <span>At least 1 number</span>
        </div>
        <div className={`flex items-center gap-1 ${analysis.rules.hasSpecial ? "text-success font-medium" : "text-light-on-surface-variant/70"}`}>
          <Check className={`w-3 h-3 ${analysis.rules.hasSpecial ? "opacity-100" : "opacity-30"}`} />
          <span>Special symbol (@#$%)</span>
        </div>
      </div>
    </div>
  );
}
