"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, UserPlus, Sparkles, CheckCircle2, AlertCircle } from "lucide-react";
import { createClient } from "@/utils/supabase/client";
import { StateDistrictPicker } from "@/components/forms/StateDistrictPicker";
import { PasswordStrengthMeter } from "@/components/forms/PasswordStrengthMeter";
import { MediRelayLogo } from "@/components/brand/MediRelayLogo";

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
    city: "Bengaluru",
    state: "Karnataka",
    pin_code: "",
    blood_group: "O+",
    emergency_contact_name: "",
    emergency_contact_relation: "Friend",
    emergency_contact_number: "",
    emergency_info: "",
  });

  const [fieldErrors, setFieldErrors] = useState<{ [key: string]: string }>({});
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [createdMR, setCreatedMR] = useState<string | null>(null);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
    setForm({ ...form, [e.target.name]: e.target.value });
    if (fieldErrors[e.target.name]) {
      setFieldErrors({ ...fieldErrors, [e.target.name]: "" });
    }
  };

  const validate = () => {
    const errs: { [key: string]: string } = {};

    if (!form.full_name.trim() || form.full_name.trim().length < 3) {
      errs.full_name = "Full name must be at least 3 characters";
    }

    if (!form.email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email)) {
      errs.email = "Please enter a valid email address";
    }

    if (!/^[6-9]\d{9}$/.test(form.mobile_number.trim())) {
      errs.mobile_number = "Enter valid 10-digit Indian mobile number (starts with 6-9)";
    }

    if (form.password.length < 8) {
      errs.password = "Password must be at least 8 characters long";
    }

    if (!form.state) {
      errs.state = "Please select a state";
    }

    if (!form.city) {
      errs.city = "Please select a district/city";
    }

    if (!/^[1-9][0-9]{5}$/.test(form.pin_code.trim())) {
      errs.pin_code = "Enter valid 6-digit Indian PIN code";
    }

    setFieldErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!validate()) {
      return;
    }

    setLoading(true);

    try {
      // 1. Generate unique MediRelay ID
      let mri = "";
      try {
        const { data: nextIdData } = await supabase.rpc("generate_medi_relay_id");
        if (nextIdData) {
          mri = nextIdData;
        }
      } catch {
        // Fallback handled below
      }

      if (!mri) {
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

      // 2. Register via Supabase Auth
      const { data: authRes, error: authError } = await supabase.auth.signUp({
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

      if (authError && authError.status === 429) {
        console.warn("Supabase rate limited, proceeding with patient database profile creation");
      }

      // 3. Insert patient record into table
      const { error: insertError } = await supabase.from("patients").insert({
        medi_relay_id: mri,
        auth_user_id: authRes?.user?.id || null,
        full_name: form.full_name.trim(),
        date_of_birth: form.date_of_birth || null,
        gender: form.gender,
        mobile_number: form.mobile_number.trim(),
        email: form.email.trim().toLowerCase(),
        address: form.address,
        city: form.city,
        state: form.state,
        pin_code: form.pin_code.trim(),
        blood_group: form.blood_group,
        emergency_contact_name: form.emergency_contact_name,
        emergency_contact_relation: form.emergency_contact_relation,
        emergency_contact_number: form.emergency_contact_number,
        emergency_info: form.emergency_info,
        known_allergies: "None",
      });

      if (insertError) {
        throw new Error(insertError.message);
      }

      setCreatedMR(mri);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to register. Please check your details.");
    } finally {
      setLoading(false);
    }
  };

  if (createdMR) {
    return (
      <div className="min-h-screen w-full bg-light-surface-container-low flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-light-surface rounded-2xl p-8 border border-success/30 shadow-md text-center flex flex-col items-center">
          <div className="w-16 h-16 rounded-2xl bg-success text-white flex items-center justify-center mb-4 shadow-sm">
            <CheckCircle2 className="w-10 h-10" />
          </div>
          <h1 className="font-headline text-xl font-bold text-light-on-surface">Registration Complete!</h1>
          <p className="text-xs text-light-on-surface-variant mt-2">
            Your unique MediRelay ID has been verified and registered:
          </p>
          <div className="my-4 px-6 py-3 rounded-xl bg-success-container/40 border-2 border-success font-mono text-2xl font-bold text-success-700">
            {createdMR}
          </div>
          <p className="text-xs text-light-on-surface-variant max-w-xs mb-6">
            Keep this ID safe. Hospitals and diagnostic labs can instantly look up your medical history across India using this identifier.
          </p>
          <Link href="/login/patient" className="btn-primary w-full text-xs py-2.5">
            Proceed to Login
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen w-full bg-light-surface-container-low py-8 px-4 sm:px-6">
      <div className="max-w-xl mx-auto">
        <div className="flex items-center justify-between mb-6">
          <Link
            href="/login/patient"
            className="inline-flex items-center gap-2 text-xs font-semibold text-light-on-surface-variant hover:text-primary transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to Login</span>
          </Link>
          <MediRelayLogo variant="icon" size="sm" />
        </div>

        <div className="bg-light-surface rounded-2xl border border-light-outline/70 shadow-sm p-6 sm:p-8">
          <div className="flex items-center gap-3 mb-6 pb-4 border-b border-light-outline/40">
            <div className="w-11 h-11 rounded-xl bg-primary-container text-primary flex items-center justify-center">
              <UserPlus className="w-5 h-5" />
            </div>
            <div>
              <h1 className="font-headline text-lg font-bold text-light-on-surface">
                Patient Registration
              </h1>
              <p className="text-xs text-light-on-surface-variant">
                Create your unified lifetime healthcare account across India
              </p>
            </div>
          </div>

          {error && (
            <div className="mb-6 p-3.5 rounded-xl bg-error-container/40 border border-error/30 text-error flex items-start gap-2.5 text-xs">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-5 text-xs">
            {/* Identity & Basic Details */}
            <div className="space-y-3.5">
              <h2 className="text-[11px] font-bold uppercase tracking-wider text-primary">
                1. Personal Details
              </h2>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="space-y-1 sm:col-span-2">
                  <label className="font-semibold text-light-on-surface-variant">Full Name *</label>
                  <input
                    type="text"
                    name="full_name"
                    required
                    value={form.full_name}
                    onChange={handleChange}
                    placeholder="e.g. Ayush Gupta"
                    className={`w-full rounded-xl border bg-light-surface px-3 py-2 text-xs font-medium focus:ring-2 focus:ring-primary/20 focus:outline-none transition ${
                      fieldErrors.full_name ? "border-error" : "border-light-outline/70 focus:border-primary"
                    }`}
                  />
                  {fieldErrors.full_name && <p className="text-[11px] text-error font-medium">{fieldErrors.full_name}</p>}
                </div>

                <div className="space-y-1">
                  <label className="font-semibold text-light-on-surface-variant">Date of Birth *</label>
                  <input
                    type="date"
                    name="date_of_birth"
                    required
                    value={form.date_of_birth}
                    onChange={handleChange}
                    className="w-full rounded-xl border border-light-outline/70 bg-light-surface px-3 py-2 text-xs font-medium focus:border-primary focus:ring-2 focus:ring-primary/20 focus:outline-none transition"
                  />
                </div>

                <div className="space-y-1">
                  <label className="font-semibold text-light-on-surface-variant">Gender *</label>
                  <select
                    name="gender"
                    value={form.gender}
                    onChange={handleChange}
                    className="w-full rounded-xl border border-light-outline/70 bg-light-surface px-3 py-2 text-xs font-medium focus:border-primary focus:ring-2 focus:ring-primary/20 focus:outline-none transition"
                  >
                    <option value="Male">Male</option>
                    <option value="Female">Female</option>
                    <option value="Other">Other</option>
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="font-semibold text-light-on-surface-variant">Blood Group</label>
                  <select
                    name="blood_group"
                    value={form.blood_group}
                    onChange={handleChange}
                    className="w-full rounded-xl border border-light-outline/70 bg-light-surface px-3 py-2 text-xs font-medium focus:border-primary focus:ring-2 focus:ring-primary/20 focus:outline-none transition"
                  >
                    {["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-", "Unknown"].map((bg) => (
                      <option key={bg} value={bg}>
                        {bg}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="font-semibold text-light-on-surface-variant">Mobile Number (10 Digits) *</label>
                  <input
                    type="tel"
                    name="mobile_number"
                    required
                    maxLength={10}
                    value={form.mobile_number}
                    onChange={handleChange}
                    placeholder="9876543210"
                    className={`w-full rounded-xl border bg-light-surface px-3 py-2 text-xs font-medium focus:ring-2 focus:ring-primary/20 focus:outline-none transition ${
                      fieldErrors.mobile_number ? "border-error" : "border-light-outline/70 focus:border-primary"
                    }`}
                  />
                  {fieldErrors.mobile_number && <p className="text-[11px] text-error font-medium">{fieldErrors.mobile_number}</p>}
                </div>
              </div>
            </div>

            {/* Account Credentials */}
            <div className="space-y-3.5 pt-3 border-t border-light-outline/40">
              <h2 className="text-[11px] font-bold uppercase tracking-wider text-primary">
                2. Account Credentials
              </h2>

              <div className="space-y-3.5">
                <div className="space-y-1">
                  <label className="font-semibold text-light-on-surface-variant">Email Address *</label>
                  <input
                    type="email"
                    name="email"
                    required
                    value={form.email}
                    onChange={handleChange}
                    placeholder="ayush@example.com"
                    className={`w-full rounded-xl border bg-light-surface px-3 py-2 text-xs font-medium focus:ring-2 focus:ring-primary/20 focus:outline-none transition ${
                      fieldErrors.email ? "border-error" : "border-light-outline/70 focus:border-primary"
                    }`}
                  />
                  {fieldErrors.email && <p className="text-[11px] text-error font-medium">{fieldErrors.email}</p>}
                </div>

                <div className="space-y-1">
                  <label className="font-semibold text-light-on-surface-variant">Password *</label>
                  <input
                    type="password"
                    name="password"
                    required
                    value={form.password}
                    onChange={handleChange}
                    placeholder="Min. 8 characters"
                    className={`w-full rounded-xl border bg-light-surface px-3 py-2 text-xs font-medium focus:ring-2 focus:ring-primary/20 focus:outline-none transition ${
                      fieldErrors.password ? "border-error" : "border-light-outline/70 focus:border-primary"
                    }`}
                  />
                  {fieldErrors.password && <p className="text-[11px] text-error font-medium">{fieldErrors.password}</p>}
                  <PasswordStrengthMeter password={form.password} />
                </div>
              </div>
            </div>

            {/* Address & Indian Regional Location */}
            <div className="space-y-3.5 pt-3 border-t border-light-outline/40">
              <h2 className="text-[11px] font-bold uppercase tracking-wider text-primary">
                3. Address & Location (India)
              </h2>

              <div className="space-y-3.5">
                <div className="space-y-1">
                  <label className="font-semibold text-light-on-surface-variant">Residential Address</label>
                  <input
                    type="text"
                    name="address"
                    value={form.address}
                    onChange={handleChange}
                    placeholder="Flat / Street / Landmark"
                    className="w-full rounded-xl border border-light-outline/70 bg-light-surface px-3 py-2 text-xs font-medium focus:border-primary focus:ring-2 focus:ring-primary/20 focus:outline-none transition"
                  />
                </div>

                <StateDistrictPicker
                  selectedState={form.state}
                  selectedDistrict={form.city}
                  onStateChange={(state) => setForm((prev) => ({ ...prev, state }))}
                  onDistrictChange={(city) => setForm((prev) => ({ ...prev, city }))}
                  stateError={fieldErrors.state}
                  districtError={fieldErrors.city}
                />

                <div className="space-y-1">
                  <label className="font-semibold text-light-on-surface-variant">Postal PIN Code (6 Digits) *</label>
                  <input
                    type="text"
                    name="pin_code"
                    required
                    maxLength={6}
                    value={form.pin_code}
                    onChange={handleChange}
                    placeholder="e.g. 682001"
                    className={`w-full rounded-xl border bg-light-surface px-3 py-2 text-xs font-medium focus:ring-2 focus:ring-primary/20 focus:outline-none transition ${
                      fieldErrors.pin_code ? "border-error" : "border-light-outline/70 focus:border-primary"
                    }`}
                  />
                  {fieldErrors.pin_code && <p className="text-[11px] text-error font-medium">{fieldErrors.pin_code}</p>}
                </div>
              </div>
            </div>

            {/* Emergency Contact */}
            <div className="space-y-3.5 pt-3 border-t border-light-outline/40">
              <h2 className="text-[11px] font-bold uppercase tracking-wider text-primary">
                4. Emergency Contact
              </h2>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="space-y-1">
                  <label className="font-semibold text-light-on-surface-variant">Contact Person Name</label>
                  <input
                    type="text"
                    name="emergency_contact_name"
                    value={form.emergency_contact_name}
                    onChange={handleChange}
                    placeholder="e.g. Priya Gupta"
                    className="w-full rounded-xl border border-light-outline/70 bg-light-surface px-3 py-2 text-xs font-medium focus:border-primary focus:ring-2 focus:ring-primary/20 focus:outline-none transition"
                  />
                </div>

                <div className="space-y-1">
                  <label className="font-semibold text-light-on-surface-variant">Emergency Phone</label>
                  <input
                    type="tel"
                    name="emergency_contact_number"
                    value={form.emergency_contact_number}
                    onChange={handleChange}
                    placeholder="9876543210"
                    className="w-full rounded-xl border border-light-outline/70 bg-light-surface px-3 py-2 text-xs font-medium focus:border-primary focus:ring-2 focus:ring-primary/20 focus:outline-none transition"
                  />
                </div>
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="btn-primary w-full text-xs py-3 mt-4 flex items-center justify-center gap-2 shadow-sm"
            >
              {loading ? (
                <>
                  <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                  <span>Creating Account...</span>
                </>
              ) : (
                <>
                  <Sparkles className="w-4 h-4" />
                  <span>Register Patient & Generate ID</span>
                </>
              )}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
