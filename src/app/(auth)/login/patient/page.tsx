"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, User, Building2, Sparkles, AlertCircle, Eye, EyeOff, KeyRound, CheckCircle2 } from "lucide-react";
import { MediRelayLogo } from "@/components/brand/MediRelayLogo";
import { Modal } from "@/components/ui";
import { createClient } from "@/utils/supabase/client";

export default function PatientLoginPage() {
  const router = useRouter();
  const supabase = createClient();

  const [identifier, setIdentifier] = useState("aarav@demo.health");
  const [password, setPassword] = useState("Patient@123");
  const [showPw, setShowPw] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [forgotOpen, setForgotOpen] = useState(false);
  const [resetEmail, setResetEmail] = useState("");
  const [resetSending, setResetSending] = useState(false);
  const [resetResult, setResetResult] = useState<{ ok: boolean; message: string } | null>(null);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const mriParam = params.get("mri");
    if (mriParam && mriParam.trim()) {
      setIdentifier(mriParam.trim().toUpperCase());
      setPassword("");
    }
  }, []);

  const fillDemo = () => {
    setIdentifier("aarav@demo.health");
    setPassword("Patient@123");
    setError(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      const resp = await fetch("/api/auth/login-patient", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          identifier: identifier.trim(),
          password,
        }),
      });

      const data = await resp.json();
      if (!resp.ok || !data.ok) {
        throw new Error(data?.error || "Invalid MediRelay ID/email or password");
      }

      const mri = data.medi_relay_id || "MR-1001";
      document.cookie = `medirelay_patient_mri=${mri}; path=/; max-age=86400; SameSite=Lax`;
      localStorage.setItem("medirelay_current_mri", mri);
      router.push("/patient/dashboard");
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to sign in");
    } finally {
      setLoading(false);
    }
  };

  const handlePasswordReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setResetResult(null);
    const clean = resetEmail.trim().toLowerCase();
    if (!clean || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean)) {
      setResetResult({ ok: false, message: "Please enter the registered email address for your account." });
      return;
    }
    setResetSending(true);
    try {
      const { error: resetErr } = await supabase.auth.resetPasswordForEmail(clean);
      if (resetErr) {
        throw new Error(resetErr.message);
      }
      setResetResult({
        ok: true,
        message: "If an account exists for this email, a password reset link has been sent.",
      });
    } catch (err: unknown) {
      setResetResult({
        ok: false,
        message: err instanceof Error ? err.message : "Unable to send password reset email.",
      });
    } finally {
      setResetSending(false);
    }
  };

  return (
    <div className="min-h-screen w-full bg-gradient-to-b from-[#FFFFFF] via-[#F5F9FE] to-[#EAF3FC] text-[#172B45] font-body flex flex-col justify-between p-5 sm:p-8">
      <header className="w-full max-w-md mx-auto flex items-center justify-between">
        <Link
          href="/?view=welcome"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#64748B] hover:text-[#2878C8] transition"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back</span>
        </Link>
        <span className="text-[11px] font-mono font-semibold text-[#173B67] bg-[#EAF3FC] px-2.5 py-0.5 rounded-full border border-[#DCE7F2]">
          Patient Portal
        </span>
      </header>

      <main className="flex-1 flex flex-col justify-center max-w-md mx-auto w-full py-6 space-y-5">
        <div className="text-center flex flex-col items-center">
          <MediRelayLogo variant="full" size="md" />
          <p className="text-xs font-medium text-[#64748B] mt-2">
            Your Complete Medical History, Always With You
          </p>
        </div>

        {/* Portal Switcher */}
        <div className="bg-[#EAF3FC] p-1 rounded-2xl grid grid-cols-2 gap-1 text-center text-xs font-bold border border-[#DCE7F2]">
          <div className="bg-[#FFFFFF] text-[#173B67] py-2.5 rounded-xl shadow-xs flex items-center justify-center gap-1.5">
            <User className="w-4 h-4 text-[#2878C8]" />
            <span>Patient Login</span>
          </div>
          <Link
            href="/login/hospital"
            className="py-2.5 rounded-xl text-[#64748B] hover:text-[#172B45] transition flex items-center justify-center gap-1.5"
          >
            <Building2 className="w-4 h-4" />
            <span>Provider Staff</span>
          </Link>
        </div>

        {/* Fast Fill Demo */}
        <button
          type="button"
          onClick={fillDemo}
          className="w-full bg-[#EAF3FC] hover:bg-[#DCE7F2]/70 text-[#173B67] border border-[#DCE7F2] rounded-2xl p-3 flex items-center justify-between text-left transition"
        >
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-[#2878C8]" />
            <span className="text-xs font-bold">Use Demo Patient (MR-1001)</span>
          </div>
          <span className="text-xs font-bold text-[#2878C8]">Auto-fill</span>
        </button>

        {/* Form Card */}
        <div className="bg-[#FFFFFF] rounded-2xl border border-[#DCE7F2] shadow-sm p-6 space-y-4">
          {error && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 flex items-start gap-2 text-xs">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4 text-xs">
            <div className="space-y-1">
              <label htmlFor="patient-identifier" className="font-semibold text-[#64748B]">
                MediRelay ID (or Email)
              </label>
              <input
                id="patient-identifier"
                type="text"
                required
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                placeholder="MR-2026-0001 or name@example.com"
                className="w-full rounded-xl border border-[#DCE7F2] bg-[#F5F9FE] px-3 py-2.5 text-xs font-medium text-[#172B45] focus:border-[#2878C8] focus:ring-2 focus:ring-[#2878C8]/20 focus:outline-none transition"
              />
            </div>

            <div className="space-y-1">
              <div className="flex items-center justify-between">
                <label htmlFor="patient-password" className="font-semibold text-[#64748B]">
                  Password
                </label>
                <button
                  type="button"
                  onClick={() => {
                    setForgotOpen(true);
                    setResetResult(null);
                  }}
                  className="text-[11px] font-semibold text-[#2878C8] hover:text-[#173B67] hover:underline"
                >
                  Forgot password?
                </button>
              </div>
              <div className="relative">
                <input
                  id="patient-password"
                  type={showPw ? "text" : "password"}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full rounded-xl border border-[#DCE7F2] bg-[#F5F9FE] px-3 py-2.5 text-xs font-medium text-[#172B45] focus:border-[#2878C8] focus:ring-2 focus:ring-[#2878C8]/20 focus:outline-none transition pr-9"
                />
                <button
                  type="button"
                  aria-label={showPw ? "Hide password" : "Show password"}
                  onClick={() => setShowPw(!showPw)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#64748B] hover:text-[#172B45] p-1"
                >
                  {showPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full bg-[#2878C8] hover:bg-[#173B67] text-white font-bold rounded-xl text-xs py-3 flex items-center justify-center gap-2 shadow-sm transition disabled:opacity-60"
            >
              {loading ? (
                <>
                  <div className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                  <span>Logging in...</span>
                </>
              ) : (
                <span>Login</span>
              )}
            </button>
          </form>

          <div className="pt-3 border-t border-[#DCE7F2] text-center">
            <p className="text-xs text-[#64748B]">
              New patient?{" "}
              <Link href="/register/patient" className="text-[#2878C8] hover:text-[#173B67] font-bold hover:underline">
                Register
              </Link>
            </p>
          </div>
        </div>
      </main>

      <footer className="w-full max-w-md mx-auto text-center text-[11px] text-[#64748B]">
        Protected by MediRelay Unified Security &amp; Consent Architecture
      </footer>

      <Modal open={forgotOpen} onClose={() => setForgotOpen(false)} title="Reset Patient Password">
        <form onSubmit={handlePasswordReset} className="space-y-4 text-xs">
          <div className="flex items-start gap-2.5 p-3 rounded-xl bg-[#F5F9FE] border border-[#DCE7F2] text-[#64748B]">
            <KeyRound className="w-4 h-4 text-[#2878C8] shrink-0 mt-0.5" />
            <p>
              Enter the email address linked to your MediRelay ID to receive a password reset link via Supabase Auth.
            </p>
          </div>

          {resetResult && (
            <div
              className={`p-3 rounded-xl border text-xs flex items-start gap-2 ${
                resetResult.ok
                  ? "bg-emerald-50 border-emerald-200 text-emerald-700"
                  : "bg-rose-50 border-rose-200 text-rose-700"
              }`}
            >
              {resetResult.ok ? <CheckCircle2 className="w-4 h-4 shrink-0" /> : <AlertCircle className="w-4 h-4 shrink-0" />}
              <span>{resetResult.message}</span>
            </div>
          )}

          <div className="space-y-1">
            <label className="font-semibold text-[#64748B]">Registered Email Address</label>
            <input
              type="email"
              required
              value={resetEmail}
              onChange={(e) => setResetEmail(e.target.value)}
              placeholder="name@example.com"
              className="w-full rounded-xl border border-[#DCE7F2] bg-[#F5F9FE] px-3 py-2.5 text-xs font-medium text-[#172B45] focus:border-[#2878C8] focus:outline-none"
            />
          </div>

          <button
            type="submit"
            disabled={resetSending}
            className="w-full bg-[#2878C8] hover:bg-[#173B67] text-white font-bold rounded-xl py-2.5 text-xs transition disabled:opacity-60"
          >
            {resetSending ? "Sending Reset Link..." : "Send Password Reset Link"}
          </button>
        </form>
      </Modal>
    </div>
  );
}
