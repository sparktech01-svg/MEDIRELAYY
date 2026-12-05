"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { fetchImagingReports, formatDate, getDocumentUrl } from "@/lib/api";
import type { ImagingReport } from "@/types";
import { Spinner } from "@/components/ui";
import { DocumentPreviewModal } from "@/components/ui/DocumentPreviewModal";
import { IndianLanguageTranslator } from "@/components/ui/IndianLanguageTranslator";
import { Eye, Download, Image as ImageIcon, Sparkles } from "lucide-react";

export default function ImagingGalleryPage() {
  const [imaging, setImaging] = useState<ImagingReport[]>([]);
  const [loading, setLoading] = useState(true);

  // Modal Preview State
  const [previewOpen, setPreviewOpen] = useState(false);
  const [previewData, setPreviewData] = useState<{
    title: string;
    url: string | null;
    date?: string;
    facility?: string;
    observations?: string | null;
  }>({
    title: "",
    url: null,
  });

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

  const handlePreview = async (img: ImagingReport) => {
    let resolvedUrl: string | null = null;
    if (img.document_url) {
      try {
        resolvedUrl = await getDocumentUrl(img.document_url);
      } catch {
        resolvedUrl = img.document_url.startsWith("http") ? img.document_url : null;
      }
    }

    setPreviewData({
      title: `${img.imaging_type || "Radiology Scan"}`,
      url: resolvedUrl,
      date: formatDate(img.imaging_date),
      facility: `Facility: ${img.hospital_id} • Radiologist: ${img.radiologist_name || "Clinical Radiologist"}`,
      observations: img.report_text || "Radiological examination complete.",
    });
    setPreviewOpen(true);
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
        <div className="bg-light-surface border border-light-outline/70 rounded-2xl p-8 text-center text-xs text-light-on-surface-variant space-y-2">
          <ImageIcon className="w-10 h-10 mx-auto text-primary/40" />
          <p className="font-semibold text-light-on-surface">No radiological imaging reports recorded.</p>
          <p>X-rays, MRI, CT scans, and Ultrasounds performed at partner hospitals will be accessible here.</p>
        </div>
      ) : (
        imaging.map((img) => (
          <section key={img.id} className="bg-light-surface border border-light-outline/70 rounded-2xl overflow-hidden shadow-sm hover:border-primary/40 transition">
            <div className="p-4 pb-3 flex items-start justify-between">
              <div>
                <div className="flex items-center gap-2">
                  <span className="bg-primary text-on-primary text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded">
                    Diagnostic Scan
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

            {/* Interactive Preview Canvas */}
            <div
              onClick={() => handlePreview(img)}
              className="bg-slate-900 group relative select-none p-6 text-center flex flex-col items-center justify-center min-h-[180px] cursor-pointer hover:bg-slate-800 transition"
            >
              <div className="w-14 h-14 rounded-2xl bg-white/10 group-hover:bg-primary/20 flex items-center justify-center mb-2 transition">
                <ImageIcon className="w-8 h-8 text-slate-300 group-hover:text-primary transition" />
              </div>
              <p className="text-xs font-mono text-slate-300 font-semibold">
                Click to Open High-Resolution Imaging Preview
              </p>
              <span className="text-[10px] text-slate-400 mt-1">
                Supports Zoom (300%), Rotation & Full-Screen Analysis
              </span>

              <div className="mt-3 px-3 py-1 rounded-full bg-white/10 group-hover:bg-primary text-white text-[11px] font-semibold flex items-center gap-1.5 transition">
                <Eye className="w-3.5 h-3.5" />
                <span>Open Diagnostic Viewer</span>
              </div>
            </div>

            {/* Findings & Notes */}
            <div className="p-4 space-y-3 bg-light-surface">
              {img.report_text && (
                <div className="bg-light-surface-container rounded-xl p-3 text-xs text-light-on-surface">
                  <strong className="text-primary font-semibold">Radiologist Report:</strong> {img.report_text}
                </div>
              )}

              <IndianLanguageTranslator
                originalText={`${img.imaging_type || "Radiology Scan"}: ${img.report_text || "Examination completed."}`}
                className="pt-1 border-t border-light-outline/40"
              />

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => handlePreview(img)}
                  className="btn-primary w-full text-xs py-2.5 flex items-center justify-center gap-1.5"
                >
                  <Eye className="w-4 h-4" />
                  <span>Interactive Scan Viewer</span>
                </button>
                {img.document_url && (
                  <button
                    type="button"
                    onClick={() => handlePreview(img)}
                    className="w-full bg-light-surface-container hover:bg-light-surface-container-high border border-light-outline/70 font-semibold py-2.5 rounded-xl text-xs flex items-center justify-center gap-1.5 text-light-on-surface transition"
                  >
                    <Download className="w-4 h-4 text-light-on-surface-variant" />
                    <span>Download Scan File</span>
                  </button>
                )}
              </div>
            </div>
          </section>
        ))
      )}

      {/* Reusable Document Preview Modal */}
      <DocumentPreviewModal
        isOpen={previewOpen}
        onClose={() => setPreviewOpen(false)}
        title={previewData.title}
        documentUrl={previewData.url}
        date={previewData.date}
        hospitalOrLabName={previewData.facility}
        observations={previewData.observations}
      />
    </div>
  );
}
