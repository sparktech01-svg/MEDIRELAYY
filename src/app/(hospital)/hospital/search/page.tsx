"use client";

import { useState } from "react";
import Link from "next/link";
import { Search, User, ArrowRight, ShieldAlert, Sparkles } from "lucide-react";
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
        <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Patient Search</h1>
        <p className="text-xs text-slate-500">Lookup patient by MediRelay ID to view synchronized medical history</p>
      </div>

      <div className="card p-4 space-y-3">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleSearch(query);
          }}
          className="flex gap-2"
        >
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value.toUpperCase())}
              placeholder="Enter MediRelay ID (e.g. MR-1001)"
              className="input pl-10 font-mono uppercase"
            />
          </div>
          <button type="submit" disabled={searching} className="btn-primary bg-accent-600 hover:bg-accent-700 text-xs px-5">
            {searching ? "Searching..." : "Lookup"}
          </button>
        </form>

        <div className="flex items-center gap-1.5 flex-wrap pt-2">
          <span className="text-[11px] text-slate-400 font-medium">Quick Demo IDs:</span>
          {["MR-1001", "MR-1002", "MR-1003", "MR-1004", "MR-1005"].map((id) => (
            <button
              key={id}
              onClick={() => {
                setQuery(id);
                handleSearch(id);
              }}
              className="px-2 py-0.5 rounded-md bg-slate-100 hover:bg-accent-50 text-[11px] font-mono font-medium text-slate-700"
            >
              {id}
            </button>
          ))}
        </div>
      </div>

      {searched && (
        <div>
          {patient ? (
            <div className="card p-5 space-y-4 border-accent-200">
              <div className="flex items-start justify-between">
                <div className="flex items-center gap-3">
                  <div className="w-12 h-12 rounded-2xl bg-accent-100 text-accent-700 font-bold flex items-center justify-center">
                    {initials(patient.full_name)}
                  </div>
                  <div>
                    <h3 className="text-base font-bold text-slate-900">{patient.full_name}</h3>
                    <p className="text-xs font-mono font-bold text-accent-700">{patient.medi_relay_id}</p>
                    <p className="text-xs text-slate-500">
                      {patient.gender} • Age {calculateAge(patient.date_of_birth)} • Blood Group {patient.blood_group}
                    </p>
                  </div>
                </div>
                <span className="px-2.5 py-1 rounded-full bg-success-50 text-success-700 font-semibold text-xs border border-success-200">
                  Active Patient
                </span>
              </div>

              {patient.known_allergies && patient.known_allergies !== "None" && (
                <div className="p-3 rounded-xl bg-error-50 text-error-700 text-xs flex items-center gap-2">
                  <ShieldAlert className="w-4 h-4 shrink-0" />
                  <span>Known Allergy Alert: {patient.known_allergies}</span>
                </div>
              )}

              <div className="pt-2">
                <Link
                  href={`/hospital/records/${patient.medi_relay_id}`}
                  className="btn-primary bg-accent-600 hover:bg-accent-700 w-full text-xs py-2.5 flex items-center justify-center gap-2"
                >
                  <span>Open Full Medical Records Vault</span>
                  <ArrowRight className="w-4 h-4" />
                </Link>
              </div>
            </div>
          ) : (
            <div className="card p-8 text-center text-slate-500 text-xs">
              No patient found with MediRelay ID &ldquo;{query}&rdquo;.
            </div>
          )}
        </div>
      )}
    </div>
  );
}
