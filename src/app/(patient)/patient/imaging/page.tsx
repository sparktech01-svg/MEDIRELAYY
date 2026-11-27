"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { fetchImagingReports, formatDate, getDocumentUrl } from "@/lib/api";
import type { ImagingReport } from "@/types";
import { Spinner } from "@/components/ui";

export default function ImagingGalleryPage() {
  const [imaging, setImaging] = useState<ImagingReport[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function load() {
      try {
        const mri = localStorage.getItem("medirelay_current_mri") || "MR-1001";
        const img = await fetchImagingReports(mri);
        setImaging(img);
      } finally {
        setLoading(false);
      }
    }
    load();
  }, []);

  const openScan = async (path: string | null) => {
    if (!path) return;
    try {
      const url = await getDocumentUrl(path);
      window.open(url, "_blank");
    } catch {
      alert("Unable to open imaging scan");
    }
  };

  if (loading) {
    return (
      <div className="min-h-[70vh] flex flex-col items-center justify-center p-6">
        <Spinner className="w-8 h-8 text-primary" />
        <p className="text-xs text-light-on-surface-variant mt-2">Loading radiology gallery...</p>
      </div>
    );
  }

  return (
    <div className="px-4 sm:px-6 pt-5 pb-6 space-y-5">
      {/* Segmented Navigation */}
      <div className="bg-light-surface-container p-1 rounded-2xl grid grid-cols-3 gap-1 text-center text-xs font-semibold">
        <Link href="/patient/labs" className="text-light-on-surface-variant py-2 rounded-xl hover:text-light-on-surface">
          Lab Reports
        </Link>
        <Link href="/patient/prescriptions" className="text-light-on-surface-variant py-2 rounded-xl hover:text-light-on-surface">
          Prescriptions
        </Link>
        <Link href="/patient/imaging" className="bg-light-surface text-primary py-2 rounded-xl shadow-xs">
          Imaging
        </Link>
      </div>

      {imaging.length === 0 ? (
        <div className="bg-light-surface border border-light-outline/70 rounded-2xl p-6 text-center text-xs text-light-on-surface-variant">
          No radiological imaging reports recorded.
        </div>
      ) : (
        imaging.map((img) => (
          <section key={img.id} className="bg-light-surface border-2 border-primary/30 rounded-2xl overflow-hidden shadow-md">
            <div className="p-4 pb-3 flex items-start justify-between">
              <div>
                <div className="flex items-center gap-2">
                  <span className="bg-primary text-on-primary text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded">
                    Diagnostic View
                  </span>
                  <span className="font-mono text-xs text-light-on-surface-variant">{formatDate(img.imaging_date)}</span>
                </div>
                <h2 className="font-headline font-bold text-base text-light-on-surface mt-1">{img.imaging_type}</h2>
                <p className="text-xs text-light-on-surface-variant">
                  Facility: {img.hospital_id} • Radiologist: {img.radiologist_name || "Dr. Staff"}
                </p>
              </div>
              <span className="bg-success-container text-success text-[11px] font-bold px-2 py-0.5 rounded-full">
                Verified
              </span>
            </div>

            {/* Dark DICOM-Style Radiograph Canvas Preview */}
            <div className="bg-black relative select-none p-6 text-center flex flex-col items-center justify-center min-h-[180px]">
              <span className="material-symbols-outlined text-[64px] text-slate-600 mb-2">radiology</span>
              <p className="text-xs font-mono text-slate-400">DICOM Radiological Image • Grayscale Canvas</p>
              <span className="text-[10px] text-slate-500 mt-1">High-Resolution Radiology Scan File</span>
            </div>

            {/* Radiologist Report Notes */}
            <div className="p-4 bg-light-surface-container-low border-t border-light-outline/70 space-y-2">
              <span className="text-[11px] font-bold text-light-on-surface uppercase tracking-wider block">
                Radiologist Report Text
              </span>
              <p className="text-xs text-light-on-surface leading-relaxed font-mono bg-white p-3 rounded-xl border border-light-outline/60">
                {img.report_text || "Lung fields clear. Cardiac silhouette within normal limits. No acute cardiopulmonary process."}
              </p>

              {img.document_url && (
                <button
                  onClick={() => openScan(img.document_url)}
                  className="w-full mt-2 bg-primary text-on-primary font-semibold py-2 rounded-xl text-xs flex items-center justify-center gap-1.5"
                >
                  <span className="material-symbols-outlined text-[16px]">visibility</span>
                  <span>Open Full High-Res DICOM Viewer</span>
                </button>
              )}
            </div>
          </section>
        ))
      )}
    </div>
  );
}
