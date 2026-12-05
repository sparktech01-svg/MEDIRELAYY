"use client";

import { useState } from "react";
import Link from "next/link";
import { Search, User, ArrowRight, ShieldAlert, X } from "lucide-react";
import { searchPatientByMR, calculateAge, initials } from "@/lib/api";
import type { Patient } from "@/types";

export default function HospitalPatientSearch() {
  const [query, setQuery] = useState("");
  const [patient, setPatient] = useState<Patient | null>(null);
  const [searching, setSearching] = useState(false);
  const [searched, setSearched] = useState(false);

  const handleSearch = async (mriToSearch: string) => {
    if (!mriToSearch.trim()) return;
    setSearching(true);
    setSearched(true);
    try {
      const p = await searchPatientByMR(mriToSearch.trim().toUpperCase());
      setPatient(p);
    } catch {
      setPatient(null);
    } finally {
      setSearching(false);
    }
  };

  return (
    <div className="space-y-6 max-w-xl mx-auto">
      <div>
        <h1 className="font-headline text-2xl font-bold text-[#172B45] tracking-tight">
          Patient History Search
        </h1>
        <p className="text-xs text-[#64748B]">
          Lookup patient by MediRelay ID to view synchronized medical history
        </p>
      </div>

      <div className="bg-[#FFFFFF] border border-[#DCE7F2] rounded-2xl p-4 shadow-xs space-y-3">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleSearch(query);
          }}
          className="flex gap-2"
        >
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-[#2878C8] absolute left-3.5 top-3" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value.toUpperCase())}
              placeholder="Enter MediRelay ID (e.g. MR-1001 or MR-2026-0001)"
              className="w-full bg-[#F5F9FE] border border-[#DCE7F2] rounded-xl pl-10 pr-9 py-2.5 text-xs font-mono font-semibold uppercase text-[#172B45] focus:border-[#2878C8] focus:ring-2 focus:ring-[#2878C8]/20 focus:outline-none"
            />
            {query && (
              <button
                type="button"
                aria-label="Clear search"
                onClick={() => {
                  setQuery("");
                  setPatient(null);
                  setSearched(false);
                }}
                className="absolute right-2.5 top-2.5 text-[#64748B] hover:text-[#172B45] p-0.5"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
          <button
            type="submit"
            disabled={searching}
            className="bg-[#2878C8] hover:bg-[#173B67] text-white font-semibold rounded-xl text-xs px-5 py-2.5 transition disabled:opacity-50"
          >
            {searching ? "Searching..." : "Lookup"}
          </button>
        </form>

        <div className="flex items-center gap-1.5 flex-wrap pt-1">
          <span className="text-[11px] text-[#64748B] font-medium">Quick Demo IDs:</span>
          {["MR-1001", "MR-1002", "MR-1003", "MR-2051", "MR-2052", "MR-2053"].map((id) => (
            <button
              key={id}
              onClick={() => {
                setQuery(id);
                handleSearch(id);
              }}
              className="px-2.5 py-0.5 rounded-full bg-[#F5F9FE] hover:bg-[#EAF3FC] border border-[#DCE7F2] text-[11px] font-mono font-semibold text-[#173B67] transition"
            >
              {id}
            </button>
          ))}
        </div>
      </div>

      {searched && (
        <div>
          {patient ? (
            <div className="bg-[#FFFFFF] border border-[#DCE7F2] rounded-2xl p-5 space-y-4 shadow-sm">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3.5">
                  <div className="w-12 h-12 rounded-2xl bg-[#EAF3FC] text-[#2878C8] font-bold flex items-center justify-center shrink-0">
                    {initials(patient.full_name)}
                  </div>
                  <div>
                    <h3 className="font-headline text-base font-bold text-[#172B45]">{patient.full_name}</h3>
                    <p className="text-xs font-mono font-bold text-[#2878C8]">{patient.medi_relay_id}</p>
                    <p className="text-xs text-[#64748B] mt-0.5">
                      Age: {calculateAge(patient.date_of_birth)} years | {patient.gender} • Blood {patient.blood_group}
                    </p>
                  </div>
                </div>
                <span className="px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 font-semibold text-[11px] border border-emerald-200 shrink-0">
                  Active
                </span>
              </div>

              {patient.known_allergies && patient.known_allergies !== "None" && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center gap-2">
                  <ShieldAlert className="w-4 h-4 shrink-0" />
                  <span>Known Allergy Alert: {patient.known_allergies}</span>
                </div>
              )}

              <div className="pt-1">
                <Link
                  href={`/hospital/records/${patient.medi_relay_id}`}
                  className="bg-[#2878C8] hover:bg-[#173B67] text-white font-bold w-full text-xs py-3 rounded-xl flex items-center justify-center gap-2 shadow-sm transition"
                >
                  <span>View Medical History</span>
                  <ArrowRight className="w-4 h-4" />
                </Link>
              </div>
            </div>
          ) : (
            <div className="bg-[#FFFFFF] border border-[#DCE7F2] rounded-2xl p-8 text-center text-[#64748B] text-xs">
              <User className="w-8 h-8 mx-auto text-[#2878C8]/50 mb-2" />
              No patient found with MediRelay ID &ldquo;{query}&rdquo;.
            </div>
          )}
        </div>
      )}
    </div>
  );
}
