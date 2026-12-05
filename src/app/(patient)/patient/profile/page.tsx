"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { fetchPatientByMediRelayId, updatePatientProfile, calculateAge, formatDate } from "@/lib/api";
import type { Patient } from "@/types";
import { Spinner, Toast } from "@/components/ui";
import { createClient } from "@/utils/supabase/client";

export default function PatientProfilePage() {
  const router = useRouter();
  const supabase = createClient();
  const [patient, setPatient] = useState<Patient | null>(null);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState<Partial<Patient>>({});
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    async function load() {
      try {
        const mri = localStorage.getItem("medirelay_current_mri") || "MR-1001";
        const p = await fetchPatientByMediRelayId(mri);
        setPatient(p);
        if (p) setForm(p);
      } finally {
        setLoading(false);
      }
    }
    load();
  }, []);

  const handleSave = async () => {
    if (!patient) return;
    try {
      await updatePatientProfile(patient.id, form);
      setPatient({ ...patient, ...form } as Patient);
      setEditing(false);
      setToast("Profile saved successfully");
      setTimeout(() => setToast(null), 2500);
    } catch {
      alert("Failed to update profile");
    }
  };

  const handleLogout = async () => {
    await supabase.auth.signOut();
    document.cookie = "medirelay_patient_mri=; path=/; max-age=0";
    localStorage.removeItem("medirelay_current_mri");
    router.push("/");
  };

  if (loading) {
    return (
      <div className="min-h-[70vh] flex flex-col items-center justify-center p-6">
        <Spinner className="w-8 h-8 text-primary" />
        <p className="text-xs text-light-on-surface-variant mt-2">Loading patient profile...</p>
      </div>
    );
  }

  return (
    <div className="px-4 sm:px-6 pt-5 pb-6 space-y-5">
      {toast && <Toast message={toast} />}

      <div className="flex items-center justify-between">
        <div>
          <h1 className="font-headline font-bold text-xl text-light-on-surface leading-tight">Patient Profile</h1>
          <p className="text-xs text-light-on-surface-variant">Personal &amp; Medical Identity</p>
        </div>

        {!editing ? (
          <button
            onClick={() => setEditing(true)}
            className="bg-primary text-on-primary text-xs font-semibold px-3 py-1.5 rounded-xl flex items-center gap-1 shadow-xs hover:bg-primary/90 transition"
          >
            <span className="material-symbols-outlined text-[16px]">edit</span>
            <span>Edit Profile</span>
          </button>
        ) : (
          <div className="flex gap-2">
            <button
              onClick={handleSave}
              className="bg-success text-on-success text-xs font-semibold px-3 py-1.5 rounded-xl flex items-center gap-1 shadow-xs"
            >
              <span className="material-symbols-outlined text-[16px]">check</span>
              <span>Save</span>
            </button>
            <button
              onClick={() => {
                setEditing(false);
                setForm(patient || {});
              }}
              className="bg-light-surface-container text-light-on-surface text-xs font-semibold px-2 py-1.5 rounded-xl"
            >
              Cancel
            </button>
          </div>
        )}
      </div>

      {/* Patient Identity Badge with Gradient Top Header */}
      <section className="bg-light-surface border border-light-outline/80 rounded-2xl p-4 shadow-sm text-center relative overflow-hidden">
        <div className="absolute inset-x-0 top-0 h-16 bg-gradient-to-r from-[#173B67] to-[#2878C8]" />

        <div className="relative pt-4 flex flex-col items-center">
          <div className="w-20 h-20 rounded-2xl bg-white text-primary ring-4 ring-white shadow-md flex items-center justify-center font-headline font-bold text-2xl">
            {patient?.full_name?.slice(0, 2).toUpperCase() || "PS"}
          </div>

          <h2 className="font-headline font-bold text-lg text-light-on-surface mt-2.5">
            {patient?.full_name || "Priya Sharma"}
          </h2>
          <p className="text-xs text-light-on-surface-variant">
            {patient?.gender || "Female"} • Age {calculateAge(patient?.date_of_birth || null)} • Blood {patient?.blood_group || "O+"}
          </p>

          <div className="mt-3 flex items-center gap-2">
            <span className="bg-primary-container text-on-primary-container font-mono text-xs font-bold px-3 py-1 rounded-full border border-primary/20">
              {patient?.medi_relay_id || "MR-1001"}
            </span>
            <span className="bg-success-container text-success text-[11px] font-semibold px-2.5 py-1 rounded-full flex items-center gap-1">
              <span className="material-symbols-outlined text-[14px]">verified</span> Verified Health ID
            </span>
          </div>
        </div>
      </section>

      {/* Personal & Contact Details */}
      <section className="bg-light-surface border border-light-outline/80 rounded-2xl p-4 shadow-sm space-y-3">
        <h3 className="text-xs font-bold text-light-on-surface uppercase tracking-wider flex items-center gap-1.5">
          <span className="material-symbols-outlined text-[16px] text-primary">contact_page</span>
          <span>Contact Information</span>
        </h3>

        <div className="space-y-3 text-xs">
          <div>
            <label className="text-light-on-surface-variant text-[11px]">Mobile Number</label>
            {editing ? (
              <input
                value={form.mobile_number || ""}
                onChange={(e) => setForm({ ...form, mobile_number: e.target.value })}
                className="input mt-1 text-xs"
              />
            ) : (
              <p className="font-semibold text-light-on-surface mt-0.5">{patient?.mobile_number || "—"}</p>
            )}
          </div>

          <div>
            <label className="text-light-on-surface-variant text-[11px]">Email Address</label>
            <p className="font-semibold text-light-on-surface mt-0.5">{patient?.email || "—"}</p>
          </div>

          <div>
            <label className="text-light-on-surface-variant text-[11px]">Address</label>
            {editing ? (
              <input
                value={form.address || ""}
                onChange={(e) => setForm({ ...form, address: e.target.value })}
                className="input mt-1 text-xs"
              />
            ) : (
              <p className="font-semibold text-light-on-surface mt-0.5">
                {patient?.address || "—"}, {patient?.city}, {patient?.state}
              </p>
            )}
          </div>
        </div>
      </section>

      {/* Emergency & Allergies Section */}
      <section className="bg-light-surface border border-light-outline/80 rounded-2xl p-4 shadow-sm space-y-3">
        <h3 className="text-xs font-bold text-light-on-surface uppercase tracking-wider flex items-center gap-1.5">
          <span className="material-symbols-outlined text-[16px] text-error">emergency</span>
          <span>Emergency Contact &amp; Clinical Alerts</span>
        </h3>

        <div className="space-y-3 text-xs">
          <div>
            <label className="text-light-on-surface-variant text-[11px]">Emergency Contact Person</label>
            {editing ? (
              <input
                value={form.emergency_contact_name || ""}
                onChange={(e) => setForm({ ...form, emergency_contact_name: e.target.value })}
                className="input mt-1 text-xs"
              />
            ) : (
              <p className="font-semibold text-light-on-surface mt-0.5">
                {patient?.emergency_contact_name} ({patient?.emergency_contact_relation})
              </p>
            )}
          </div>

          <div>
            <label className="text-light-on-surface-variant text-[11px]">Emergency Phone</label>
            {editing ? (
              <input
                value={form.emergency_contact_number || ""}
                onChange={(e) => setForm({ ...form, emergency_contact_number: e.target.value })}
                className="input mt-1 text-xs"
              />
            ) : (
              <p className="font-semibold text-light-on-surface mt-0.5">{patient?.emergency_contact_number || "—"}</p>
            )}
          </div>

          <div>
            <label className="text-light-on-surface-variant text-[11px]">Known Drug / Food Allergies</label>
            {editing ? (
              <input
                value={form.known_allergies || ""}
                onChange={(e) => setForm({ ...form, known_allergies: e.target.value })}
                className="input mt-1 text-xs"
              />
            ) : (
              <p className="font-bold text-error mt-0.5">{patient?.known_allergies || "None reported"}</p>
            )}
          </div>
        </div>
      </section>

      <button
        onClick={handleLogout}
        className="w-full bg-light-surface border border-error/30 text-error hover:bg-error-container/30 font-semibold py-2.5 rounded-2xl text-xs flex items-center justify-center gap-1.5 transition"
      >
        <span className="material-symbols-outlined text-[18px]">logout</span>
        <span>Sign Out of Patient Account</span>
      </button>
    </div>
  );
}
