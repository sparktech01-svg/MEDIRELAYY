"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  RefreshCw,
  Plus,
  Building2,
  Link2,
  CheckCircle2,
  AlertCircle,
  Shield,
  KeyRound,
  Copy,
  Check,
  Sparkles,
  ExternalLink,
} from "lucide-react";
import { Spinner, Modal } from "@/components/ui";
import { formatDateTime } from "@/lib/api";
import { MaleAndFemaleDoctorsIllustration } from "@/components/illustrations/DoctorIllustrations";
import { DEMO_HMS_ENDPOINT_PATH, type DemoHmsConnectorConfig } from "@/lib/data/demo-hms-dataset";

interface IntegrationConnector {
  id: string;
  hospital_id: string;
  source_name: string;
  integration_type: string;
  endpoint_url: string | null;
  api_key_masked?: string | null;
  synced_patient_ids?: string[] | null;
  status: "connected" | "configured" | "error";
  records_synced: number;
  last_sync_at: string | null;
}

export default function HospitalIntegrationsPage() {
  const [hospitalId, setHospitalId] = useState("HOSP-001");
  const [hospitalName, setHospitalName] = useState("City Care Hospital");
  const [integrations, setIntegrations] = useState<IntegrationConnector[]>([]);
  const [totalRecords, setTotalRecords] = useState(0);
  const [tableReady, setTableReady] = useState(true);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [modalOpen, setModalOpen] = useState(false);
  const [sourceName, setSourceName] = useState("");
  const [integrationType, setIntegrationType] = useState("REST API Integration");
  const [endpointUrl, setEndpointUrl] = useState("");
  const [apiKey, setApiKey] = useState("");
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [syncBanner, setSyncBanner] = useState<{
    message: string;
    patientIds: string[];
  } | null>(null);
  const [copiedField, setCopiedField] = useState<string | null>(null);
  const [selectedDetails, setSelectedDetails] = useState<IntegrationConnector | null>(null);
  const [demoConnector, setDemoConnector] = useState<DemoHmsConnectorConfig | null>(null);
  const [demoConfigMissing, setDemoConfigMissing] = useState(false);

  const loadIntegrations = useCallback(async (hId: string) => {
    try {
      const resp = await fetch(`/api/hospital/integrations?hospital_id=${encodeURIComponent(hId)}`);
      const data = await resp.json();
      if (data.ok) {
        setIntegrations(data.integrations || []);
        setTotalRecords(data.total_hospital_records || 0);
        setTableReady(data.table_ready !== false);
      }
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    let hId = "HOSP-001";
    try {
      const stored = localStorage.getItem("medirelay_current_hospital");
      if (stored) {
        const parsed = JSON.parse(stored);
        if (parsed.hospital_id) hId = parsed.hospital_id;
        if (parsed.name) setHospitalName(parsed.name);
      }
    } catch {}
    setHospitalId(hId);
    loadIntegrations(hId);

    fetch("/api/demo-hms/config")
      .then((r) => r.json())
      .then((d) => {
        if (d?.ok && d.connector) {
          setDemoConnector(d.connector);
          setDemoConfigMissing(false);
        } else if (d?.migration_required) {
          setDemoConfigMissing(true);
        }
      })
      .catch(() => null);
  }, [loadIntegrations]);

  const copyValue = (label: string, val: string) => {
    navigator.clipboard?.writeText(val);
    setCopiedField(label);
    setTimeout(() => setCopiedField(null), 1800);
  };

  const fillDemoConnector = () => {
    const origin = typeof window !== "undefined" ? window.location.origin : "";
    const endpointPath = demoConnector?.endpoint_path || DEMO_HMS_ENDPOINT_PATH;
    setSourceName(demoConnector?.source_name || `${hospitalName} Demo HMS`);
    setIntegrationType(demoConnector?.integration_type || "REST API Integration");
    setEndpointUrl(endpointPath.startsWith("http") ? endpointPath : `${origin}${endpointPath}`);
    setApiKey(demoConnector?.api_key || "");
    setFormError(
      demoConnector?.api_key
        ? null
        : "Run supabase/migrations/20261206_supabase_hms_and_api_integration_datasets.sql in Supabase SQL Editor to seed the Demo HMS API key."
    );
  };

  const handleRefreshAll = async () => {
    if (integrations.length === 0) return;
    setRefreshing(true);
    setSyncBanner(null);
    let lastPatientIds: string[] = [];
    let lastCount = 0;

    for (const item of integrations) {
      const resp = await fetch("/api/hospital/integrations", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: item.id, hospital_id: hospitalId }),
      }).catch(() => null);
      if (resp && resp.ok) {
        const d = await resp.json().catch(() => null);
        if (d?.sync_result) {
          lastPatientIds = d.sync_result.syncedPatientIds || [];
          lastCount = d.sync_result.syncedRecordsCount || 0;
        }
      }
    }
    await loadIntegrations(hospitalId);
    if (lastPatientIds.length > 0) {
      setSyncBanner({
        message: `Synchronized ${lastPatientIds.length} patients and ${lastCount} clinical records into Supabase.`,
        patientIds: lastPatientIds,
      });
    }
  };

  const handleCreateSource = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setSaving(true);
    try {
      const resp = await fetch("/api/hospital/integrations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          hospital_id: hospitalId,
          source_name: sourceName,
          integration_type: integrationType,
          endpoint_url: endpointUrl,
          api_key: apiKey,
        }),
      });
      const data = await resp.json();
      if (!resp.ok || !data.ok) {
        throw new Error(
          data.table_missing
            ? "Please run the 20261204_hospital_integrations.sql migration in Supabase SQL Editor first."
            : data.error || "Failed to connect source."
        );
      }
      setModalOpen(false);
      setSourceName("");
      setEndpointUrl("");
      setApiKey("");
      if (data.sync_result) {
        setSyncBanner({
          message: `Connected & synced ${data.sync_result.importedPatientsCount} patients (${data.sync_result.syncedRecordsCount} clinical records) from ${data.sync_result.sourceSystem}.`,
          patientIds: data.sync_result.syncedPatientIds || [],
        });
      }
      await loadIntegrations(hospitalId);
    } catch (err: unknown) {
      setFormError(err instanceof Error ? err.message : "Failed to configure connector.");
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-[50vh] flex flex-col items-center justify-center">
        <Spinner className="w-8 h-8 text-[#2878C8]" />
        <p className="text-xs text-[#64748B] mt-2">Checking hospital API connectors...</p>
      </div>
    );
  }

  const demoEndpointPath = demoConnector?.endpoint_path || DEMO_HMS_ENDPOINT_PATH;
  const fullDemoUrl =
    typeof window !== "undefined"
      ? demoEndpointPath.startsWith("http")
        ? demoEndpointPath
        : `${window.location.origin}${demoEndpointPath}`
      : demoEndpointPath;

  return (
    <div className="space-y-5 max-w-2xl mx-auto">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Link
            href="/hospital/dashboard"
            aria-label="Back to dashboard"
            className="p-2 rounded-xl bg-[#FFFFFF] border border-[#DCE7F2] text-[#64748B] hover:text-[#2878C8] transition"
          >
            <ArrowLeft className="w-4 h-4" />
          </Link>
          <div>
            <h1 className="font-headline text-xl font-bold text-[#172B45]">Data Source Integration</h1>
            <p className="text-xs text-[#64748B]">
              Independent HMS API Integration Connectors for <strong className="text-[#172B45]">{hospitalName}</strong> ({hospitalId})
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={handleRefreshAll}
          disabled={refreshing || integrations.length === 0}
          aria-label="Refresh synchronization"
          title="Re-fetch latest records from connected HMS"
          className="p-2.5 rounded-xl bg-[#FFFFFF] border border-[#DCE7F2] text-[#2878C8] hover:bg-[#EAF3FC] transition disabled:opacity-50"
        >
          <RefreshCw className={`w-4 h-4 ${refreshing ? "animate-spin" : ""}`} />
        </button>
      </div>

      {/* Architecture Isolation Notice */}
      <div className="bg-[#EAF3FC] border border-[#DCE7F2] rounded-2xl p-3.5 flex items-start gap-2.5 text-xs text-[#173B67]">
        <Shield className="w-4 h-4 text-[#2878C8] shrink-0 mt-0.5" />
        <p>
          Each hospital connects independently to its own Hospital Management System (HMS) through MediRelay&apos;s API Integration Connector. Fetching from your endpoint imports patients, lab reports, consultations, prescriptions, and imaging directly into Supabase.
        </p>
      </div>

      {/* Demo HMS Credentials Card for Guide Presentation */}
      <div className="bg-[#FFFFFF] border border-[#DCE7F2] rounded-2xl p-4 shadow-xs space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-[#2878C8]" />
            <h2 className="font-headline font-bold text-xs uppercase tracking-wider text-[#173B67]">
              Demo HMS API Credentials (Ready to Copy & Test)
            </h2>
          </div>
          <button
            type="button"
            onClick={() => {
              fillDemoConnector();
              setModalOpen(true);
            }}
            className="text-[11px] font-bold bg-[#2878C8] hover:bg-[#173B67] text-white px-3 py-1.5 rounded-lg transition"
          >
            1-Click Connect Demo HMS
          </button>
        </div>

        <div className="grid grid-cols-1 gap-2 text-xs">
          <div className="flex items-center justify-between gap-2 bg-[#F5F9FE] border border-[#DCE7F2] rounded-xl px-3 py-2">
            <div className="min-w-0">
              <span className="text-[10px] font-bold text-[#64748B] uppercase block">Connector Endpoint URL</span>
              <code className="font-mono text-[11px] text-[#172B45] break-all">{fullDemoUrl}</code>
            </div>
            <button
              type="button"
              onClick={() => copyValue("url", fullDemoUrl)}
              className="p-1.5 rounded-lg hover:bg-[#EAF3FC] text-[#2878C8] shrink-0"
              title="Copy URL"
            >
              {copiedField === "url" ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
            </button>
          </div>

          <div className="flex items-center justify-between gap-2 bg-[#F5F9FE] border border-[#DCE7F2] rounded-xl px-3 py-2">
            <div className="min-w-0">
              <span className="text-[10px] font-bold text-[#64748B] uppercase block">
                HMS API Key (x-hms-api-key · Stored in Supabase)
              </span>
              <code className="font-mono text-[11px] text-[#172B45] break-all">
                {demoConnector?.api_key ||
                  (demoConfigMissing
                    ? "Run 20261206_supabase_hms_and_api_integration_datasets.sql in Supabase"
                    : "Loading from Supabase...")}
              </code>
            </div>
            {demoConnector?.api_key && (
              <button
                type="button"
                onClick={() => copyValue("key", demoConnector.api_key)}
                className="p-1.5 rounded-lg hover:bg-[#EAF3FC] text-[#2878C8] shrink-0"
                title="Copy API Key"
              >
                {copiedField === "key" ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Live Sync Result Banner */}
      {syncBanner && (
        <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-4 space-y-2.5 text-xs text-emerald-900">
          <div className="flex items-start gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
            <p className="font-semibold">{syncBanner.message}</p>
          </div>
          {syncBanner.patientIds.length > 0 && (
            <div className="flex items-center gap-2 flex-wrap pl-6">
              <span className="text-[11px] text-emerald-700 font-medium">View Synced Patients:</span>
              {syncBanner.patientIds.map((mri) => (
                <Link
                  key={mri}
                  href={`/hospital/records/${mri}`}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-emerald-300 font-mono font-bold text-[11px] text-emerald-800 hover:bg-emerald-100 transition"
                >
                  <span>{mri}</span>
                  <ExternalLink className="w-3 h-3" />
                </Link>
              ))}
            </div>
          )}
        </div>
      )}

      {!tableReady && (
        <div className="bg-amber-50 border border-amber-200 rounded-2xl p-3.5 text-xs text-amber-800 flex items-start gap-2">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>
            Run <code className="font-mono font-semibold">supabase/migrations/20261204_hospital_integrations.sql</code> in Supabase SQL Editor to persist external HMS connectors.
          </span>
        </div>
      )}

      {/* Connected Sources List */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="font-headline font-bold text-sm text-[#172B45]">Connected Sources</h2>
          <span className="text-[11px] font-mono text-[#64748B]">
            {totalRecords} hospital record(s) indexed in Supabase
          </span>
        </div>

        {integrations.length === 0 ? (
          <div className="bg-[#FFFFFF] border border-[#DCE7F2] rounded-2xl p-6 text-center space-y-3 shadow-xs">
            <MaleAndFemaleDoctorsIllustration className="w-52 h-36 mx-auto" />
            <h3 className="font-headline font-bold text-sm text-[#172B45]">
              No External HMS Connector Configured Yet
            </h3>
            <p className="text-xs text-[#64748B] max-w-sm mx-auto">
              Click <strong>1-Click Connect Demo HMS</strong> above or <strong>Connect New Source</strong> below to paste your HMS Endpoint URL and API Key.
            </p>
          </div>
        ) : (
          integrations.map((src) => (
            <div
              key={src.id}
              className="bg-[#FFFFFF] border border-[#DCE7F2] rounded-2xl p-4 shadow-xs flex items-start justify-between gap-3"
            >
              <div className="flex items-start gap-3.5">
                <div className="w-11 h-11 rounded-2xl bg-[#EAF3FC] text-[#2878C8] flex items-center justify-center shrink-0">
                  <Building2 className="w-5 h-5" />
                </div>
                <div className="space-y-1">
                  <h3 className="font-headline font-bold text-sm text-[#172B45]">{src.source_name}</h3>
                  <p className="text-xs text-[#64748B]">{src.integration_type}</p>
                  <p className="text-[11px] text-[#64748B]">
                    Last sync: {src.last_sync_at ? formatDateTime(src.last_sync_at) : "Never synced"} •{" "}
                    {src.records_synced} records
                  </p>
                  <div className="pt-1 flex items-center gap-2 flex-wrap">
                    <span
                      className={`inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-0.5 rounded-full border ${
                        src.status === "connected"
                          ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                          : src.status === "error"
                          ? "bg-rose-50 text-rose-700 border-rose-200"
                          : "bg-amber-50 text-amber-700 border-amber-200"
                      }`}
                    >
                      <CheckCircle2 className="w-3 h-3" />
                      {src.status === "connected" ? "Connected" : src.status === "error" ? "Sync Error" : "Configured"}
                    </span>
                    <button
                      type="button"
                      onClick={() => setSelectedDetails(src)}
                      className="text-[11px] font-semibold text-[#2878C8] hover:text-[#173B67] hover:underline"
                    >
                      Integration details
                    </button>
                  </div>
                </div>
              </div>
            </div>
          ))
        )}

        <button
          type="button"
          onClick={() => {
            setFormError(null);
            setModalOpen(true);
          }}
          className="w-full bg-[#FFFFFF] hover:bg-[#EAF3FC] border-2 border-dashed border-[#DCE7F2] hover:border-[#2878C8] text-[#173B67] font-bold py-3.5 rounded-2xl text-xs flex items-center justify-center gap-2 transition"
        >
          <Plus className="w-4 h-4 text-[#2878C8]" />
          <span>Connect New Source</span>
        </button>
      </div>

      {/* Connect New Source Modal */}
      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Connect New HMS Source">
        <form onSubmit={handleCreateSource} className="space-y-4 text-xs">
          {formError && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 font-medium">
              {formError}
            </div>
          )}

          <div className="flex justify-end">
            <button
              type="button"
              onClick={fillDemoConnector}
              className="inline-flex items-center gap-1 text-[11px] font-bold text-[#2878C8] bg-[#EAF3FC] hover:bg-[#DCE7F2] px-2.5 py-1 rounded-lg transition"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Auto-fill Demo HMS API</span>
            </button>
          </div>

          <div className="space-y-1">
            <label className="font-semibold text-[#64748B]">Hospital / HMS Source Name *</label>
            <input
              type="text"
              required
              value={sourceName}
              onChange={(e) => setSourceName(e.target.value)}
              placeholder={`e.g. ${hospitalName} HMS`}
              className="w-full bg-[#F5F9FE] border border-[#DCE7F2] rounded-xl px-3 py-2.5 text-[#172B45] focus:border-[#2878C8] focus:outline-none"
            />
          </div>

          <div className="space-y-1">
            <label className="font-semibold text-[#64748B]">Integration Type *</label>
            <select
              value={integrationType}
              onChange={(e) => setIntegrationType(e.target.value)}
              className="w-full bg-[#F5F9FE] border border-[#DCE7F2] rounded-xl px-3 py-2.5 text-[#172B45] focus:border-[#2878C8] focus:outline-none"
            >
              <option value="REST API Integration">REST API Integration</option>
              <option value="HL7 FHIR R4 API">HL7 FHIR R4 API</option>
              <option value="Diagnostic LIMS Connector">Diagnostic LIMS Connector</option>
            </select>
          </div>

          <div className="space-y-1">
            <label className="font-semibold text-[#64748B]">HMS Connector Endpoint URL *</label>
            <input
              type="text"
              required
              value={endpointUrl}
              onChange={(e) => setEndpointUrl(e.target.value)}
              placeholder={fullDemoUrl}
              className="w-full bg-[#F5F9FE] border border-[#DCE7F2] rounded-xl px-3 py-2.5 font-mono text-[#172B45] focus:border-[#2878C8] focus:outline-none"
            />
          </div>

          <div className="space-y-1">
            <label className="font-semibold text-[#64748B] flex items-center gap-1">
              <KeyRound className="w-3.5 h-3.5 text-[#2878C8]" />
              <span>HMS API Key (x-hms-api-key) *</span>
            </label>
            <input
              type="text"
              required
              value={apiKey}
              onChange={(e) => setApiKey(e.target.value)}
              placeholder={demoConnector?.api_key || "Enter x-hms-api-key from Supabase"}
              className="w-full bg-[#F5F9FE] border border-[#DCE7F2] rounded-xl px-3 py-2.5 font-mono text-[#172B45] focus:border-[#2878C8] focus:outline-none"
            />
          </div>

          <button
            type="submit"
            disabled={saving}
            className="w-full bg-[#2878C8] hover:bg-[#173B67] text-white font-bold py-3 rounded-xl flex items-center justify-center gap-2 transition disabled:opacity-60"
          >
            <Link2 className="w-4 h-4" />
            <span>{saving ? "Fetching & Syncing Records..." : "Fetch Database & Connect Source"}</span>
          </button>
        </form>
      </Modal>

      {/* Integration Details Modal */}
      <Modal
        open={Boolean(selectedDetails)}
        onClose={() => setSelectedDetails(null)}
        title="Integration Connector Details"
      >
        {selectedDetails && (
          <div className="space-y-3 text-xs">
            <div className="bg-[#F5F9FE] border border-[#DCE7F2] rounded-xl p-3.5 space-y-2">
              <div className="flex justify-between">
                <span className="text-[#64748B]">Source Name</span>
                <span className="font-bold text-[#172B45]">{selectedDetails.source_name}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#64748B]">Hospital ID</span>
                <span className="font-mono font-bold text-[#2878C8]">{selectedDetails.hospital_id}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#64748B]">Integration Type</span>
                <span className="font-semibold text-[#172B45]">{selectedDetails.integration_type}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-[#64748B] shrink-0">Endpoint URL</span>
                <span className="font-mono text-right break-all text-[#172B45]">
                  {selectedDetails.endpoint_url || "—"}
                </span>
              </div>
              {selectedDetails.api_key_masked && (
                <div className="flex justify-between">
                  <span className="text-[#64748B]">API Key</span>
                  <span className="font-mono text-[#172B45]">{selectedDetails.api_key_masked}</span>
                </div>
              )}
              <div className="flex justify-between">
                <span className="text-[#64748B]">Last Sync</span>
                <span className="text-[#172B45]">
                  {selectedDetails.last_sync_at ? formatDateTime(selectedDetails.last_sync_at) : "Never"}
                </span>
              </div>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
