"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  Building2,
  CheckCircle2,
  AlertCircle,
  Link2,
  Sparkles,
  KeyRound,
  ArrowRight,
} from "lucide-react";
import { MediRelayLogo } from "@/components/brand/MediRelayLogo";
import { StateDistrictPicker } from "@/components/forms/StateDistrictPicker";
import { PasswordStrengthMeter } from "@/components/forms/PasswordStrengthMeter";
import { DEMO_HMS_ENDPOINT_PATH, type DemoHmsConnectorConfig } from "@/lib/data/demo-hms-dataset";

export default function HospitalRegisterPage() {
  const router = useRouter();

  const [form, setForm] = useState({
    name: "",
    email: "",
    phone: "",
    address: "",
    state: "Kerala",
    city: "Ernakulam",
    pin_code: "",
    password: "",
  });

  const [connectHms, setConnectHms] = useState(true);
  const [sourceName, setSourceName] = useState("");
  const [integrationType, setIntegrationType] = useState("REST API Integration");
  const [endpointUrl, setEndpointUrl] = useState("");
  const [apiKey, setApiKey] = useState("");

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [demoConnector, setDemoConnector] = useState<DemoHmsConnectorConfig | null>(null);

  useEffect(() => {
    fetch("/api/demo-hms/config")
      .then((r) => r.json())
      .then((d) => {
        if (d?.ok && d.connector) {
          setDemoConnector(d.connector);
        }
      })
      .catch(() => null);
  }, []);
  const [createdResult, setCreatedResult] = useState<{
    hospital: { hospital_id: string; name: string; city: string; state: string };
    sync_result?: {
      importedPatientsCount: number;
      syncedRecordsCount: number;
      syncedPatientIds: string[];
    } | null;
    integration_warning?: string | null;
  } | null>(null);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setForm((prev) => ({ ...prev, [e.target.name]: e.target.value }));
  };

  const fillDemoHms = async () => {
    const origin = typeof window !== "undefined" ? window.location.origin : "";
    let cfg = demoConnector;
    if (!cfg) {
      const res = await fetch("/api/demo-hms/config").then((r) => r.json()).catch(() => null);
      if (res?.ok && res.connector) {
        cfg = res.connector;
        setDemoConnector(res.connector);
      } else if (res?.error) {
        setError(res.error);
      }
    }
    const endpointPath = cfg?.endpoint_path || DEMO_HMS_ENDPOINT_PATH;
    setConnectHms(true);
    setSourceName(form.name ? `${form.name} HMS` : cfg?.source_name || "Apex Clinical HMS");
    setIntegrationType(cfg?.integration_type || "REST API Integration");
    setEndpointUrl(endpointPath.startsWith("http") ? endpointPath : `${origin}${endpointPath}`);
    setApiKey(cfg?.api_key || "");
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      const resp = await fetch("/api/hospital/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...form,
          connect_hms: connectHms,
          source_name: sourceName || `${form.name} HMS`,
          integration_type: integrationType,
          endpoint_url: endpointUrl,
          api_key: apiKey,
        }),
      });

      const data = await resp.json();
      if (!resp.ok || !data.ok) {
        throw new Error(data.error || "Failed to register hospital.");
      }

      setCreatedResult({
        hospital: data.hospital,
        sync_result: data.sync_result,
        integration_warning: data.integration_warning,
      });
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Hospital registration failed.");
    } finally {
      setLoading(false);
    }
  };

  const enterDashboard = () => {
    if (!createdResult) return;
    const h = createdResult.hospital;
    document.cookie = `medirelay_hospital_id=${h.hospital_id}; path=/; max-age=86400; SameSite=Lax`;
    localStorage.setItem("medirelay_current_hospital", JSON.stringify(h));
    router.push("/hospital/dashboard");
  };

  if (createdResult) {
    return (
      <div className="min-h-screen w-full bg-gradient-to-b from-[#FFFFFF] via-[#F5F9FE] to-[#EAF3FC] flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-[#FFFFFF] rounded-2xl p-7 border border-[#DCE7F2] shadow-md text-center space-y-4">
          <div className="w-14 h-14 rounded-2xl bg-emerald-500 text-white flex items-center justify-center mx-auto shadow-sm">
            <CheckCircle2 className="w-8 h-8" />
          </div>
          <div>
            <h1 className="font-headline text-xl font-bold text-[#172B45]">
              Hospital Registered!
            </h1>
            <p className="text-xs text-[#64748B] mt-1">
              {createdResult.hospital.name} ({createdResult.hospital.city}, {createdResult.hospital.state})
            </p>
          </div>

          <div className="px-5 py-3 rounded-xl bg-[#EAF3FC] border border-[#2878C8]/30">
            <span className="text-[10px] font-bold uppercase tracking-wider text-[#64748B] block">
              Assigned Organization ID
            </span>
            <span className="font-mono text-2xl font-extrabold text-[#173B67]">
              {createdResult.hospital.hospital_id}
            </span>
          </div>

          {createdResult.sync_result && (
            <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-left text-xs text-emerald-900 space-y-1.5">
              <p className="font-bold flex items-center gap-1.5">
                <Link2 className="w-4 h-4 text-emerald-600" />
                HMS Database Synced Automatically!
              </p>
              <p>
                Imported <strong>{createdResult.sync_result.importedPatientsCount}</strong> patients and{" "}
                <strong>{createdResult.sync_result.syncedRecordsCount}</strong> clinical records.
              </p>
              <p className="font-mono text-[11px] text-emerald-700">
                Patient IDs: {createdResult.sync_result.syncedPatientIds.join(", ")}
              </p>
            </div>
          )}

          {createdResult.integration_warning && (
            <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-left text-xs text-amber-800">
              {createdResult.integration_warning}
            </div>
          )}

          <button
            type="button"
            onClick={enterDashboard}
            className="w-full bg-[#2878C8] hover:bg-[#173B67] text-white font-bold py-3 rounded-xl text-xs flex items-center justify-center gap-2 shadow-sm transition"
          >
            <span>Open Hospital Dashboard</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen w-full bg-gradient-to-b from-[#FFFFFF] via-[#F5F9FE] to-[#EAF3FC] py-8 px-4 sm:px-6 text-[#172B45]">
      <div className="max-w-xl mx-auto">
        <div className="flex items-center justify-between mb-6">
          <Link
            href="/login/hospital"
            className="inline-flex items-center gap-2 text-xs font-semibold text-[#64748B] hover:text-[#2878C8] transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to Provider Login</span>
          </Link>
          <MediRelayLogo variant="icon" size="sm" />
        </div>

        <div className="bg-[#FFFFFF] rounded-2xl border border-[#DCE7F2] shadow-sm p-6 sm:p-8">
          <div className="flex items-center gap-3 mb-6 pb-4 border-b border-[#DCE7F2]">
            <div className="w-11 h-11 rounded-xl bg-[#EAF3FC] text-[#2878C8] flex items-center justify-center">
              <Building2 className="w-5 h-5" />
            </div>
            <div>
              <h1 className="font-headline text-lg font-bold text-[#172B45]">
                Hospital &amp; Clinic Registration
              </h1>
              <p className="text-xs text-[#64748B]">
                Onboard your facility and connect your HMS database API
              </p>
            </div>
          </div>

          {error && (
            <div className="mb-5 p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 flex items-start gap-2 text-xs font-medium">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-5 text-xs">
            {/* Facility Info */}
            <div className="space-y-3.5">
              <h2 className="text-[11px] font-bold uppercase tracking-wider text-[#2878C8]">
                1. Hospital / Organization Details
              </h2>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="space-y-1 sm:col-span-2">
                  <label className="font-semibold text-[#64748B]">Hospital / Clinic Name *</label>
                  <input
                    type="text"
                    name="name"
                    required
                    value={form.name}
                    onChange={handleChange}
                    placeholder="e.g. Apex Multi-Specialty Hospital"
                    className="w-full rounded-xl border border-[#DCE7F2] bg-[#F5F9FE] px-3 py-2.5 text-xs font-medium focus:border-[#2878C8] focus:outline-none"
                  />
                </div>

                <div className="space-y-1">
                  <label className="font-semibold text-[#64748B]">Official Email *</label>
                  <input
                    type="email"
                    name="email"
                    required
                    value={form.email}
                    onChange={handleChange}
                    placeholder="admin@apexhospital.in"
                    className="w-full rounded-xl border border-[#DCE7F2] bg-[#F5F9FE] px-3 py-2.5 text-xs font-medium focus:border-[#2878C8] focus:outline-none"
                  />
                </div>

                <div className="space-y-1">
                  <label className="font-semibold text-[#64748B]">Contact Phone</label>
                  <input
                    type="tel"
                    name="phone"
                    value={form.phone}
                    onChange={handleChange}
                    placeholder="0484-2200300"
                    className="w-full rounded-xl border border-[#DCE7F2] bg-[#F5F9FE] px-3 py-2.5 text-xs font-medium focus:border-[#2878C8] focus:outline-none"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="font-semibold text-[#64748B]">Admin Password *</label>
                <input
                  type="password"
                  name="password"
                  required
                  value={form.password}
                  onChange={handleChange}
                  placeholder="Min. 8 characters"
                  className="w-full rounded-xl border border-[#DCE7F2] bg-[#F5F9FE] px-3 py-2.5 text-xs font-medium focus:border-[#2878C8] focus:outline-none"
                />
                <PasswordStrengthMeter password={form.password} />
              </div>
            </div>

            {/* Location */}
            <div className="space-y-3.5 pt-3 border-t border-[#DCE7F2]">
              <h2 className="text-[11px] font-bold uppercase tracking-wider text-[#2878C8]">
                2. Facility Location
              </h2>

              <div className="space-y-1">
                <label className="font-semibold text-[#64748B]">Street Address</label>
                <input
                  type="text"
                  name="address"
                  value={form.address}
                  onChange={handleChange}
                  placeholder="Building, Road, Landmark"
                  className="w-full rounded-xl border border-[#DCE7F2] bg-[#F5F9FE] px-3 py-2.5 text-xs font-medium focus:border-[#2878C8] focus:outline-none"
                />
              </div>

              <StateDistrictPicker
                selectedState={form.state}
                selectedDistrict={form.city}
                onStateChange={(state) => setForm((prev) => ({ ...prev, state }))}
                onDistrictChange={(city) => setForm((prev) => ({ ...prev, city }))}
              />

              <div className="space-y-1">
                <label className="font-semibold text-[#64748B]">PIN Code</label>
                <input
                  type="text"
                  name="pin_code"
                  maxLength={6}
                  value={form.pin_code}
                  onChange={handleChange}
                  placeholder="e.g. 682001"
                  className="w-full rounded-xl border border-[#DCE7F2] bg-[#F5F9FE] px-3 py-2.5 text-xs font-medium focus:border-[#2878C8] focus:outline-none"
                />
              </div>
            </div>

            {/* HMS API Integration */}
            <div className="space-y-3.5 pt-3 border-t border-[#DCE7F2]">
              <div className="flex items-center justify-between gap-2">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={connectHms}
                    onChange={(e) => setConnectHms(e.target.checked)}
                    className="rounded border-[#DCE7F2] text-[#2878C8]"
                  />
                  <span className="text-[11px] font-bold uppercase tracking-wider text-[#173B67]">
                    3. Connect Hospital Database / HMS API Now
                  </span>
                </label>

                <button
                  type="button"
                  onClick={fillDemoHms}
                  className="inline-flex items-center gap-1 text-[11px] font-bold text-[#2878C8] bg-[#EAF3FC] hover:bg-[#DCE7F2] px-2.5 py-1 rounded-lg transition"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Fill Demo HMS API</span>
                </button>
              </div>

              {connectHms && (
                <div className="p-4 rounded-2xl bg-[#F5F9FE] border border-[#DCE7F2] space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <label className="font-semibold text-[#64748B]">HMS Source Name</label>
                      <input
                        type="text"
                        value={sourceName}
                        onChange={(e) => setSourceName(e.target.value)}
                        placeholder="e.g. Apex Clinical HMS"
                        className="w-full rounded-xl border border-[#DCE7F2] bg-white px-3 py-2 text-xs focus:border-[#2878C8] focus:outline-none"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="font-semibold text-[#64748B]">Integration Type</label>
                      <select
                        value={integrationType}
                        onChange={(e) => setIntegrationType(e.target.value)}
                        className="w-full rounded-xl border border-[#DCE7F2] bg-white px-3 py-2 text-xs focus:border-[#2878C8] focus:outline-none"
                      >
                        <option value="REST API Integration">REST API Integration</option>
                        <option value="HL7 FHIR R4 API">HL7 FHIR R4 API</option>
                        <option value="Diagnostic LIMS Connector">Diagnostic LIMS Connector</option>
                      </select>
                    </div>
                  </div>

                  <div className="space-y-1">
                    <label className="font-semibold text-[#64748B]">HMS Connector Endpoint URL *</label>
                    <input
                      type="text"
                      required={connectHms}
                      value={endpointUrl}
                      onChange={(e) => setEndpointUrl(e.target.value)}
                      placeholder="/api/demo-hms/records"
                      className="w-full rounded-xl border border-[#DCE7F2] bg-white px-3 py-2 font-mono text-xs focus:border-[#2878C8] focus:outline-none"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="font-semibold text-[#64748B] flex items-center gap-1">
                      <KeyRound className="w-3.5 h-3.5 text-[#2878C8]" />
                      <span>HMS API Key *</span>
                    </label>
                    <input
                      type="text"
                      required={connectHms}
                      value={apiKey}
                      onChange={(e) => setApiKey(e.target.value)}
                      placeholder={demoConnector?.api_key || "Enter x-hms-api-key from Supabase"}
                      className="w-full rounded-xl border border-[#DCE7F2] bg-white px-3 py-2 font-mono text-xs focus:border-[#2878C8] focus:outline-none"
                    />
                  </div>
                </div>
              )}
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full bg-[#2878C8] hover:bg-[#173B67] text-white font-bold py-3 rounded-xl text-xs flex items-center justify-center gap-2 shadow-sm transition disabled:opacity-60"
            >
              {loading ? (
                <span>Registering &amp; Syncing Database...</span>
              ) : (
                <>
                  <Building2 className="w-4 h-4" />
                  <span>Register Hospital &amp; Sync HMS</span>
                </>
              )}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
