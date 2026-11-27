"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { fetchLabReports, formatDate, getDocumentUrl } from "@/lib/api";
import type { LabReport } from "@/types";
import { Spinner } from "@/components/ui";

export default function LabReportsPage() {
  const [labs, setLabs] = useState<LabReport[]>([]);
  const [loading, setLoading] = useState(true);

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

  const openDoc = async (path: string | null) => {
    if (!path) return;
    try {
      const url = await getDocumentUrl(path);
      window.open(url, "_blank");
    } catch {
      alert("Unable to open lab document");
    }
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
        <div className="bg-light-surface border border-light-outline/70 rounded-2xl p-6 text-center text-xs text-light-on-surface-variant">
          No diagnostic lab reports found.
        </div>
      ) : (
        labs.map((lab) => (
          <section key={lab.id} className="bg-light-surface border-2 border-primary/30 rounded-2xl p-4 shadow-md space-y-4">
            <div className="flex items-start justify-between">
              <div>
                <div className="flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-success" />
                  <h2 className="font-headline font-bold text-base text-light-on-surface">{lab.test_name}</h2>
                </div>
                <p className="text-xs text-light-on-surface-variant mt-1">{lab.laboratory_name}</p>
              </div>
              <span className="bg-success-container text-success text-[11px] font-bold px-2.5 py-1 rounded-full">
                Verified Normal
              </span>
            </div>

            {/* Metadata Header */}
            <div className="bg-light-surface-container-low rounded-xl p-3 grid grid-cols-2 gap-2 text-xs border border-light-outline/50">
              <div>
                <span className="text-[10px] text-light-on-surface-variant block uppercase font-semibold">Report Date</span>
                <span className="font-mono text-light-on-surface">{formatDate(lab.report_date)}</span>
              </div>
              <div>
                <span className="text-[10px] text-light-on-surface-variant block uppercase font-semibold">Status</span>
                <span className="font-semibold text-success">Clinical Signoff Complete</span>
              </div>
            </div>

            {/* Parameters Table */}
            {lab.lab_report_parameters?.length > 0 && (
              <div>
                <div className="flex items-center justify-between mb-2">
                  <h3 className="text-xs font-bold text-light-on-surface uppercase tracking-wider">Measured Parameters</h3>
                  <span className="text-[11px] text-light-on-surface-variant font-medium">Biological Ranges</span>
                </div>

                <div className="space-y-2 font-mono text-xs">
                  {lab.lab_report_parameters.map((p) => {
                    const isAbnormal = p.abnormal_flag && p.abnormal_flag !== "normal";
                    return (
                      <div
                        key={p.id}
                        className={`bg-white border rounded-xl p-2.5 flex items-center justify-between ${
                          isAbnormal ? "border-error/40 bg-error-container/20" : "border-light-outline/70"
                        }`}
                      >
                        <div className="font-sans">
                          <span className="font-bold text-light-on-surface text-xs block">{p.parameter_name}</span>
                          <span className="text-[11px] text-light-on-surface-variant font-mono">
                            Ref: {p.reference_range || "N/A"}
                          </span>
                        </div>
                        <div className="text-right">
                          <span className={`text-sm font-bold ${isAbnormal ? "text-error" : "text-light-on-surface"}`}>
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
                </div>
              </div>
            )}

            {lab.observations && (
              <div className="bg-light-surface-container rounded-xl p-3 text-xs text-light-on-surface">
                <strong>Pathologist Notes:</strong> {lab.observations}
              </div>
            )}

            {lab.document_url && (
              <button
                onClick={() => openDoc(lab.document_url)}
                className="w-full bg-primary text-on-primary font-semibold py-2.5 rounded-xl text-xs flex items-center justify-center gap-1.5 shadow-xs"
              >
                <span className="material-symbols-outlined text-[18px]">download</span>
                <span>Download Verified Lab PDF</span>
              </button>
            )}
          </section>
        ))
      )}
    </div>
  );
}
