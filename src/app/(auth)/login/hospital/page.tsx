"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createClient } from "@/utils/supabase/client";

export default function HospitalLoginPage() {
  const router = useRouter();
  const supabase = createClient();

  const [hospitalId, setHospitalId] = useState("HOSP-001");
  const [password, setPassword] = useState("Hospital@123");
  const [showPw, setShowPw] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fillDemo = (id: string) => {
    setHospitalId(id);
    setPassword("Hospital@123");
    setError(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      const cleanId = hospitalId.trim().toUpperCase();

      const { data: hospital, error: hospErr } = await supabase
        .from("hospitals")
        .select("*")
        .eq("hospital_id", cleanId)
        .maybeSingle();

      if (hospErr || !hospital) {
        throw new Error("Hospital ID not found in MediRelay registry");
      }

      document.cookie = `medirelay_hospital_id=${cleanId}; path=/; max-age=86400; SameSite=Lax`;
      localStorage.setItem("medirelay_current_hospital", JSON.stringify(hospital));

      router.push("/hospital/dashboard");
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
        <span className="text-[11px] font-mono font-semibold text-accent-700 bg-accent-50 px-2.5 py-0.5 rounded-full border border-accent-200">
          Clinical Staff
        </span>
      </header>

      <main className="flex-1 flex flex-col justify-center max-w-md mx-auto w-full py-6 space-y-5">
        {/* Brand Header */}
        <div className="text-center space-y-2">
          <div className="inline-flex items-center justify-center w-16 h-16 rounded-2xl bg-primary text-on-primary shadow-lg shadow-primary/25 relative">
            <span className="material-symbols-outlined text-[36px]">vital_signs</span>
            <span className="absolute -top-1 -right-1 w-5 h-5 bg-error text-white rounded-full flex items-center justify-center ring-2 ring-white">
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
          <Link
            href="/login/patient"
            className="py-2.5 rounded-xl text-light-on-surface-variant hover:text-light-on-surface transition flex items-center justify-center gap-1.5"
          >
            <span className="material-symbols-outlined text-[18px]">person</span>
            <span>Patient Login</span>
          </Link>
          <div className="bg-light-surface text-primary py-2.5 rounded-xl shadow-xs flex items-center justify-center gap-1.5">
            <span className="material-symbols-outlined text-[18px]">local_hospital</span>
            <span>Hospital Staff</span>
          </div>
        </div>

        {/* Quick Demo ID selection */}
        <div className="space-y-1.5">
          <span className="text-[11px] font-bold text-light-on-surface-variant uppercase tracking-wider block">
            Select Demo Hospital
          </span>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => fillDemo("HOSP-001")}
              className={`p-2.5 rounded-xl text-left border transition ${
                hospitalId === "HOSP-001"
                  ? "border-primary bg-primary-container/40 text-primary"
                  : "border-light-outline bg-light-surface text-light-on-surface hover:border-primary/40"
              }`}
            >
              <span className="font-bold text-xs block">City Care Hospital</span>
              <span className="text-[10px] font-mono opacity-80">HOSP-001</span>
            </button>
            <button
              type="button"
              onClick={() => fillDemo("HOSP-002")}
              className={`p-2.5 rounded-xl text-left border transition ${
                hospitalId === "HOSP-002"
                  ? "border-primary bg-primary-container/40 text-primary"
                  : "border-light-outline bg-light-surface text-light-on-surface hover:border-primary/40"
              }`}
            >
              <span className="font-bold text-xs block">Metro Medical</span>
              <span className="text-[10px] font-mono opacity-80">HOSP-002</span>
            </button>
          </div>
        </div>

        {/* Login Card */}
        <div className="bg-light-surface border border-light-outline/80 rounded-2xl p-6 shadow-sm space-y-4">
          <div className="border-b border-light-surface-container pb-2.5">
            <h2 className="font-headline font-bold text-sm text-light-on-surface">Staff Secure Authentication</h2>
            <p className="text-[11px] text-light-on-surface-variant">Access clinical records and AI tools</p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-3.5">
            {error && (
              <div role="alert" className="p-3 rounded-xl bg-error-container text-error text-xs font-semibold">
                {error}
              </div>
            )}

            <div>
              <label htmlFor="hospital-id" className="block text-[11px] font-bold text-light-on-surface-variant uppercase tracking-wider mb-1">
                Hospital Identifier
              </label>
              <div className="relative">
                <span className="material-symbols-outlined text-[18px] text-light-on-surface-variant absolute left-3 top-2.5">
                  badge
                </span>
                <input
                  id="hospital-id"
                  type="text"
                  required
                  value={hospitalId}
                  onChange={(e) => setHospitalId(e.target.value.toUpperCase())}
                  className="w-full bg-light-surface-container-low border border-light-outline rounded-xl pl-9 pr-3 py-2.5 text-xs font-mono font-bold uppercase focus:border-primary focus:ring-2 focus:ring-primary/20 focus:outline-none"
                  placeholder="HOSP-001"
                />
              </div>
            </div>

            <div>
              <label htmlFor="hospital-password" className="block text-[11px] font-bold text-light-on-surface-variant uppercase tracking-wider mb-1">
                Security Password
              </label>
              <div className="relative">
                <span className="material-symbols-outlined text-[18px] text-light-on-surface-variant absolute left-3 top-2.5">
                  lock
                </span>
                <input
                  id="hospital-password"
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
              <span>{loading ? "Authenticating..." : "Authorize Clinical Portal"}</span>
            </button>
          </form>
        </div>
      </main>

      <footer className="text-center text-[11px] text-light-on-surface-variant pt-2">
        MediRelay Hospital Network • HIPAA Compliant
      </footer>
    </div>
  );
}
