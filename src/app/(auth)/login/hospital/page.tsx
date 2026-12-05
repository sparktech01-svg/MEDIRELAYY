"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createClient } from "@/utils/supabase/client";
import { MediRelayLogo } from "@/components/brand/MediRelayLogo";
import { MaleAndFemaleDoctorsIllustration } from "@/components/illustrations/DoctorIllustrations";
import { User, Building2, Stethoscope, ShieldCheck, ArrowLeft } from "lucide-react";

export default function HospitalLoginPage() {
  const router = useRouter();
  const supabase = createClient();

  const [showLoginForm, setShowLoginForm] = useState(false);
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

  if (!showLoginForm) {
    return (
      <div className="min-h-screen w-full bg-gradient-to-b from-[#FFFFFF] via-[#F5F9FE] to-[#EAF3FC] text-[#172B45] font-body flex flex-col justify-between p-6 sm:p-8">
        <header className="w-full max-w-md mx-auto flex items-center justify-between">
          <Link
            href="/?view=welcome"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#64748B] hover:text-[#2878C8] transition"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Portals</span>
          </Link>
          <span className="text-[11px] font-mono font-semibold text-[#173B67] bg-[#EAF3FC] px-2.5 py-0.5 rounded-full border border-[#DCE7F2]">
            Clinical Workspace
          </span>
        </header>

        <main className="flex-1 flex flex-col items-center justify-center max-w-md mx-auto w-full py-6 text-center space-y-6">
          <MediRelayLogo variant="full" size="lg" subtitle="Clinical Workspace" />

          <MaleAndFemaleDoctorsIllustration className="w-72 h-48 mx-auto" />

          <p className="text-sm font-medium text-[#64748B] max-w-xs leading-relaxed">
            Access unified patient histories and generate AI-powered handoff reports.
          </p>

          <div className="w-full space-y-3 pt-2">
            <button
              type="button"
              onClick={() => setShowLoginForm(true)}
              className="w-full bg-[#173B67] hover:bg-[#2878C8] text-white font-bold py-3.5 rounded-2xl text-sm shadow-md transition"
            >
              Provider Login
            </button>
            <Link
              href="/register/hospital"
              className="block w-full bg-[#FFFFFF] hover:bg-[#EAF3FC] text-[#173B67] border border-[#DCE7F2] font-bold py-3 rounded-2xl text-xs shadow-xs transition"
            >
              Register New Hospital &amp; Connect HMS
            </Link>
            <Link
              href="/login/patient"
              className="block text-xs font-semibold text-[#64748B] hover:text-[#2878C8] transition"
            >
              Switch to Patient Portal
            </Link>
          </div>
        </main>

        <footer className="text-center text-[11px] text-[#64748B] flex items-center justify-center gap-1.5">
          <ShieldCheck className="w-3.5 h-3.5 text-[#2878C8]" />
          <span>MediRelay Clinical Network • Connected Care</span>
        </footer>
      </div>
    );
  }

  return (
    <div className="min-h-screen w-full bg-gradient-to-b from-[#FFFFFF] via-[#F5F9FE] to-[#EAF3FC] text-[#172B45] font-body flex flex-col justify-between p-5 sm:p-8">
      <header className="w-full max-w-md mx-auto flex items-center justify-between">
        <button
          type="button"
          onClick={() => setShowLoginForm(false)}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#64748B] hover:text-[#2878C8] transition"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Workspace</span>
        </button>
        <span className="text-[11px] font-mono font-semibold text-[#173B67] bg-[#EAF3FC] px-2.5 py-0.5 rounded-full border border-[#DCE7F2]">
          Healthcare Provider
        </span>
      </header>

      <main className="flex-1 flex flex-col justify-center max-w-md mx-auto w-full py-6 space-y-5">
        <div className="text-center flex flex-col items-center">
          <MediRelayLogo variant="full" size="md" subtitle="Clinical Workspace" />
          <p className="text-xs font-medium text-[#64748B] mt-2 max-w-[280px]">
            Access unified patient histories and generate AI-powered handoff reports.
          </p>
        </div>

        {/* Mode Selector */}
        <div className="bg-[#EAF3FC] p-1 rounded-2xl grid grid-cols-2 gap-1 text-center text-xs font-bold border border-[#DCE7F2]">
          <Link
            href="/login/patient"
            className="py-2.5 rounded-xl text-[#64748B] hover:text-[#172B45] transition flex items-center justify-center gap-1.5"
          >
            <User className="w-4 h-4" />
            <span>Patient Login</span>
          </Link>
          <div className="bg-[#FFFFFF] text-[#173B67] py-2.5 rounded-xl shadow-xs flex items-center justify-center gap-1.5">
            <Building2 className="w-4 h-4 text-[#2878C8]" />
            <span>Provider Staff</span>
          </div>
        </div>

        {/* Quick Demo ID selection */}
        <div className="space-y-1.5">
          <span className="text-[11px] font-bold text-[#64748B] uppercase tracking-wider block">
            Select Demo Organization
          </span>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => fillDemo("HOSP-001")}
              className={`p-2.5 rounded-xl text-left border transition ${
                hospitalId === "HOSP-001"
                  ? "border-[#2878C8] bg-[#EAF3FC] text-[#173B67]"
                  : "border-[#DCE7F2] bg-[#FFFFFF] text-[#172B45] hover:border-[#2878C8]/50"
              }`}
            >
              <span className="font-bold text-xs block">City Care Hospital</span>
              <span className="text-[10px] font-mono text-[#64748B]">HOSP-001</span>
            </button>
            <button
              type="button"
              onClick={() => fillDemo("HOSP-002")}
              className={`p-2.5 rounded-xl text-left border transition ${
                hospitalId === "HOSP-002"
                  ? "border-[#2878C8] bg-[#EAF3FC] text-[#173B67]"
                  : "border-[#DCE7F2] bg-[#FFFFFF] text-[#172B45] hover:border-[#2878C8]/50"
              }`}
            >
              <span className="font-bold text-xs block">Metro Medical</span>
              <span className="text-[10px] font-mono text-[#64748B]">HOSP-002</span>
            </button>
          </div>
        </div>

        {/* Login Card */}
        <div className="bg-[#FFFFFF] border border-[#DCE7F2] rounded-2xl p-6 shadow-sm space-y-4">
          <div className="border-b border-[#DCE7F2] pb-2.5 flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[#EAF3FC] text-[#2878C8] flex items-center justify-center">
              <Stethoscope className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-headline font-bold text-sm text-[#172B45]">Provider Login</h2>
              <p className="text-[11px] text-[#64748B]">Enter your Hospital / Organization ID</p>
            </div>
          </div>

          <form onSubmit={handleSubmit} className="space-y-3.5">
            {error && (
              <div role="alert" className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold">
                {error}
              </div>
            )}

            <div>
              <label htmlFor="hospital-id" className="block text-[11px] font-bold text-[#64748B] uppercase tracking-wider mb-1">
                Hospital / Organization ID
              </label>
              <div className="relative">
                <span className="material-symbols-outlined text-[18px] text-[#64748B] absolute left-3 top-2.5">
                  badge
                </span>
                <input
                  id="hospital-id"
                  type="text"
                  required
                  value={hospitalId}
                  onChange={(e) => setHospitalId(e.target.value.toUpperCase())}
                  className="w-full bg-[#F5F9FE] border border-[#DCE7F2] rounded-xl pl-9 pr-3 py-2.5 text-xs font-mono font-bold uppercase text-[#172B45] focus:border-[#2878C8] focus:ring-2 focus:ring-[#2878C8]/20 focus:outline-none"
                  placeholder="HOSP-001"
                />
              </div>
            </div>

            <div>
              <label htmlFor="hospital-password" className="block text-[11px] font-bold text-[#64748B] uppercase tracking-wider mb-1">
                Password
              </label>
              <div className="relative">
                <span className="material-symbols-outlined text-[18px] text-[#64748B] absolute left-3 top-2.5">
                  lock
                </span>
                <input
                  id="hospital-password"
                  type={showPw ? "text" : "password"}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full bg-[#F5F9FE] border border-[#DCE7F2] rounded-xl pl-9 pr-10 py-2.5 text-xs font-mono text-[#172B45] focus:border-[#2878C8] focus:ring-2 focus:ring-[#2878C8]/20 focus:outline-none"
                  placeholder="••••••••"
                />
                <button
                  type="button"
                  aria-label={showPw ? "Hide password" : "Show password"}
                  onClick={() => setShowPw(!showPw)}
                  className="material-symbols-outlined text-[18px] text-[#64748B] absolute right-3 top-2.5 hover:text-[#172B45]"
                >
                  {showPw ? "visibility_off" : "visibility"}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full bg-[#2878C8] hover:bg-[#173B67] text-white font-bold py-3 rounded-xl text-xs flex items-center justify-center gap-1.5 shadow-sm transition disabled:opacity-60"
            >
              <span className="material-symbols-outlined text-[18px]">login</span>
              <span>{loading ? "Logging in..." : "Login"}</span>
            </button>
          </form>

          <div className="pt-3 border-t border-[#DCE7F2] text-center">
            <p className="text-xs text-[#64748B]">
              New hospital or clinic?{" "}
              <Link href="/register/hospital" className="text-[#2878C8] font-bold hover:underline">
                Register &amp; Connect HMS API
              </Link>
            </p>
          </div>
        </div>
      </main>

      <footer className="text-center text-[11px] text-[#64748B] pt-2 flex items-center justify-center gap-1.5">
        <ShieldCheck className="w-3.5 h-3.5 text-[#2878C8]" />
        <span>MediRelay Clinical Network • Connected Care</span>
      </footer>
    </div>
  );
}
