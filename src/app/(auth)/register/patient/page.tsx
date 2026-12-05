"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  UserPlus,
  Sparkles,
  CheckCircle2,
  AlertCircle,
  ShieldCheck,
  Search,
  Lock,
  Info,
  RotateCcw,
} from "lucide-react";
import { PasswordStrengthMeter } from "@/components/forms/PasswordStrengthMeter";
import { MediRelayLogo } from "@/components/brand/MediRelayLogo";
import type { SimulatedAadhaarRecord } from "@/types";

interface RegistrationReceipt {
  medi_relay_id: string;
  full_name: string;
  masked_aadhaar: string;
  internal_patient_ref: string;
}

const CONFIRMATION_STORAGE_KEY = "medirelay_registration_receipt";

function formatDemoAadhaarInput(raw: string): string {
  // Preserve letters if entered/pasted so Fetch Details can explicitly report invalid-character errors
  if (/[^0-9\s-]/.test(raw)) {
    return raw.slice(0, 20);
  }
  const digits = raw.replace(/[^0-9]/g, "").slice(0, 12);
  const parts: string[] = [];
  if (digits.length > 0) parts.push(digits.slice(0, 4));
  if (digits.length > 4) parts.push(digits.slice(4, 8));
  if (digits.length > 8) parts.push(digits.slice(8, 12));
  return parts.join(" ");
}

const STEPS = [
  { num: 1, label: "Demo ID" },
  { num: 2, label: "Fetch" },
  { num: 3, label: "Verified Info" },
  { num: 4, label: "Password" },
  { num: 5, label: "MediRelay ID" },
  { num: 6, label: "Complete" },
];

export default function PatientRegisterPage() {
  const [demoAadhaar, setDemoAadhaar] = useState("");
  const [fetchingDetails, setFetchingDetails] = useState(false);
  const [fetchSuccessMsg, setFetchSuccessMsg] = useState<string | null>(null);
  const [fetchErrorMsg, setFetchErrorMsg] = useState<string | null>(null);

  const [verifiedRecord, setVerifiedRecord] = useState<SimulatedAadhaarRecord | null>(null);
  const [verificationToken, setVerificationToken] = useState<string | null>(null);

  const [form, setForm] = useState({
    email: "",
    mobile_number: "",
    password: "",
    confirm_password: "",
    blood_group: "O+",
    emergency_contact_name: "",
    emergency_contact_relation: "Family",
    emergency_contact_number: "",
  });

  const [fieldErrors, setFieldErrors] = useState<{ [key: string]: string }>({});
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<RegistrationReceipt | null>(null);

  useEffect(() => {
    try {
      const saved = sessionStorage.getItem(CONFIRMATION_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved) as RegistrationReceipt;
        if (parsed?.medi_relay_id) {
          setReceipt(parsed);
        }
      }
    } catch {
      // ignore storage errors
    }
  }, []);

  const currentStep = receipt
    ? 6
    : loading
    ? 5
    : verifiedRecord
    ? form.password.length >= 8 && form.confirm_password === form.password
      ? 5
      : 4
    : fetchingDetails
    ? 2
    : 1;

  const handleAadhaarInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const formatted = formatDemoAadhaarInput(e.target.value);
    setDemoAadhaar(formatted);
    setFetchErrorMsg(null);
  };

  const handleFetchDetails = async () => {
    setFetchErrorMsg(null);
    setFetchSuccessMsg(null);
    setError(null);

    const rawTrimmed = demoAadhaar.trim();
    if (!rawTrimmed) {
      setFetchErrorMsg("Please enter a 12-digit demo identity number.");
      return;
    }

    if (!/^[\d\s-]+$/.test(rawTrimmed)) {
      setFetchErrorMsg(
        "Invalid identity number. Only 12 numeric digits (with optional spaces or hyphens) are allowed."
      );
      return;
    }

    const digits = rawTrimmed.replace(/[\s-]/g, "");
    if (digits.length !== 12) {
      setFetchErrorMsg(
        "Identity number must contain exactly 12 digits (e.g., 4827 1936 5020)."
      );
      return;
    }

    setFetchingDetails(true);
    try {
      const resp = await fetch("/api/aadhaar/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ demo_aadhaar_id: digits }),
      });
      const data = await resp.json().catch(() => null);

      if (!resp.ok || !data?.ok) {
        setVerifiedRecord(null);
        setVerificationToken(null);
        setFetchErrorMsg(
          data?.error ||
            (resp.status === 404
              ? "No matching demo identity record found. Please check the number and try again."
              : "Database error while fetching demo identity details. Please try again.")
        );
        return;
      }

      const rec = data.record as SimulatedAadhaarRecord;
      setVerifiedRecord(rec);
      setVerificationToken(data.verification_token as string);
      setFetchSuccessMsg(data.message || "Simulated Aadhaar verification successful.");

      // Auto-populate phone number if returned by the dataset
      if (rec.phone_number) {
        const phoneDigits = String(rec.phone_number).replace(/[^0-9]/g, "");
        const tenDigit = phoneDigits.length >= 10 ? phoneDigits.slice(-10) : phoneDigits;
        if (tenDigit) {
          setForm((prev) => ({ ...prev, mobile_number: tenDigit }));
          setFieldErrors((prev) => ({ ...prev, mobile_number: "" }));
        }
      }
    } catch {
      setVerifiedRecord(null);
      setVerificationToken(null);
      setFetchErrorMsg(
        "Network error while connecting to verification service. Please check your connection and try again."
      );
    } finally {
      setFetchingDetails(false);
    }
  };

  const handleResetVerification = () => {
    setVerifiedRecord(null);
    setVerificationToken(null);
    setFetchSuccessMsg(null);
    setFetchErrorMsg(null);
    setError(null);
    setFieldErrors({});
  };

  const handleChange = (
    e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>
  ) => {
    setForm({ ...form, [e.target.name]: e.target.value });
    if (fieldErrors[e.target.name]) {
      setFieldErrors({ ...fieldErrors, [e.target.name]: "" });
    }
  };

  const validate = () => {
    const errs: { [key: string]: string } = {};

    if (!verifiedRecord || !verificationToken) {
      setError("Please verify your Demo Aadhaar Identifier using Fetch Details first.");
      return false;
    }

    if (!form.email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) {
      errs.email = "Please enter a valid email address";
    }

    if (!/^[6-9]\d{9}$/.test(form.mobile_number.trim())) {
      errs.mobile_number = "Enter valid 10-digit Indian mobile number (starts with 6-9)";
    }

    if (form.password.length < 8) {
      errs.password = "Password must be at least 8 characters long";
    }

    if (form.confirm_password !== form.password) {
      errs.confirm_password = "Passwords do not match";
    }

    setFieldErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (loading || receipt) return;
    if (!validate()) return;

    setLoading(true);
    try {
      const resp = await fetch("/api/auth/register-patient", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          verification_token: verificationToken,
          email: form.email.trim().toLowerCase(),
          mobile_number: form.mobile_number.trim(),
          password: form.password,
          confirm_password: form.confirm_password,
          blood_group: form.blood_group,
          emergency_contact_name: form.emergency_contact_name,
          emergency_contact_relation: form.emergency_contact_relation,
          emergency_contact_number: form.emergency_contact_number,
        }),
      });

      const data = await resp.json();
      if (!resp.ok || !data.ok) {
        throw new Error(data?.error || "Failed to complete registration.");
      }

      const newReceipt: RegistrationReceipt = {
        medi_relay_id: data.medi_relay_id,
        full_name: data.full_name,
        masked_aadhaar: data.masked_aadhaar,
        internal_patient_ref: data.internal_patient_ref,
      };

      try {
        sessionStorage.setItem(CONFIRMATION_STORAGE_KEY, JSON.stringify(newReceipt));
      } catch {
        // ignore storage errors
      }
      setReceipt(newReceipt);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to register. Please check your details.");
    } finally {
      setLoading(false);
    }
  };

  const handleStartNewRegistration = () => {
    try {
      sessionStorage.removeItem(CONFIRMATION_STORAGE_KEY);
    } catch {
      // ignore
    }
    setReceipt(null);
    setDemoAadhaar("");
    handleResetVerification();
    setForm({
      email: "",
      mobile_number: "",
      password: "",
      confirm_password: "",
      blood_group: "O+",
      emergency_contact_name: "",
      emergency_contact_relation: "Family",
      emergency_contact_number: "",
    });
  };

  if (receipt) {
    return (
      <div className="min-h-screen w-full bg-light-surface-container-low flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-light-surface rounded-2xl p-8 border border-success/30 shadow-md text-center flex flex-col items-center">
          <div className="w-16 h-16 rounded-2xl bg-success text-white flex items-center justify-center mb-4 shadow-sm">
            <CheckCircle2 className="w-10 h-10" />
          </div>
          <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-success bg-success-container px-3 py-1 rounded-full mb-2">
            <ShieldCheck className="w-3.5 h-3.5" />
            Simulated Aadhaar Verified
          </span>
          <h1 className="font-headline text-xl font-bold text-light-on-surface">
            Registration Complete!
          </h1>
          <p className="text-xs text-light-on-surface-variant mt-2">
            Welcome, <strong className="text-light-on-surface">{receipt.full_name}</strong>. Your unique backend-generated MediRelay ID is:
          </p>
          <div
            data-testid="generated-medi-relay-id"
            className="my-4 px-6 py-3 rounded-xl bg-success-container/40 border-2 border-success font-mono text-2xl font-bold text-success-700"
          >
            {receipt.medi_relay_id}
          </div>
          <div className="w-full rounded-xl bg-light-surface-container-low border border-light-outline/60 p-3 text-[11px] text-light-on-surface-variant space-y-1 mb-5 text-left">
            <div className="flex justify-between">
              <span>Demo Identifier:</span>
              <span className="font-mono font-semibold text-light-on-surface">{receipt.masked_aadhaar}</span>
            </div>
            <div className="flex justify-between">
              <span>Verification Ref:</span>
              <span className="font-mono font-semibold text-light-on-surface">{receipt.internal_patient_ref}</span>
            </div>
          </div>
          <p className="text-xs text-light-on-surface-variant max-w-xs mb-5">
            Keep this MediRelay ID safe. You can sign in using <strong>{receipt.medi_relay_id}</strong> or your email and password.
          </p>
          <Link
            href={`/login/patient?mri=${encodeURIComponent(receipt.medi_relay_id)}`}
            onClick={() => {
              try {
                sessionStorage.removeItem(CONFIRMATION_STORAGE_KEY);
              } catch {
                // ignore
              }
            }}
            className="btn-primary w-full text-xs py-2.5"
          >
            Proceed to Login
          </Link>
          <button
            type="button"
            onClick={handleStartNewRegistration}
            className="mt-3 text-xs font-semibold text-light-on-surface-variant hover:text-primary transition"
          >
            Register Another Demo Patient
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen w-full bg-light-surface-container-low py-8 px-4 sm:px-6">
      <div className="max-w-2xl mx-auto">
        <div className="flex items-center justify-between mb-5">
          <Link
            href="/login/patient"
            className="inline-flex items-center gap-2 text-xs font-semibold text-light-on-surface-variant hover:text-primary transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to Login</span>
          </Link>
          <MediRelayLogo variant="icon" size="sm" />
        </div>

        {/* Visible Academic Demo Mode Notice */}
        <div
          role="note"
          className="mb-4 p-3.5 rounded-2xl bg-primary-container/70 border border-primary/25 text-on-primary-container flex items-start gap-2.5 text-xs shadow-xs"
        >
          <Info className="w-4 h-4 text-primary shrink-0 mt-0.5" />
          <p className="font-medium leading-relaxed">
            <strong>Demo Mode:</strong> Aadhaar verification is simulated using synthetic data. No connection to UIDAI or government databases.
          </p>
        </div>

        <div className="bg-light-surface rounded-2xl border border-light-outline/70 shadow-sm p-6 sm:p-8">
          <div className="flex items-center gap-3 mb-5 pb-4 border-b border-light-outline/40">
            <div className="w-11 h-11 rounded-xl bg-primary-container text-primary flex items-center justify-center shrink-0">
              <UserPlus className="w-5 h-5" />
            </div>
            <div>
              <h1 className="font-headline text-lg font-bold text-light-on-surface">
                Patient Registration (Simulated Aadhaar e-KYC)
              </h1>
              <p className="text-xs text-light-on-surface-variant">
                Verify your synthetic demo identity to auto-populate details and generate your MediRelay ID
              </p>
            </div>
          </div>

          {/* 6-Step Progress Bar */}
          <div className="mb-6 grid grid-cols-3 sm:grid-cols-6 gap-1.5">
            {STEPS.map((s) => {
              const completed = currentStep > s.num;
              const active = currentStep === s.num;
              return (
                <div
                  key={s.num}
                  className={`rounded-xl px-2 py-1.5 text-center border text-[10px] font-semibold transition ${
                    completed
                      ? "bg-success-container/50 border-success/30 text-success-700"
                      : active
                      ? "bg-primary-container border-primary/30 text-primary"
                      : "bg-light-surface-container-low border-light-outline/40 text-light-on-surface-variant"
                  }`}
                >
                  <span className="block font-mono font-bold">Step {s.num}</span>
                  <span className="block truncate">{s.label}</span>
                </div>
              );
            })}
          </div>

          {error && (
            <div
              role="alert"
              className="mb-5 p-3.5 rounded-xl bg-error-container/40 border border-error/30 text-error flex items-start gap-2.5 text-xs"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {/* STEP 1 & 2: Demo Aadhaar Input & Fetch Details */}
          <div className="space-y-3.5 pb-6 border-b border-light-outline/40 text-xs">
            <div className="flex items-center justify-between">
              <h2 className="text-[11px] font-bold uppercase tracking-wider text-primary">
                Step 1 &amp; 2. Simulated Aadhaar Verification
              </h2>
              {verifiedRecord && (
                <button
                  type="button"
                  onClick={handleResetVerification}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-primary hover:underline"
                >
                  <RotateCcw className="w-3 h-3" />
                  Change Demo ID
                </button>
              )}
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="demo-aadhaar-input"
                className="font-semibold text-light-on-surface-variant block"
              >
                Aadhaar Number (Synthetic Demo Identifier Only) *
              </label>
              <div className="flex flex-col sm:flex-row gap-2.5">
                <input
                  id="demo-aadhaar-input"
                  name="demo_aadhaar_id"
                  type="text"
                  inputMode="numeric"
                  maxLength={20}
                  disabled={Boolean(verifiedRecord) || fetchingDetails}
                  value={demoAadhaar}
                  onChange={handleAadhaarInputChange}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      if (!verifiedRecord && !fetchingDetails) {
                        handleFetchDetails();
                      }
                    }
                  }}
                  placeholder="4827 1936 5020"
                  className={`flex-1 rounded-xl border bg-light-surface px-3.5 py-2.5 text-sm font-mono font-semibold tracking-wider focus:ring-2 focus:ring-primary/20 focus:outline-none transition disabled:bg-light-surface-container-low disabled:text-light-on-surface-variant ${
                    fetchErrorMsg
                      ? "border-error"
                      : verifiedRecord
                      ? "border-success/60"
                      : "border-light-outline/70 focus:border-primary"
                  }`}
                />
                <button
                  type="button"
                  onClick={handleFetchDetails}
                  disabled={fetchingDetails || Boolean(verifiedRecord)}
                  className="btn-primary text-xs px-5 py-2.5 shrink-0"
                >
                  {fetchingDetails ? (
                    <>
                      <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                      <span>Fetching Details...</span>
                    </>
                  ) : (
                    <>
                      <Search className="w-4 h-4" />
                      <span>Fetch Details</span>
                    </>
                  )}
                </button>
              </div>
              <p className="text-[11px] text-light-on-surface-variant">
                Enter your 12-digit demo identity number (e.g., <code className="font-mono font-semibold">4827 1936 5020</code> or <code className="font-mono font-semibold">482719365020</code>). Do not enter any real Aadhaar number.
              </p>
            </div>

            {fetchSuccessMsg && (
              <div
                role="status"
                className="p-3 rounded-xl bg-success-container/60 border border-success/30 text-success-700 flex items-center gap-2 text-xs font-semibold"
              >
                <CheckCircle2 className="w-4 h-4 shrink-0 text-success" />
                <span>{fetchSuccessMsg}</span>
              </div>
            )}

            {fetchErrorMsg && (
              <div
                role="alert"
                className="p-3 rounded-xl bg-error-container/50 border border-error/30 text-error flex items-center gap-2 text-xs font-semibold"
              >
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{fetchErrorMsg}</span>
              </div>
            )}
          </div>

          <form onSubmit={handleSubmit} className="space-y-6 pt-5 text-xs">
            {/* STEP 3: Automatically Fetched Patient Details (Read-Only) */}
            <div className="space-y-3.5">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <h2 className="text-[11px] font-bold uppercase tracking-wider text-primary">
                  Step 3. Automatically Fetched Patient Details
                </h2>
                {verifiedRecord && (
                  <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-success-700 bg-success-container px-2.5 py-0.5 rounded-full border border-success/25">
                    <Lock className="w-3 h-3" />
                    Verified &amp; Locked
                  </span>
                )}
              </div>

              {!verifiedRecord ? (
                <div className="rounded-xl border border-dashed border-light-outline bg-light-surface-container-low/70 p-5 text-center text-light-on-surface-variant">
                  <ShieldCheck className="w-6 h-6 mx-auto mb-1.5 text-primary/60" />
                  <p className="font-medium">
                    Enter your Demo Aadhaar Identifier above and click <strong>Fetch Details</strong> to auto-populate your verified demographic profile.
                  </p>
                </div>
              ) : (
                <div
                  data-testid="fetched-patient-details"
                  className="rounded-xl border border-success/30 bg-light-surface-container-low/60 p-4 space-y-3.5"
                >
                  <div className="flex items-center justify-between text-[11px] pb-2 border-b border-light-outline/40">
                    <span className="text-light-on-surface-variant font-medium">
                      Demo ID: <strong className="font-mono text-light-on-surface">{verifiedRecord.masked_aadhaar}</strong>
                    </span>
                    <span className="text-light-on-surface-variant font-medium">
                      Internal Ref: <strong className="font-mono text-primary">{verifiedRecord.internal_patient_ref}</strong>
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div className="space-y-1 sm:col-span-2">
                      <label className="font-semibold text-light-on-surface-variant">Full Name (Verified)</label>
                      <input
                        type="text"
                        name="full_name"
                        readOnly
                        value={verifiedRecord.full_name}
                        className="w-full rounded-xl border border-light-outline/60 bg-light-surface-container/60 px-3 py-2 text-xs font-semibold text-light-on-surface cursor-not-allowed focus:outline-none"
                      />
                    </div>

                    <div className="space-y-1">
                      <label className="font-semibold text-light-on-surface-variant">Date of Birth (Verified)</label>
                      <input
                        type="text"
                        name="date_of_birth"
                        readOnly
                        value={verifiedRecord.date_of_birth}
                        className="w-full rounded-xl border border-light-outline/60 bg-light-surface-container/60 px-3 py-2 text-xs font-semibold text-light-on-surface cursor-not-allowed focus:outline-none"
                      />
                    </div>

                    <div className="space-y-1">
                      <label className="font-semibold text-light-on-surface-variant">Gender (Verified)</label>
                      <input
                        type="text"
                        name="gender"
                        readOnly
                        value={verifiedRecord.gender}
                        className="w-full rounded-xl border border-light-outline/60 bg-light-surface-container/60 px-3 py-2 text-xs font-semibold text-light-on-surface cursor-not-allowed focus:outline-none"
                      />
                    </div>

                    <div className="space-y-1 sm:col-span-2">
                      <label className="font-semibold text-light-on-surface-variant">Demo Address (Verified)</label>
                      <input
                        type="text"
                        name="address"
                        readOnly
                        value={verifiedRecord.address}
                        className="w-full rounded-xl border border-light-outline/60 bg-light-surface-container/60 px-3 py-2 text-xs font-semibold text-light-on-surface cursor-not-allowed focus:outline-none"
                      />
                    </div>

                    {verifiedRecord.phone_number && (
                      <div className="space-y-1 sm:col-span-2">
                        <label className="font-semibold text-light-on-surface-variant">Phone Number (Verified)</label>
                        <input
                          type="text"
                          name="verified_phone"
                          readOnly
                          value={verifiedRecord.phone_number}
                          className="w-full rounded-xl border border-light-outline/60 bg-light-surface-container/60 px-3 py-2 text-xs font-semibold text-light-on-surface cursor-not-allowed focus:outline-none"
                        />
                      </div>
                    )}

                    {verifiedRecord.state && (
                      <div className="space-y-1">
                        <label className="font-semibold text-light-on-surface-variant">State / UT (Verified)</label>
                        <input
                          type="text"
                          name="state"
                          readOnly
                          value={verifiedRecord.state}
                          className="w-full rounded-xl border border-light-outline/60 bg-light-surface-container/60 px-3 py-2 text-xs font-semibold text-light-on-surface cursor-not-allowed focus:outline-none"
                        />
                      </div>
                    )}

                    {verifiedRecord.city && (
                      <div className="space-y-1">
                        <label className="font-semibold text-light-on-surface-variant">District / City &amp; PIN (Verified)</label>
                        <input
                          type="text"
                          name="city_pin"
                          readOnly
                          value={
                            verifiedRecord.pin_code
                              ? `${verifiedRecord.city} - ${verifiedRecord.pin_code}`
                              : verifiedRecord.city
                          }
                          className="w-full rounded-xl border border-light-outline/60 bg-light-surface-container/60 px-3 py-2 text-xs font-semibold text-light-on-surface cursor-not-allowed focus:outline-none"
                        />
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* STEP 4: Account Credentials & Contact Details */}
            <fieldset
              disabled={!verifiedRecord || loading}
              className="space-y-3.5 pt-4 border-t border-light-outline/40 disabled:opacity-50"
            >
              <h2 className="text-[11px] font-bold uppercase tracking-wider text-primary">
                Step 4. Contact Information &amp; Create Password
              </h2>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="space-y-1">
                  <label className="font-semibold text-light-on-surface-variant">Email Address *</label>
                  <input
                    type="email"
                    name="email"
                    required
                    value={form.email}
                    onChange={handleChange}
                    placeholder="rohan@example.com"
                    className={`w-full rounded-xl border bg-light-surface px-3 py-2 text-xs font-medium focus:ring-2 focus:ring-primary/20 focus:outline-none transition ${
                      fieldErrors.email ? "border-error" : "border-light-outline/70 focus:border-primary"
                    }`}
                  />
                  {fieldErrors.email && (
                    <p className="text-[11px] text-error font-medium">{fieldErrors.email}</p>
                  )}
                </div>

                <div className="space-y-1">
                  <label className="font-semibold text-light-on-surface-variant">
                    Mobile Number (10 Digits) *
                  </label>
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
                  {fieldErrors.mobile_number && (
                    <p className="text-[11px] text-error font-medium">{fieldErrors.mobile_number}</p>
                  )}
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
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 pt-1">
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
                  {fieldErrors.password && (
                    <p className="text-[11px] text-error font-medium">{fieldErrors.password}</p>
                  )}
                </div>

                <div className="space-y-1">
                  <label className="font-semibold text-light-on-surface-variant">
                    Confirm Password *
                  </label>
                  <input
                    type="password"
                    name="confirm_password"
                    required
                    value={form.confirm_password}
                    onChange={handleChange}
                    placeholder="Re-enter password"
                    className={`w-full rounded-xl border bg-light-surface px-3 py-2 text-xs font-medium focus:ring-2 focus:ring-primary/20 focus:outline-none transition ${
                      fieldErrors.confirm_password
                        ? "border-error"
                        : "border-light-outline/70 focus:border-primary"
                    }`}
                  />
                  {fieldErrors.confirm_password && (
                    <p className="text-[11px] text-error font-medium">
                      {fieldErrors.confirm_password}
                    </p>
                  )}
                </div>
              </div>
              <PasswordStrengthMeter password={form.password} />

              {/* Optional Emergency Contact */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 pt-2">
                <div className="space-y-1">
                  <label className="font-semibold text-light-on-surface-variant">
                    Emergency Contact Name (Optional)
                  </label>
                  <input
                    type="text"
                    name="emergency_contact_name"
                    value={form.emergency_contact_name}
                    onChange={handleChange}
                    placeholder="e.g. Priya Deshmukh"
                    className="w-full rounded-xl border border-light-outline/70 bg-light-surface px-3 py-2 text-xs font-medium focus:border-primary focus:ring-2 focus:ring-primary/20 focus:outline-none transition"
                  />
                </div>

                <div className="space-y-1">
                  <label className="font-semibold text-light-on-surface-variant">
                    Emergency Phone (Optional)
                  </label>
                  <input
                    type="tel"
                    name="emergency_contact_number"
                    maxLength={10}
                    value={form.emergency_contact_number}
                    onChange={handleChange}
                    placeholder="9876543210"
                    className="w-full rounded-xl border border-light-outline/70 bg-light-surface px-3 py-2 text-xs font-medium focus:border-primary focus:ring-2 focus:ring-primary/20 focus:outline-none transition"
                  />
                </div>
              </div>
            </fieldset>

            {/* STEP 5 & 6: Generate MediRelay ID & Complete Registration */}
            <button
              type="submit"
              disabled={!verifiedRecord || loading}
              className="btn-primary w-full text-xs py-3 mt-2 flex items-center justify-center gap-2 shadow-sm"
            >
              {loading ? (
                <>
                  <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                  <span>Generating MediRelay ID &amp; Creating Account...</span>
                </>
              ) : (
                <>
                  <Sparkles className="w-4 h-4" />
                  <span>Generate MediRelay ID &amp; Complete Registration</span>
                </>
              )}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
