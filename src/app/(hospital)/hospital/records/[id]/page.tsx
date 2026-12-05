"use client";

import { useEffect, useState, use } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Sparkles,
  FileText,
  Pill,
  Microscope,
  ImageIcon,
  Printer,
  Copy,
  Check,
  AlertTriangle,
  ShieldCheck,
  ShieldAlert,
  Eye,
} from "lucide-react";
import {
  fetchPatientByMediRelayId,
  fetchConsultations,
  fetchPrescriptions,
  fetchLabReports,
  fetchImagingReports,
  fetchTimeline,
  formatDate,
  calculateAge,
  replayServerLogs,
  getDocumentUrl,
} from "@/lib/api";
import { createClient } from "@/utils/supabase/client";
import type {
  Patient,
  Consultation,
  Prescription,
  LabReport,
  ImagingReport,
  TimelineEntry,
} from "@/types";
import { Spinner, Modal } from "@/components/ui";
import { DocumentPreviewModal } from "@/components/ui/DocumentPreviewModal";
import { MaleAndFemaleDoctorsIllustration } from "@/components/illustrations/DoctorIllustrations";

export default function HospitalPatientRecordDetail({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const resolvedParams = use(params);
  const mri = resolvedParams.id;
  const supabase = createClient();

  const [patient, setPatient] = useState<Patient | null>(null);
  const [consultations, setConsultations] = useState<Consultation[]>([]);
  const [prescriptions, setPrescriptions] = useState<Prescription[]>([]);
  const [labs, setLabs] = useState<LabReport[]>([]);
  const [imaging, setImaging] = useState<ImagingReport[]>([]);
  const [timeline, setTimeline] = useState<TimelineEntry[]>([]);
  const [hospitalNames, setHospitalNames] = useState<Record<string, string>>({});
  const [latestMissingInfo, setLatestMissingInfo] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<"timeline" | "summary" | "gaps" | "sources">("timeline");

  const [handoffOpen, setHandoffOpen] = useState(false);
  const [handoffLoading, setHandoffLoading] = useState(false);
  const [handoffText, setHandoffText] = useState("");
  const [copied, setCopied] = useState(false);

  const [previewOpen, setPreviewOpen] = useState(false);
  const [previewData, setPreviewData] = useState<{
    title: string;
    url: string | null;
    date?: string;
    facility?: string;
    parameters?: Array<{
      parameter_name: string;
      measured_value: string;
      unit: string;
      reference_range?: string;
      abnormal_flag?: string;
    }>;
    observations?: string | null;
  }>({ title: "", url: null });

  const openLabPreview = async (l: LabReport) => {
    let url: string | null = null;
    if (l.document_url) {
      try {
        url = await getDocumentUrl(l.document_url);
      } catch {
        url = null;
      }
    }
    setPreviewData({
      title: l.test_name || "Laboratory Report",
      url,
      date: formatDate(l.report_date),
      facility: l.laboratory_name || hospitalNames[l.hospital_id] || l.hospital_id,
      parameters: (l.lab_report_parameters || []).map((p) => ({
        parameter_name: p.parameter_name || "Parameter",
        measured_value: p.measured_value || "—",
        unit: p.unit || "",
        reference_range: p.reference_range || undefined,
        abnormal_flag: p.abnormal_flag || undefined,
      })),
      observations: l.observations,
    });
    setPreviewOpen(true);
  };

  const openImagingPreview = async (img: ImagingReport) => {
    let url: string | null = null;
    if (img.document_url) {
      try {
        url = await getDocumentUrl(img.document_url);
      } catch {
        url = null;
      }
    }
    setPreviewData({
      title: img.imaging_type || "Radiology Imaging",
      url,
      date: formatDate(img.imaging_date),
      facility: `${img.radiologist_name || "Radiologist"} • ${hospitalNames[img.hospital_id] || img.hospital_id}`,
      observations: img.report_text,
    });
    setPreviewOpen(true);
  };

  useEffect(() => {
    const search = new URLSearchParams(window.location.search);
    const tabParam = search.get("tab");
    if (
      tabParam === "timeline" ||
      tabParam === "summary" ||
      tabParam === "gaps" ||
      tabParam === "sources"
    ) {
      setActiveTab(tabParam);
    }

    async function loadData() {
      try {
        const [p, { data: hospitals }] = await Promise.all([
          fetchPatientByMediRelayId(mri),
          supabase.from("hospitals").select("hospital_id, name"),
        ]);

        const hMap: Record<string, string> = {};
        (hospitals || []).forEach((h: { hospital_id: string; name: string }) => {
          hMap[h.hospital_id] = h.name;
        });
        setHospitalNames(hMap);
        setPatient(p);

        if (p) {
          const [c, pr, l, img, tl, handoffRes] = await Promise.all([
            fetchConsultations(mri),
            fetchPrescriptions(mri),
            fetchLabReports(mri),
            fetchImagingReports(mri),
            fetchTimeline(mri),
            supabase
              .from("medical_handoff_reports")
              .select("missing_info")
              .eq("patient_id", p.id)
              .order("generated_at", { ascending: false })
              .limit(1)
              .maybeSingle(),
          ]);
          setConsultations(c);
          setPrescriptions(pr);
          setLabs(l);
          setImaging(img);
          setTimeline(tl);
          if (Array.isArray(handoffRes.data?.missing_info)) {
            setLatestMissingInfo(handoffRes.data.missing_info as string[]);
          }
        }
      } catch (err) {
        console.error(err);
      } finally {
        setLoading(false);
      }
    }
    loadData();
  }, [mri, supabase]);

  const generateHandoff = async () => {
    if (!patient) return;
    setHandoffLoading(true);
    setHandoffOpen(true);
    try {
      const resp = await fetch("/api/ai/generate-handoff-report", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ patient_id: patient.id }),
      });
      const data = await resp.json();
      replayServerLogs(data.logs);
      setHandoffText(data.summary_text || "Failed to generate summary");
      if (Array.isArray(data.missing_info)) {
        setLatestMissingInfo(data.missing_info);
      }
    } catch {
      setHandoffText("Error invoking AI handoff generator.");
    } finally {
      setHandoffLoading(false);
    }
  };

  const copySummary = () => {
    navigator.clipboard.writeText(handoffText);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  if (loading) {
    return (
      <div className="min-h-[50vh] flex flex-col items-center justify-center">
        <Spinner className="w-8 h-8 text-[#2878C8]" />
        <p className="text-xs text-[#64748B] mt-2">Retrieving patient record vault...</p>
      </div>
    );
  }

  if (!patient) {
    return (
      <div className="bg-[#FFFFFF] border border-[#DCE7F2] rounded-2xl p-8 text-center space-y-4">
        <MaleAndFemaleDoctorsIllustration className="w-52 h-36 mx-auto" />
        <p className="text-sm font-semibold text-[#172B45]">Patient not found in MediRelay registry.</p>
        <Link
          href="/hospital/search"
          className="bg-[#2878C8] hover:bg-[#173B67] text-white text-xs font-semibold px-4 py-2.5 rounded-xl inline-block"
        >
          Back to Search
        </Link>
      </div>
    );
  }

  const computedGaps: string[] = [];
  if (!patient.known_allergies || patient.known_allergies === "None") {
    computedGaps.push("Known allergies not recorded or none reported");
  }
  if (!patient.blood_group || patient.blood_group === "Unknown") {
    computedGaps.push("Blood group is not confirmed");
  }
  if (consultations.length === 0) computedGaps.push("No consultation history available");
  if (prescriptions.length === 0) computedGaps.push("No prescription history available");
  if (labs.length === 0) computedGaps.push("No confirmed laboratory reports available");
  if (imaging.length === 0) computedGaps.push("No imaging reports available");

  const unconfirmedLabs = labs.filter((l) => !l.confirmed || !l.verified_at);
  if (unconfirmedLabs.length > 0) {
    computedGaps.push(`${unconfirmedLabs.length} lab report(s) pending staff verification`);
  }

  const allGaps = Array.from(new Set([...computedGaps, ...latestMissingInfo]));

  const sourceRecords = [
    ...consultations.map((c) => ({
      id: c.id,
      kind: "Consultation",
      title: c.diagnosis || "Clinical Consultation",
      date: c.consultation_date,
      hospital: hospitalNames[c.hospital_id] || c.hospital_id,
      hospitalId: c.hospital_id,
      verified: Boolean(c.doctor_name && c.hospital_id),
      verificationNote: c.doctor_name ? `Recorded by ${c.doctor_name}` : "Clinician attribution missing",
    })),
    ...labs.map((l) => ({
      id: l.id,
      kind: "Lab Report",
      title: l.test_name || "Laboratory Test",
      date: l.report_date || l.created_at,
      hospital: hospitalNames[l.hospital_id] || l.laboratory_name || l.hospital_id,
      hospitalId: l.hospital_id,
      verified: Boolean(l.confirmed && l.verified_at),
      verificationNote:
        l.confirmed && l.verified_at
          ? `Verified by ${l.verified_by || "Staff"} on ${formatDate(l.verified_at)}`
          : "Pending staff review",
    })),
    ...prescriptions.map((pr) => ({
      id: pr.id,
      kind: "Prescription",
      title: `${pr.prescription_medicines?.length || 0} prescribed medication(s)`,
      date: pr.prescription_date,
      hospital: hospitalNames[pr.hospital_id] || pr.hospital_id,
      hospitalId: pr.hospital_id,
      verified: Boolean(pr.doctor_name && pr.hospital_id),
      verificationNote: pr.doctor_name ? `Signed by ${pr.doctor_name}` : "Prescriber missing",
    })),
    ...imaging.map((img) => ({
      id: img.id,
      kind: "Imaging Report",
      title: img.imaging_type || "Diagnostic Imaging",
      date: img.imaging_date || img.created_at,
      hospital: hospitalNames[img.hospital_id] || img.hospital_id,
      hospitalId: img.hospital_id,
      verified: Boolean(img.radiologist_name && img.hospital_id),
      verificationNote: img.radiologist_name
        ? `Reported by ${img.radiologist_name}`
        : "Radiologist signoff missing",
    })),
  ].sort((a, b) => (a.date < b.date ? 1 : -1));

  return (
    <div className="space-y-5">
      <Link
        href="/hospital/search"
        className="inline-flex items-center gap-2 text-xs font-semibold text-[#64748B] hover:text-[#2878C8]"
      >
        <ArrowLeft className="w-4 h-4" /> Back to Patient History Search
      </Link>

      {/* Unified Navy/Blue Patient Header Card */}
      <div className="bg-gradient-to-br from-[#173B67] to-[#2878C8] text-white rounded-2xl p-5 shadow-md flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <span className="font-mono text-white bg-white/15 border border-white/20 px-2.5 py-0.5 rounded-full font-bold text-xs uppercase tracking-wider">
            {patient.medi_relay_id}
          </span>
          <h1 className="font-headline text-xl font-bold mt-2 tracking-tight">
            Patient: {patient.full_name}
          </h1>
          <p className="text-xs text-[#EAF3FC] mt-0.5">
            {patient.gender} • Age {calculateAge(patient.date_of_birth)} • Blood {patient.blood_group} • Phone {patient.mobile_number}
          </p>
        </div>
        <button
          onClick={generateHandoff}
          className="bg-[#FFFFFF] text-[#173B67] hover:bg-[#EAF3FC] font-bold rounded-xl text-xs py-3 px-4 flex items-center justify-center gap-2 shadow-sm shrink-0 transition"
        >
          <Sparkles className="w-4 h-4 text-[#2878C8]" /> Generate AI Handoff Report
        </button>
      </div>

      {/* Unified 4 Tabs: Timeline | Summary | Gaps | Sources */}
      <div className="bg-[#FFFFFF] border border-[#DCE7F2] p-1 rounded-2xl grid grid-cols-4 gap-1 text-center text-xs font-semibold">
        {(
          [
            { key: "timeline", label: "Timeline" },
            { key: "summary", label: "Summary" },
            { key: "gaps", label: "Gaps" },
            { key: "sources", label: "Sources" },
          ] as const
        ).map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => setActiveTab(tab.key)}
            className={`py-2 rounded-xl transition ${
              activeTab === tab.key
                ? "bg-[#2878C8] text-white shadow-xs"
                : "text-[#64748B] hover:text-[#172B45]"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {activeTab === "timeline" && (
        <div className="bg-[#FFFFFF] border border-[#DCE7F2] rounded-2xl p-5 shadow-xs">
          <div className="relative pl-6 space-y-4">
            <div className="absolute left-2.5 top-2 bottom-2 w-0.5 bg-[#DCE7F2]" />
            {timeline.length === 0 ? (
              <p className="text-xs text-[#64748B]">No timeline entries recorded yet for this patient.</p>
            ) : (
              timeline.map((item, idx) => (
                <div key={item.id || idx} className="relative p-3.5 rounded-xl bg-[#F5F9FE] border border-[#DCE7F2] text-xs space-y-1">
                  <span className="absolute -left-[22px] top-4 w-2.5 h-2.5 rounded-full bg-[#2878C8] ring-4 ring-[#FFFFFF]" />
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[11px] font-semibold text-[#2878C8]">
                      {formatDate(item.event_date)}
                    </span>
                    <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-[#EAF3FC] text-[#173B67] border border-[#DCE7F2]">
                      {item.event_type.replace("_", " ")}
                    </span>
                  </div>
                  <p className="font-bold text-[#172B45]">{item.title}</p>
                  <p className="text-[#64748B]">{item.description}</p>
                  {item.hospital_id && (
                    <p className="text-[11px] text-[#64748B]">
                      Source: {hospitalNames[item.hospital_id] || item.hospital_id}
                    </p>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {activeTab === "summary" && (
        <div className="grid md:grid-cols-2 gap-4">
          <div className="bg-[#FFFFFF] border border-[#DCE7F2] rounded-2xl p-4 space-y-3 shadow-xs">
            <h3 className="font-headline font-bold text-sm text-[#172B45] flex items-center gap-2">
              <FileText className="w-4 h-4 text-[#2878C8]" /> Consultations ({consultations.length})
            </h3>
            <div className="space-y-2 max-h-80 overflow-y-auto">
              {consultations.length === 0 ? (
                <p className="text-xs text-[#64748B]">No consultations recorded.</p>
              ) : (
                consultations.map((c) => (
                  <div key={c.id} className="p-3 rounded-xl bg-[#F5F9FE] border border-[#DCE7F2] text-xs space-y-1">
                    <div className="flex justify-between font-bold text-[#172B45]">
                      <span>{c.diagnosis || "Consultation"}</span>
                      <span className="text-[10px] text-[#64748B] font-normal">{formatDate(c.consultation_date)}</span>
                    </div>
                    <p className="text-[#64748B]">
                      {c.doctor_name} • {hospitalNames[c.hospital_id] || c.hospital_id}
                    </p>
                    <p className="text-[#64748B] text-[11px]">{c.treatment_advice}</p>
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="bg-[#FFFFFF] border border-[#DCE7F2] rounded-2xl p-4 space-y-3 shadow-xs">
            <h3 className="font-headline font-bold text-sm text-[#172B45] flex items-center gap-2">
              <Pill className="w-4 h-4 text-[#173B67]" /> Prescriptions ({prescriptions.length})
            </h3>
            <div className="space-y-2 max-h-80 overflow-y-auto">
              {prescriptions.length === 0 ? (
                <p className="text-xs text-[#64748B]">No prescriptions recorded.</p>
              ) : (
                prescriptions.map((pr) => (
                  <div key={pr.id} className="p-3 rounded-xl bg-[#F5F9FE] border border-[#DCE7F2] text-xs space-y-1">
                    <div className="flex justify-between font-bold text-[#172B45]">
                      <span>{pr.doctor_name}</span>
                      <span className="text-[10px] text-[#64748B] font-normal">{formatDate(pr.prescription_date)}</span>
                    </div>
                    <p className="text-[10px] text-[#64748B]">{hospitalNames[pr.hospital_id] || pr.hospital_id}</p>
                    {pr.prescription_medicines?.map((m, i) => (
                      <p key={i} className="text-[#172B45] text-[11px]">
                        • {m.medicine_name} {m.dosage} ({m.frequency})
                      </p>
                    ))}
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="bg-[#FFFFFF] border border-[#DCE7F2] rounded-2xl p-4 space-y-3 shadow-xs">
            <h3 className="font-headline font-bold text-sm text-[#172B45] flex items-center gap-2">
              <Microscope className="w-4 h-4 text-[#2878C8]" /> Lab Reports ({labs.length})
            </h3>
            <div className="space-y-2 max-h-80 overflow-y-auto">
              {labs.length === 0 ? (
                <p className="text-xs text-[#64748B]">No laboratory reports recorded.</p>
              ) : (
                labs.map((l) => (
                  <div key={l.id} className="p-3 rounded-xl bg-[#F5F9FE] border border-[#DCE7F2] text-xs space-y-1">
                    <div className="flex justify-between font-bold text-[#172B45]">
                      <span>{l.test_name}</span>
                      <span className="text-[10px] text-[#64748B] font-normal">{formatDate(l.report_date)}</span>
                    </div>
                    <p className="text-[#64748B] text-[11px]">
                      {l.laboratory_name || hospitalNames[l.hospital_id] || l.hospital_id}
                    </p>
                    <p className="text-[#64748B] text-[11px]">{l.observations}</p>
                    <button
                      type="button"
                      onClick={() => openLabPreview(l)}
                      className="mt-1 inline-flex items-center gap-1 text-[11px] font-bold text-[#2878C8] hover:underline"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span>{l.document_url ? "Preview Report & Data" : "View Lab Parameters"}</span>
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="bg-[#FFFFFF] border border-[#DCE7F2] rounded-2xl p-4 space-y-3 shadow-xs">
            <h3 className="font-headline font-bold text-sm text-[#172B45] flex items-center gap-2">
              <ImageIcon className="w-4 h-4 text-[#173B67]" /> Imaging Reports ({imaging.length})
            </h3>
            <div className="space-y-2 max-h-80 overflow-y-auto">
              {imaging.length === 0 ? (
                <p className="text-xs text-[#64748B]">No imaging reports recorded.</p>
              ) : (
                imaging.map((img) => (
                  <div key={img.id} className="p-3 rounded-xl bg-[#F5F9FE] border border-[#DCE7F2] text-xs space-y-1">
                    <div className="flex justify-between font-bold text-[#172B45]">
                      <span>{img.imaging_type}</span>
                      <span className="text-[10px] text-[#64748B] font-normal">{formatDate(img.imaging_date)}</span>
                    </div>
                    <p className="text-[10px] text-[#64748B]">
                      {img.radiologist_name || "Radiologist"} • {hospitalNames[img.hospital_id] || img.hospital_id}
                    </p>
                    <p className="text-[#64748B] text-[11px]">{img.report_text}</p>
                    <button
                      type="button"
                      onClick={() => openImagingPreview(img)}
                      className="mt-1 inline-flex items-center gap-1 text-[11px] font-bold text-[#2878C8] hover:underline"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span>{img.document_url ? "Preview Scan Image" : "View Findings"}</span>
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {activeTab === "gaps" && (
        <div className="bg-[#FFFFFF] border border-[#DCE7F2] rounded-2xl p-5 shadow-xs space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="font-headline font-bold text-sm text-[#172B45] flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-600" />
              Clinical Documentation &amp; Missing Information Gaps
            </h3>
            <span className="text-[11px] font-mono font-bold text-[#173B67] bg-[#EAF3FC] border border-[#DCE7F2] px-2.5 py-0.5 rounded-full">
              {allGaps.length} Flag(s)
            </span>
          </div>

          {allGaps.length === 0 ? (
            <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-medium">
              No clinical documentation gaps detected across recorded tables.
            </div>
          ) : (
            <div className="space-y-2">
              {allGaps.map((gap) => (
                <div
                  key={gap}
                  className="p-3 rounded-xl bg-amber-50/70 border border-amber-200 text-amber-900 text-xs flex items-start gap-2"
                >
                  <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                  <span>{gap}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {activeTab === "sources" && (
        <div className="bg-[#FFFFFF] border border-[#DCE7F2] rounded-2xl p-5 shadow-xs space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="font-headline font-bold text-sm text-[#172B45] flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-[#2878C8]" />
              Record Provenance &amp; Source Verification
            </h3>
            <span className="text-[11px] text-[#64748B]">
              {sourceRecords.length} record(s)
            </span>
          </div>

          {sourceRecords.length === 0 ? (
            <p className="text-xs text-[#64748B]">No external source records found for this patient.</p>
          ) : (
            <div className="space-y-2.5">
              {sourceRecords.map((rec) => (
                <div
                  key={`${rec.kind}-${rec.id}`}
                  className="p-3.5 rounded-xl bg-[#F5F9FE] border border-[#DCE7F2] flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                >
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-2">
                      <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-[#EAF3FC] text-[#173B67] border border-[#DCE7F2]">
                        {rec.kind}
                      </span>
                      <span className="font-bold text-[#172B45]">{rec.title}</span>
                    </div>
                    <p className="text-[#64748B]">
                      Source: <strong className="text-[#172B45]">{rec.hospital}</strong> ({rec.hospitalId}) • {formatDate(rec.date)}
                    </p>
                    <p className="text-[11px] text-[#64748B]">{rec.verificationNote}</p>
                  </div>

                  <span
                    className={`inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-1 rounded-full border shrink-0 self-start sm:self-center ${
                      rec.verified
                        ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                        : "bg-amber-50 text-amber-800 border-amber-200"
                    }`}
                  >
                    {rec.verified ? (
                      <>
                        <ShieldCheck className="w-3.5 h-3.5" />
                        Verified Source
                      </>
                    ) : (
                      <>
                        <ShieldAlert className="w-3.5 h-3.5" />
                        Unverified
                      </>
                    )}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Handoff Modal */}
      <Modal open={handoffOpen} onClose={() => setHandoffOpen(false)} title="AI Clinical Handoff Report">
        {handoffLoading ? (
          <div className="p-8 text-center">
            <Spinner className="w-8 h-8 text-[#2878C8] mx-auto" />
            <p className="text-xs text-[#64748B] mt-2 font-medium">Synthesizing clinical timeline with AI...</p>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="bg-[#F5F9FE] border border-[#DCE7F2] text-[#172B45] p-4 rounded-xl font-mono text-xs whitespace-pre-wrap max-h-96 overflow-y-auto leading-relaxed">
              {handoffText}
            </div>
            <div className="flex justify-end gap-2">
              <button onClick={copySummary} className="btn-secondary text-xs">
                {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                {copied ? "Copied" : "Copy Report"}
              </button>
              <button onClick={() => window.print()} className="bg-[#2878C8] hover:bg-[#173B67] text-white font-semibold px-4 py-2 rounded-xl text-xs flex items-center gap-1.5 transition">
                <Printer className="w-3.5 h-3.5" /> Print
              </button>
            </div>
          </div>
        )}
      </Modal>

      <DocumentPreviewModal
        isOpen={previewOpen}
        onClose={() => setPreviewOpen(false)}
        title={previewData.title}
        documentUrl={previewData.url}
        date={previewData.date}
        hospitalOrLabName={previewData.facility}
        extractedParameters={previewData.parameters}
        observations={previewData.observations}
      />
    </div>
  );
}
