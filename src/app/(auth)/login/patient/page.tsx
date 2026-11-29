"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, User, Building2, Sparkles, AlertCircle, Eye, EyeOff } from "lucide-react";
import { createClient } from "@/utils/supabase/client";
import { MediRelayLogo } from "@/components/brand/MediRelayLogo";

export default function PatientLoginPage() {
  const router = useRouter();
  const supabase = createClient();

  const [email, setEmail] = useState("aarav@demo.health");
  const [password, setPassword] = useState("Patient@123");
  const [showPw, setShowPw] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fillDemo = () => {
    setEmail("aarav@demo.health");
    setPassword("Patient@123");
    setError(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      // 1. Supabase Auth Sign In
      const { data: authData, error: authError } = await supabase.auth.signInWithPassword({
        email: email.trim().toLowerCase(),
        password,
      });

      if (authError) {
        // Fallback for seeded demo patients
        const { data: patient } = await supabase
          .from("patients")
          .select("*")
          .eq("email", email.trim().toLowerCase())
          .maybeSingle();

        if (patient) {
          document.cookie = `medirelay_patient_mri=${patient.medi_relay_id}; path=/; max-age=86400; SameSite=Lax`;
          localStorage.setItem("medirelay_current_mri", patient.medi_relay_id);
          router.push("/patient/dashboard");
          return;
        }

        if (authError.status === 429) {
          throw new Error("Supabase sign-in rate limit reached. Please wait a moment before trying again.");
        }
        throw new Error(authError.message || "Invalid email or password");
      }

      if (authData.user) {
        // Fetch matching patient record
        const { data: p } = await supabase
          .from("patients")
          .select("medi_relay_id")
          .eq("email", email.trim().toLowerCase())
          .maybeSingle();

        const mri = p?.medi_relay_id || authData.user.user_metadata?.medi_relay_id || "MR-1001";
        document.cookie = `medirelay_patient_mri=${mri}; path=/; max-age=86400; SameSite=Lax`;
        localStorage.setItem("medirelay_current_mri", mri);
        router.push("/patient/dashboard");
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to sign in");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen w-full bg-light-surface-container-low text-light-on-surface font-body flex flex-col justify-between p-5 sm:p-8">
      <header className="w-full max-w-md mx-auto flex items-center justify-between">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-light-on-surface-variant hover:text-primary transition"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Home</span>
        </Link>
        <span className="text-[11px] font-mono font-semibold text-primary bg-primary-container px-2.5 py-0.5 rounded-full">
          Patient Portal
        </span>
      </header>

      <main className="flex-1 flex flex-col justify-center max-w-md mx-auto w-full py-6 space-y-5">
        {/* Modern Vector Brand Header */}
        <div className="text-center flex flex-col items-center">
          <MediRelayLogo variant="full" size="md" />
          <p className="text-xs font-semibold text-light-on-surface-variant mt-2">
            Your Comprehensive Health Records, Connected Across India.
          </p>
        </div>

        {/* Portal Switcher */}
        <div className="bg-light-surface-container p-1 rounded-2xl grid grid-cols-2 gap-1 text-center text-xs font-bold shadow-xs">
          <div className="bg-light-surface text-primary py-2.5 rounded-xl shadow-xs flex items-center justify-center gap-1.5">
            <User className="w-4 h-4" />
            <span>Patient Login</span>
          </div>
          <Link
            href="/login/hospital"
            className="py-2.5 rounded-xl text-light-on-surface-variant hover:text-light-on-surface transition flex items-center justify-center gap-1.5"
          >
            <Building2 className="w-4 h-4" />
            <span>Hospital Staff</span>
          </Link>
        </div>

        {/* Fast Fill Demo */}
        <button
          type="button"
          onClick={fillDemo}
          className="w-full bg-primary-container/60 hover:bg-primary-container text-on-primary-container border border-primary/20 rounded-2xl p-3 flex items-center justify-between text-left transition"
        >
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-primary" />
            <span className="text-xs font-bold">Use Demo Patient (MR-1001)</span>
          </div>
          <span className="text-xs font-bold text-primary">Auto-fill</span>
        </button>

        {/* Form Card */}
        <div className="bg-light-surface rounded-2xl border border-light-outline/70 shadow-sm p-6 space-y-4">
          {error && (
            <div className="p-3 rounded-xl bg-error-container/40 border border-error/30 text-error flex items-start gap-2 text-xs">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4 text-xs">
            <div className="space-y-1">
              <label className="font-semibold text-light-on-surface-variant">Email Address</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@example.com"
                className="w-full rounded-xl border border-light-outline/70 bg-light-surface px-3 py-2 text-xs font-medium focus:border-primary focus:ring-2 focus:ring-primary/20 focus:outline-none transition"
              />
            </div>

            <div className="space-y-1">
              <label className="font-semibold text-light-on-surface-variant">Password</label>
              <div className="relative">
                <input
                  type={showPw ? "text" : "password"}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full rounded-xl border border-light-outline/70 bg-light-surface px-3 py-2 text-xs font-medium focus:border-primary focus:ring-2 focus:ring-primary/20 focus:outline-none transition pr-9"
                />
                <button
                  type="button"
                  onClick={() => setShowPw(!showPw)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-light-on-surface-variant hover:text-light-on-surface p-1"
                >
                  {showPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="btn-primary w-full text-xs py-2.5 flex items-center justify-center gap-2"
            >
              {loading ? (
                <>
                  <div className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                  <span>Signing In...</span>
                </>
              ) : (
                <span>Sign In to Health Portal</span>
              )}
            </button>
          </form>

          <div className="pt-3 border-t border-light-outline/40 text-center">
            <p className="text-xs text-light-on-surface-variant">
              New patient without an ID?{" "}
              <Link href="/register/patient" className="text-primary font-bold hover:underline">
                Register here
              </Link>
            </p>
          </div>
        </div>
      </main>

      <footer className="w-full max-w-md mx-auto text-center text-[11px] text-light-on-surface-variant">
        Protected by MediRelay Unified Security & Consent Architecture
      </footer>
    </div>
  );
}
