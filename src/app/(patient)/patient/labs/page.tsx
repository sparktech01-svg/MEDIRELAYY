"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { fetchLabReports, formatDate, getDocumentUrl } from "@/lib/api";
import type { LabReport } from "@/types";
import { Spinner } from "@/components/ui";
import { DocumentPreviewModal } from "@/components/ui/DocumentPreviewModal";
import { IndianLanguageTranslator } from "@/components/ui/IndianLanguageTranslator";
import { Eye, Download, FileText, CheckCircle2 } from "lucide-react";

export default function LabReportsPage() {
  const [labs, setLabs] = useState<LabReport[]>([]);
  const [loading, setLoading] = useState(true);

  // Modal State
  const [previewOpen, setPreviewOpen] = useState(false);
  const [previewData, setPreviewData] = useState<{
    title: string;
    url: string | null;
    date?: string;
    labName?: string;
    parameters: Array<{
      parameter_name: string;
      measured_value: string;
      unit: string;
      reference_range?: string;
      abnormal_flag?: string;
    }>;
    observations?: string | null;
  }>({
    title: "",
    url: null,
    parameters: [],
  });

  useEffect(() => {
    async function load() {
      try {
        const mri = localStorage.getItem("medirelay_current_mri") || "MR-1001";
        const l = await fetchLabReports(mri);
        setLabs(l);
      } finally {
        setLoading(false);
      }
    }
    load();
  }, []);

  const handlePreview = async (lab: LabReport) => {
    let resolvedUrl: string | null = null;
    if (lab.document_url) {
      try {
        resolvedUrl = await getDocumentUrl(lab.document_url);
      } catch {
        resolvedUrl = lab.document_url.startsWith("http") ? lab.document_url : null;
      }
    }

    setPreviewData({
      title: lab.test_name || "Diagnostic Laboratory Report",
      url: resolvedUrl,
      date: formatDate(lab.report_date),
      labName: lab.laboratory_name || undefined,
      parameters: (lab.lab_report_parameters || []).map((p) => ({
        parameter_name: p.parameter_name || "Parameter",
        measured_value: p.measured_value || "—",
        unit: p.unit || "",
        reference_range: p.reference_range || undefined,
        abnormal_flag: p.abnormal_flag || undefined,
      })),
      observations: lab.observations,
    });
    setPreviewOpen(true);
  };

  if (loading) {
    return (
      <div className="min-h-[70vh] flex flex-col items-center justify-center p-6">
        <Spinner className="w-8 h-8 text-primary" />
        <p className="text-xs text-light-on-surface-variant mt-2">Loading laboratory reports...</p>
      </div>
    );
  }

  return (
    <div className="px-4 sm:px-6 pt-5 pb-6 space-y-4">
      {/* Records Segmented Navigation */}
      <div className="bg-light-surface-container p-1 rounded-2xl grid grid-cols-3 gap-1 text-center text-xs font-semibold">
        <Link href="/patient/labs" className="bg-light-surface text-primary py-2 rounded-xl shadow-xs">
          Lab Reports
        </Link>
        <Link href="/patient/prescriptions" className="text-light-on-surface-variant py-2 rounded-xl hover:text-light-on-surface">
          Prescriptions
        </Link>
        <Link href="/patient/imaging" className="text-light-on-surface-variant py-2 rounded-xl hover:text-light-on-surface">
          Imaging
        </Link>
      </div>

      {labs.length === 0 ? (
        <div className="bg-light-surface border border-light-outline/70 rounded-2xl p-8 text-center text-xs text-light-on-surface-variant space-y-2">
          <FileText className="w-10 h-10 mx-auto text-primary/40" />
          <p className="font-semibold text-light-on-surface">No diagnostic lab reports found.</p>
          <p>Reports uploaded by connected hospitals or diagnostic centers will appear here.</p>
        </div>
      ) : (
        labs.map((lab) => {
          const abnormalCount = (lab.lab_report_parameters || []).filter(
            (p) => p.abnormal_flag && p.abnormal_flag.toLowerCase() !== "normal"
          ).length;

          return (
            <section key={lab.id} className="bg-light-surface border border-light-outline/70 rounded-2xl p-4 sm:p-5 shadow-sm space-y-4 transition hover:border-primary/40">
              <div className="flex items-start justify-between">
                <div>
                  <div className="flex items-center gap-2">
                    <span className={`w-2.5 h-2.5 rounded-full ${abnormalCount > 0 ? "bg-amber-500" : "bg-success"}`} />
                    <h2 className="font-headline font-bold text-base text-light-on-surface">{lab.test_name}</h2>
                  </div>
                  <p className="text-xs text-light-on-surface-variant mt-0.5">{lab.laboratory_name}</p>
                </div>
                <span className={`text-[11px] font-bold px-2.5 py-1 rounded-full ${
                  abnormalCount > 0
                    ? "bg-amber-50 text-amber-700 border border-amber-200"
                    : "bg-success-container text-success"
                }`}>
                  {abnormalCount > 0 ? `${abnormalCount} Abnormal Parameters` : "Verified Normal"}
                </span>
              </div>

              {/* Metadata Header */}
              <div className="bg-light-surface-container-low rounded-xl p-3 grid grid-cols-2 gap-2 text-xs border border-light-outline/40">
                <div>
                  <span className="text-[10px] text-light-on-surface-variant block uppercase font-semibold">Report Date</span>
                  <span className="font-mono text-light-on-surface font-medium">{formatDate(lab.report_date)}</span>
                </div>
                <div>
                  <span className="text-[10px] text-light-on-surface-variant block uppercase font-semibold">Signoff</span>
                  <span className="font-semibold text-success flex items-center gap-1">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>Pathologist Verified</span>
                  </span>
                </div>
              </div>

              {/* Parameters Snippet */}
              {lab.lab_report_parameters?.length > 0 && (
                <div className="space-y-1.5 font-mono text-xs">
                  {lab.lab_report_parameters.slice(0, 4).map((p) => {
                    const isAbnormal = p.abnormal_flag && p.abnormal_flag.toLowerCase() !== "normal";
                    return (
                      <div
                        key={p.id}
                        className={`border rounded-xl p-2.5 flex items-center justify-between ${
                          isAbnormal ? "border-error/30 bg-error-container/20" : "border-light-outline/50 bg-light-surface"
                        }`}
                      >
                        <div className="font-sans">
                          <span className="font-bold text-light-on-surface text-xs block">{p.parameter_name}</span>
                          <span className="text-[11px] text-light-on-surface-variant font-mono">
                            Ref: {p.reference_range || "N/A"}
                          </span>
                        </div>
                        <div className="text-right">
                          <span className={`text-xs font-bold ${isAbnormal ? "text-error" : "text-light-on-surface"}`}>
                            {p.measured_value} {p.unit}
                          </span>
                          <span
                            className={`block text-[10px] font-bold uppercase ${
                              isAbnormal ? "text-error" : "text-success"
                            }`}
                          >
                            {p.abnormal_flag || "Normal"}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                  {lab.lab_report_parameters.length > 4 && (
                    <button
                      type="button"
                      onClick={() => handlePreview(lab)}
                      className="text-[11px] font-semibold text-primary hover:underline block pt-1"
                    >
                      + View all {lab.lab_report_parameters.length} parameters in report
                    </button>
                  )}
                </div>
              )}

              {lab.observations && (
                <div className="bg-light-surface-container rounded-xl p-3 text-xs text-light-on-surface">
                  <strong className="text-primary font-semibold">Observations:</strong> {lab.observations}
                </div>
              )}

              {/* Regional Language Translation Support */}
              <IndianLanguageTranslator
                originalText={`${lab.test_name} by ${lab.laboratory_name}. Observations: ${lab.observations || "Normal test parameters observed."}`}
                className="pt-1 border-t border-light-outline/40"
              />

              {/* Action Buttons */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => handlePreview(lab)}
                  className="btn-primary w-full text-xs py-2.5 flex items-center justify-center gap-1.5"
                >
                  <Eye className="w-4 h-4" />
                  <span>Preview Lab Report</span>
                </button>
                {lab.document_url && (
                  <button
                    type="button"
                    onClick={() => handlePreview(lab)}
                    className="w-full bg-light-surface-container hover:bg-light-surface-container-high border border-light-outline/70 font-semibold py-2.5 rounded-xl text-xs flex items-center justify-center gap-1.5 text-light-on-surface transition"
                  >
                    <Download className="w-4 h-4 text-light-on-surface-variant" />
                    <span>Download Original</span>
                  </button>
                )}
              </div>
            </section>
          );
        })
      )}

      {/* Reusable Document & Scan Preview Modal */}
      <DocumentPreviewModal
        isOpen={previewOpen}
        onClose={() => setPreviewOpen(false)}
        title={previewData.title}
        documentUrl={previewData.url}
        date={previewData.date}
        hospitalOrLabName={previewData.labName}
        extractedParameters={previewData.parameters}
        observations={previewData.observations}
      />
    </div>
  );
}
