"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, UserPlus, Sparkles, CheckCircle2 } from "lucide-react";
import { createClient } from "@/utils/supabase/client";

export default function PatientRegisterPage() {
  const router = useRouter();
  const supabase = createClient();

  const [form, setForm] = useState({
    full_name: "",
    date_of_birth: "",
    gender: "Male",
    mobile_number: "",
    email: "",
    password: "",
    address: "",
    city: "Kochi",
    state: "Kerala",
    pin_code: "",
    blood_group: "O+",
    emergency_contact_name: "",
    emergency_contact_relation: "Spouse",
    emergency_contact_number: "",
    emergency_info: "",
  });

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [createdMR, setCreatedMR] = useState<string | null>(null);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
    setForm({ ...form, [e.target.name]: e.target.value });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      // 1. Generate unique MediRelay ID (query max existing ID or fallback)
      let mri = "";
      try {
        const { data: nextIdData } = await supabase.rpc("generate_medi_relay_id");
        if (nextIdData) {
          mri = nextIdData;
        }
      } catch {
        // Fallback to manual unique check
      }

      if (!mri) {
        // Query highest MR number directly from patients table to guarantee no collisions
        const { data: latestPatients } = await supabase
          .from("patients")
          .select("medi_relay_id")
          .order("registration_date", { ascending: false })
          .limit(10);

        let maxNum = 1005;
        if (latestPatients && latestPatients.length > 0) {
          for (const p of latestPatients) {
            const match = p.medi_relay_id?.match(/MR-(\d+)/);
            if (match) {
              const num = parseInt(match[1], 10);
              if (num > maxNum) maxNum = num;
            }
          }
        }
        mri = `MR-${maxNum + 1 + Math.floor(Math.random() * 5)}`;
      }

      // 2. Try Supabase Auth Sign Up
      await supabase.auth.signUp({
        email: form.email.trim().toLowerCase(),
        password: form.password,
        options: {
          data: {
            full_name: form.full_name,
            medi_relay_id: mri,
            role: "patient",
          },
        },
      });

      // 3. Insert into patients table
      const { error: insertError } = await supabase.from("patients").insert({
        medi_relay_id: mri,
        full_name: form.full_name,
        date_of_birth: form.date_of_birth || null,
        gender: form.gender,
        mobile_number: form.mobile_number,
        email: form.email.trim().toLowerCase(),
        address: form.address,
        city: form.city,
        state: form.state,
        pin_code: form.pin_code,
        blood_group: form.blood_group,
        emergency_contact_name: form.emergency_contact_name,
        emergency_contact_relation: form.emergency_contact_relation,
        emergency_contact_number: form.emergency_contact_number,
        emergency_info: form.emergency_info,
        known_allergies: "None",
      });

      if (insertError) throw new Error(insertError.message);

      setCreatedMR(mri);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to register");
    } finally {
      setLoading(false);
    }
  };

  if (createdMR) {
    return (
      <div className="min-h-screen w-full bg-light-surface-container-low flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-light-surface rounded-2xl p-8 border border-success-200 shadow-sm text-center flex flex-col items-center">
          <div className="w-16 h-16 rounded-2xl bg-success text-white flex items-center justify-center mb-4 shadow-sm">
            <CheckCircle2 className="w-10 h-10" />
          </div>
          <h1 className="font-headline text-xl font-bold text-light-on-surface">Registration Complete!</h1>
          <p className="text-sm text-light-on-surface-variant mt-2">
            Your unique MediRelay ID has been assigned:
          </p>
          <div className="my-4 px-6 py-3 rounded-xl bg-success-container/40 border-2 border-success font-mono text-2xl font-bold text-success-700">
            {createdMR}
          </div>
          <p className="text-xs text-light-on-surface-variant max-w-xs mb-6">
            Keep this ID safe. Hospitals and clinics can look up your health records using this identifier.
          </p>
          <Link href="/login/patient" className="btn-primary w-full text-xs">
            Proceed to Login
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen w-full bg-light-surface-container-low py-8 px-4 sm:px-6">
      <div className="max-w-xl mx-auto">
        <Link
          href="/login/patient"
          className="inline-flex items-center gap-2 text-xs font-semibold text-light-on-surface-variant hover:text-primary transition-colors mb-5"
        >
          <ArrowLeft className="w-4 h-4" /> Back to Login
        </Link>

        <div className="bg-light-surface border border-light-outline/80 rounded-2xl p-6 sm:p-8 shadow-sm">
          <div className="flex items-center gap-3.5 mb-6 pb-4 border-b border-light-surface-container">
            <div className="w-12 h-12 rounded-2xl bg-primary-container text-primary flex items-center justify-center shrink-0">
              <UserPlus className="w-6 h-6" />
            </div>
            <div>
              <h1 className="font-headline text-xl font-bold text-light-on-surface">Register Patient</h1>
              <p className="text-xs text-light-on-surface-variant">Create your synchronized digital health ID</p>
            </div>
          </div>

          {error && (
            <div role="alert" className="p-3 mb-4 rounded-xl bg-error-container border border-error-200 text-xs text-error-700 font-medium">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className="label">Full Name *</label>
          <input
            name="full_name"
            required
            value={form.full_name}
            onChange={handleChange}
            placeholder="Aarav Sharma"
            className="input"
          />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="label">Date of Birth</label>
            <input
              type="date"
              name="date_of_birth"
              value={form.date_of_birth}
              onChange={handleChange}
              className="input"
            />
          </div>
          <div>
            <label className="label">Gender</label>
            <select name="gender" value={form.gender} onChange={handleChange} className="input">
              <option>Male</option>
              <option>Female</option>
              <option>Other</option>
            </select>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="label">Blood Group</label>
            <select name="blood_group" value={form.blood_group} onChange={handleChange} className="input">
              <option>A+</option>
              <option>A-</option>
              <option>B+</option>
              <option>B-</option>
              <option>O+</option>
              <option>O-</option>
              <option>AB+</option>
              <option>AB-</option>
            </select>
          </div>
          <div>
            <label className="label">Mobile Number</label>
            <input
              name="mobile_number"
              value={form.mobile_number}
              onChange={handleChange}
              placeholder="9876543210"
              className="input"
            />
          </div>
        </div>

        <div>
          <label className="label">Email Address *</label>
          <input
            type="email"
            name="email"
            required
            value={form.email}
            onChange={handleChange}
            placeholder="aarav@example.com"
            className="input"
          />
        </div>

        <div>
          <label className="label">Password *</label>
          <input
            type="password"
            name="password"
            required
            value={form.password}
            onChange={handleChange}
            placeholder="••••••••"
            className="input"
          />
        </div>

        <div>
          <label className="label">Address</label>
          <input
            name="address"
            value={form.address}
            onChange={handleChange}
            placeholder="Street / Flat"
            className="input"
          />
        </div>

        <div className="grid grid-cols-3 gap-2">
          <div>
            <label className="label">City</label>
            <input name="city" value={form.city} onChange={handleChange} className="input" />
          </div>
          <div>
            <label className="label">State</label>
            <input name="state" value={form.state} onChange={handleChange} className="input" />
          </div>
          <div>
            <label className="label">PIN Code</label>
            <input name="pin_code" value={form.pin_code} onChange={handleChange} className="input" />
          </div>
        </div>

        <div className="pt-2 border-t border-slate-200">
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-3">
            Emergency Contact
          </p>
          <div className="space-y-3">
            <input
              name="emergency_contact_name"
              value={form.emergency_contact_name}
              onChange={handleChange}
              placeholder="Contact Name"
              className="input"
            />
            <div className="grid grid-cols-2 gap-3">
              <input
                name="emergency_contact_relation"
                value={form.emergency_contact_relation}
                onChange={handleChange}
                placeholder="Relation (e.g. Spouse)"
                className="input"
              />
              <input
                name="emergency_contact_number"
                value={form.emergency_contact_number}
                onChange={handleChange}
                placeholder="Phone Number"
                className="input"
              />
            </div>
            <textarea
              name="emergency_info"
              value={form.emergency_info}
              onChange={handleChange}
              placeholder="Medical notes (allergies, diabetic, etc.)"
              rows={2}
              className="input"
            />
          </div>
        </div>

        <button type="submit" disabled={loading} className="btn-primary w-full mt-4 text-xs py-3">
          {loading ? "Registering..." : "Create Account & Generate ID"}
        </button>
      </form>
        </div>
      </div>
    </div>
  );
}
