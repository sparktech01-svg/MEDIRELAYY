"use client";

import React, { useMemo } from "react";
import { INDIAN_STATES, INDIA_STATES_AND_DISTRICTS } from "@/lib/data/india-states-districts";
import { MapPin, Navigation } from "lucide-react";

interface StateDistrictPickerProps {
  selectedState: string;
  selectedDistrict: string;
  onStateChange: (state: string) => void;
  onDistrictChange: (district: string) => void;
  disabled?: boolean;
  stateError?: string;
  districtError?: string;
}

export function StateDistrictPicker({
  selectedState,
  selectedDistrict,
  onStateChange,
  onDistrictChange,
  disabled = false,
  stateError,
  districtError,
}: StateDistrictPickerProps) {
  const districts = useMemo(() => {
    if (!selectedState || !INDIA_STATES_AND_DISTRICTS[selectedState]) {
      return [];
    }
    return INDIA_STATES_AND_DISTRICTS[selectedState].sort();
  }, [selectedState]);

  const handleStateSelect = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const newState = e.target.value;
    onStateChange(newState);
    const newDistricts = INDIA_STATES_AND_DISTRICTS[newState] || [];
    onDistrictChange(newDistricts.length > 0 ? newDistricts[0] : "");
  };

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
      {/* State Dropdown */}
      <div className="space-y-1">
        <label className="text-xs font-semibold text-light-on-surface-variant flex items-center gap-1.5">
          <MapPin className="w-3.5 h-3.5 text-primary" />
          <span>State / Union Territory *</span>
        </label>
        <div className="relative">
          <select
            value={selectedState}
            onChange={handleStateSelect}
            disabled={disabled}
            className={`w-full rounded-xl border bg-light-surface text-light-on-surface px-3 py-2 text-xs font-medium focus:ring-2 focus:ring-primary/20 focus:outline-none transition appearance-none cursor-pointer ${
              stateError
                ? "border-error focus:border-error"
                : "border-light-outline/70 focus:border-primary"
            }`}
          >
            <option value="" disabled>Select State / UT</option>
            {INDIAN_STATES.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
          <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center px-2.5 text-light-on-surface-variant">
            <svg className="w-4 h-4 fill-current" viewBox="0 0 20 20">
              <path d="M5.293 7.293a1 1 0 011.414 0L10 10.586l3.293-3.293a1 1 0 111.414 1.414l-4 4a1 1 0 01-1.414 0l-4-4a1 1 0 010-1.414z" />
            </svg>
          </div>
        </div>
        {stateError && <p className="text-[11px] text-error font-medium">{stateError}</p>}
      </div>

      {/* District Dropdown */}
      <div className="space-y-1">
        <label className="text-xs font-semibold text-light-on-surface-variant flex items-center gap-1.5">
          <Navigation className="w-3.5 h-3.5 text-secondary" />
          <span>District / City *</span>
        </label>
        <div className="relative">
          <select
            value={selectedDistrict}
            onChange={(e) => onDistrictChange(e.target.value)}
            disabled={disabled || districts.length === 0}
            className={`w-full rounded-xl border bg-light-surface text-light-on-surface px-3 py-2 text-xs font-medium focus:ring-2 focus:ring-primary/20 focus:outline-none transition appearance-none cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed ${
              districtError
                ? "border-error focus:border-error"
                : "border-light-outline/70 focus:border-primary"
            }`}
          >
            {districts.length === 0 ? (
              <option value="" disabled>Select a state first</option>
            ) : (
              districts.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))
            )}
          </select>
          <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center px-2.5 text-light-on-surface-variant">
            <svg className="w-4 h-4 fill-current" viewBox="0 0 20 20">
              <path d="M5.293 7.293a1 1 0 011.414 0L10 10.586l3.293-3.293a1 1 0 111.414 1.414l-4 4a1 1 0 01-1.414 0l-4-4a1 1 0 010-1.414z" />
            </svg>
          </div>
        </div>
        {districtError && <p className="text-[11px] text-error font-medium">{districtError}</p>}
      </div>
    </div>
  );
}
