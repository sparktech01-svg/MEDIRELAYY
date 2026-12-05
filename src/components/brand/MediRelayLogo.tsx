import React from "react";

interface MediRelayLogoProps {
  className?: string;
  variant?: "full" | "icon";
  size?: "sm" | "md" | "lg" | "xl";
  tone?: "blue" | "purple";
  subtitle?: string;
}

export function MediRelayLogo({
  className = "",
  variant = "full",
  size = "md",
  tone = "blue",
  subtitle,
}: MediRelayLogoProps) {
  const iconDimensions = {
    sm: "w-7 h-7",
    md: "w-10 h-10",
    lg: "w-12 h-12",
    xl: "w-16 h-16",
  }[size];

  const titleSizes = {
    sm: "text-lg",
    md: "text-2xl",
    lg: "text-3xl",
    xl: "text-4xl",
  }[size];

  // Unified MediRelay Navy & Blue palette across both Patient and Healthcare Provider portals
  const gradId = `mr-cross-grad-${size}`;
  const pulseId = `mr-pulse-grad-${size}`;
  const glowId = `mr-glow-${size}`;

  const resolvedSubtitle =
    subtitle || (tone === "purple" ? "Clinical Workspace" : "Unified Clinical Exchange");

  return (
    <div className={`inline-flex items-center gap-2.5 ${className}`}>
      <div className={`relative flex items-center justify-center shrink-0 ${iconDimensions}`}>
        <svg
          viewBox="0 0 100 100"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          className="w-full h-full drop-shadow-sm transition-transform hover:scale-105 duration-200"
        >
          <defs>
            <linearGradient id={gradId} x1="10" y1="10" x2="90" y2="90" gradientUnits="userSpaceOnUse">
              <stop stopColor="#173B67" />
              <stop offset="1" stopColor="#2878C8" />
            </linearGradient>
            <linearGradient id={pulseId} x1="15" y1="50" x2="85" y2="50" gradientUnits="userSpaceOnUse">
              <stop stopColor="#EAF3FC" />
              <stop offset="0.5" stopColor="#9EC5EB" />
              <stop offset="1" stopColor="#FFFFFF" />
            </linearGradient>
            <filter id={glowId} x="-20%" y="-20%" width="140%" height="140%">
              <feDropShadow dx="0" dy="2" stdDeviation="2" floodColor="#172B45" floodOpacity="0.2" />
            </filter>
          </defs>

          <path
            d="M38 12C38 8.68629 40.6863 6 44 6H56C59.3137 6 62 8.68629 62 12V38H88C91.3137 38 94 40.6863 94 44V56C94 59.3137 91.3137 62 88 62H62V88C62 91.3137 59.3137 94 56 94H44C40.6863 94 38 91.3137 38 88V62H12C8.68629 62 6 59.3137 6 56V44C6 40.6863 8.68629 38 12 38H38V12Z"
            fill={`url(#${gradId})`}
          />

          <path
            d="M12 50H30L38 32L48 68L56 42L62 54L68 50H88"
            stroke={`url(#${pulseId})`}
            strokeWidth="5"
            strokeLinecap="round"
            strokeLinejoin="round"
            filter={`url(#${glowId})`}
          />

          <circle cx="56" cy="42" r="3.5" fill="#FFFFFF" />
        </svg>
      </div>

      {variant === "full" && (
        <div className="flex flex-col text-left">
          <div className="flex items-center gap-1.5 leading-none">
            <span className={`font-headline font-black tracking-tight text-[#173B67] ${titleSizes}`}>
              Medi<span className="text-[#2878C8]">Relay</span>
            </span>
          </div>
          <span className="text-[10px] sm:text-[11px] font-bold tracking-wider uppercase text-[#64748B] mt-0.5">
            {resolvedSubtitle}
          </span>
        </div>
      )}
    </div>
  );
}
