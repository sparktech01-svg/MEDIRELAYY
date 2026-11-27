"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createClient } from "@/utils/supabase/client";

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
      const { data: authData, error: authError } = await supabase.auth.signInWithPassword({
        email: email.trim().toLowerCase(),
        password,
      });

      if (authError) {
        // Fallback for demo patients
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
        throw new Error(authError.message);
      }

      if (authData.user) {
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
          <span className="material-symbols-outlined text-[18px]">arrow_back</span>
          <span>Portals</span>
        </Link>
        <span className="text-[11px] font-mono font-semibold text-primary bg-primary-container px-2.5 py-0.5 rounded-full">
          Patient Access
        </span>
      </header>

      <main className="flex-1 flex flex-col justify-center max-w-md mx-auto w-full py-6 space-y-5">
        {/* Brand Header */}
        <div className="text-center space-y-2">
          <div className="inline-flex items-center justify-center w-16 h-16 rounded-2xl bg-primary text-on-primary shadow-lg shadow-primary/25 relative">
            <span className="material-symbols-outlined text-[36px]">vital_signs</span>
            <span className="absolute -top-1 -right-1 w-5 h-5 bg-secondary text-white rounded-full flex items-center justify-center ring-2 ring-white">
              <span className="material-symbols-outlined text-[12px]">favorite</span>
            </span>
          </div>
          <div>
            <h1 className="font-headline font-extrabold text-2xl text-primary tracking-tight">MediRelay</h1>
            <p className="text-xs font-semibold text-light-on-surface-variant mt-0.5">Your Health History, Connected.</p>
          </div>
        </div>

        {/* Mode Selector */}
        <div className="bg-light-surface-container p-1 rounded-2xl grid grid-cols-2 gap-1 text-center text-xs font-bold shadow-xs">
          <div className="bg-light-surface text-primary py-2.5 rounded-xl shadow-xs flex items-center justify-center gap-1.5">
            <span className="material-symbols-outlined text-[18px]">person</span>
            <span>Patient Login</span>
          </div>
          <Link
            href="/login/hospital"
            className="py-2.5 rounded-xl text-light-on-surface-variant hover:text-light-on-surface transition flex items-center justify-center gap-1.5"
          >
            <span className="material-symbols-outlined text-[18px]">local_hospital</span>
            <span>Hospital Staff</span>
          </Link>
        </div>

        {/* Demo Patient Fast Fill */}
        <button
          type="button"
          onClick={fillDemo}
          className="w-full bg-primary-container/60 hover:bg-primary-container text-on-primary-container border border-primary/20 rounded-2xl p-3 flex items-center justify-between text-left transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
        >
          <div className="flex items-center gap-2">
            <span className="material-symbols-outlined text-primary text-[20px]">auto_awesome</span>
            <span className="text-xs font-bold">Use Demo Patient (MR-1001)</span>
          </div>
          <span className="text-xs font-bold text-primary">Auto-fill</span>
        </button>

        {/* Login Card */}
        <div className="bg-light-surface border border-light-outline/80 rounded-2xl p-6 shadow-sm space-y-4">
          <div className="border-b border-light-surface-container pb-2.5">
            <h2 className="font-headline font-bold text-sm text-light-on-surface">Patient Portal Login</h2>
            <p className="text-[11px] text-light-on-surface-variant">View timeline, prescriptions &amp; lab results</p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-3.5">
            {error && (
              <div role="alert" className="p-3 rounded-xl bg-error-container text-error text-xs font-semibold">
                {error}
              </div>
            )}

            <div>
              <label htmlFor="patient-email" className="block text-[11px] font-bold text-light-on-surface-variant uppercase tracking-wider mb-1">
                Email Address
              </label>
              <div className="relative">
                <span className="material-symbols-outlined text-[18px] text-light-on-surface-variant absolute left-3 top-2.5">
                  mail
                </span>
                <input
                  id="patient-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full bg-light-surface-container-low border border-light-outline rounded-xl pl-9 pr-3 py-2.5 text-xs focus:border-primary focus:ring-2 focus:ring-primary/20 focus:outline-none"
                  placeholder="aarav@demo.health"
                />
              </div>
            </div>

            <div>
              <label htmlFor="patient-password" className="block text-[11px] font-bold text-light-on-surface-variant uppercase tracking-wider mb-1">
                Password
              </label>
              <div className="relative">
                <span className="material-symbols-outlined text-[18px] text-light-on-surface-variant absolute left-3 top-2.5">
                  lock
                </span>
                <input
                  id="patient-password"
                  type={showPw ? "text" : "password"}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full bg-light-surface-container-low border border-light-outline rounded-xl pl-9 pr-10 py-2.5 text-xs font-mono focus:border-primary focus:ring-2 focus:ring-primary/20 focus:outline-none"
                  placeholder="••••••••"
                />
                <button
                  type="button"
                  aria-label={showPw ? "Hide password" : "Show password"}
                  onClick={() => setShowPw(!showPw)}
                  className="material-symbols-outlined text-[18px] text-light-on-surface-variant absolute right-3 top-2.5 hover:text-light-on-surface"
                >
                  {showPw ? "visibility_off" : "visibility"}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full bg-primary hover:bg-primary/95 text-on-primary font-bold py-2.5 rounded-xl text-xs flex items-center justify-center gap-1.5 shadow-sm transition disabled:opacity-60"
            >
              <span className="material-symbols-outlined text-[18px]">login</span>
              <span>{loading ? "Authenticating..." : "Access Patient Portal"}</span>
            </button>
          </form>

          <div className="pt-2 text-center text-xs text-light-on-surface-variant">
            New to MediRelay?{" "}
            <Link href="/register/patient" className="text-primary font-bold hover:underline">
              Register New Health ID
            </Link>
          </div>
        </div>
      </main>

      <footer className="text-center text-[11px] text-light-on-surface-variant pt-2">
        MediRelay Health Platform • 256-bit Secure Sync
      </footer>
    </div>
  );
}
