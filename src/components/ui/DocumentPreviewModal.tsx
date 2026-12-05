"use client";

import React, { useState, useEffect } from "react";
import {
  X,
  ZoomIn,
  ZoomOut,
  RotateCw,
  Download,
  ExternalLink,
  FileText,
  Image as ImageIcon,
  AlertCircle,
  FileCheck,
} from "lucide-react";

interface ExtractedParam {
  parameter_name: string;
  measured_value: string;
  unit: string;
  reference_range?: string;
  abnormal_flag?: string;
}

interface DocumentPreviewModalProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  documentUrl: string | null;
  fileName?: string;
  date?: string;
  hospitalOrLabName?: string;
  extractedParameters?: ExtractedParam[];
  observations?: string | null;
}

export function DocumentPreviewModal({
  isOpen,
  onClose,
  title,
  documentUrl,
  fileName = "document",
  date,
  hospitalOrLabName,
  extractedParameters = [],
  observations,
}: DocumentPreviewModalProps) {
  const [scale, setScale] = useState(1);
  const [rotation, setRotation] = useState(0);
  const [activeTab, setActiveTab] = useState<"preview" | "parameters">("preview");
  const [imgError, setImgError] = useState(false);

  useEffect(() => {
    // Reset view settings when modal opens
    if (isOpen) {
      setScale(1);
      setRotation(0);
      setActiveTab("preview");
      setImgError(false);
    }
  }, [isOpen, documentUrl]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && isOpen) {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const isPdf =
    documentUrl?.toLowerCase().includes(".pdf") ||
    fileName?.toLowerCase().endsWith(".pdf");

  const handleZoomIn = () => setScale((s) => Math.min(s + 0.25, 3));
  const handleZoomOut = () => setScale((s) => Math.max(s - 0.25, 0.5));
  const handleRotate = () => setRotation((r) => (r + 90) % 360);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-slate-900/80 backdrop-blur-sm animate-in fade-in duration-200">
      <div className="relative w-full max-w-5xl h-[90vh] bg-light-surface rounded-2xl shadow-2xl border border-light-outline/40 flex flex-col overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-light-outline/40 bg-light-surface-container-low shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-primary-container text-primary flex items-center justify-center">
              {isPdf ? <FileText className="w-5 h-5" /> : <ImageIcon className="w-5 h-5" />}
            </div>
            <div>
              <h3 className="font-headline font-bold text-sm text-light-on-surface line-clamp-1">
                {title}
              </h3>
              <div className="flex items-center gap-2 text-[11px] text-light-on-surface-variant font-medium">
                {hospitalOrLabName && <span>{hospitalOrLabName}</span>}
                {hospitalOrLabName && date && <span>•</span>}
                {date && <span>{date}</span>}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {/* Tab Switcher for reports with extracted data */}
            {extractedParameters.length > 0 && (
              <div className="flex bg-light-surface-container p-0.5 rounded-xl border border-light-outline/40 mr-2 text-xs font-semibold">
                <button
                  type="button"
                  onClick={() => setActiveTab("preview")}
                  className={`px-3 py-1 rounded-lg transition ${
                    activeTab === "preview"
                      ? "bg-light-surface text-primary shadow-xs"
                      : "text-light-on-surface-variant hover:text-light-on-surface"
                  }`}
                >
                  Document
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab("parameters")}
                  className={`px-3 py-1 rounded-lg transition flex items-center gap-1 ${
                    activeTab === "parameters"
                      ? "bg-light-surface text-primary shadow-xs"
                      : "text-light-on-surface-variant hover:text-light-on-surface"
                  }`}
                >
                  <FileCheck className="w-3.5 h-3.5" />
                  <span>Data ({extractedParameters.length})</span>
                </button>
              </div>
            )}

            {documentUrl && (
              <>
                <a
                  href={documentUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="p-2 rounded-xl text-light-on-surface-variant hover:text-primary hover:bg-light-surface-container transition"
                  title="Open Original in New Tab"
                >
                  <ExternalLink className="w-4 h-4" />
                </a>
                <a
                  href={documentUrl}
                  download={fileName}
                  className="p-2 rounded-xl text-light-on-surface-variant hover:text-primary hover:bg-light-surface-container transition"
                  title="Download File"
                >
                  <Download className="w-4 h-4" />
                </a>
              </>
            )}

            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-xl text-light-on-surface-variant hover:text-error hover:bg-error-container/40 transition"
              title="Close (Esc)"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Content Area */}
        <div className="flex-1 bg-slate-950/5 relative overflow-hidden flex flex-col">
          {activeTab === "preview" ? (
            <>
              {/* Document View Toolbar (only for images or previewable docs) */}
              {!isPdf && documentUrl && (
                <div className="absolute top-3 right-4 z-10 flex items-center gap-1 bg-white/90 backdrop-blur-md px-2 py-1.5 rounded-xl border border-slate-200/80 shadow-sm text-xs text-slate-700">
                  <button
                    type="button"
                    onClick={handleZoomIn}
                    className="p-1 hover:bg-slate-100 rounded-lg transition"
                    title="Zoom In"
                  >
                    <ZoomIn className="w-4 h-4" />
                  </button>
                  <span className="text-[11px] font-mono px-1 font-semibold">{Math.round(scale * 100)}%</span>
                  <button
                    type="button"
                    onClick={handleZoomOut}
                    className="p-1 hover:bg-slate-100 rounded-lg transition"
                    title="Zoom Out"
                  >
                    <ZoomOut className="w-4 h-4" />
                  </button>
                  <div className="w-[1px] h-3 bg-slate-200 mx-1" />
                  <button
                    type="button"
                    onClick={handleRotate}
                    className="p-1 hover:bg-slate-100 rounded-lg transition"
                    title="Rotate 90°"
                  >
                    <RotateCw className="w-4 h-4" />
                  </button>
                </div>
              )}

              {/* Viewer Canvas */}
              <div className="flex-1 overflow-auto flex items-center justify-center p-4">
                {!documentUrl ? (
                  <div className="text-center p-8 text-light-on-surface-variant max-w-sm">
                    <AlertCircle className="w-10 h-10 mx-auto text-amber-500 mb-2 opacity-80" />
                    <p className="text-xs font-semibold">No digital document attached to this record.</p>
                    <p className="text-[11px] mt-1 text-light-on-surface-variant/70">
                      Diagnostics or prescriptions recorded directly by hospital staff without an uploaded scan will display structured parameters only.
                    </p>
                  </div>
                ) : isPdf ? (
                  <iframe
                    src={`${documentUrl}#toolbar=1&navpanes=0`}
                    title={title}
                    className="w-full h-full rounded-lg border border-slate-200 bg-white"
                  />
                ) : imgError ? (
                  <div className="text-center p-8 text-light-on-surface-variant max-w-sm space-y-2">
                    <AlertCircle className="w-10 h-10 mx-auto text-amber-500 opacity-80" />
                    <p className="text-xs font-semibold text-light-on-surface">
                      Could not render image preview inline.
                    </p>
                    <p className="text-[11px] text-light-on-surface-variant/80">
                      Make sure the Supabase <code className="font-mono">medical-documents</code> bucket is public and the file was uploaded successfully.
                    </p>
                    <a
                      href={documentUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-primary text-white text-xs font-semibold"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      <span>Open File Directly</span>
                    </a>
                  </div>
                ) : (
                  <div
                    className="transition-transform duration-200 ease-out origin-center"
                    style={{
                      transform: `scale(${scale}) rotate(${rotation}deg)`,
                    }}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={documentUrl}
                      alt={title}
                      onError={() => setImgError(true)}
                      className="max-h-[75vh] w-auto object-contain rounded-lg shadow-md border border-slate-200/60"
                    />
                  </div>
                )}
              </div>
            </>
          ) : (
            /* Parameters Tab */
            <div className="flex-1 overflow-y-auto p-6 space-y-5 bg-light-surface">
              {observations && (
                <div className="p-3.5 rounded-xl bg-primary-container/40 border border-primary/20 text-xs">
                  <span className="font-bold text-primary block mb-0.5">Clinical Observations</span>
                  <p className="text-light-on-surface font-medium">{observations}</p>
                </div>
              )}

              <div>
                <h4 className="text-xs font-bold uppercase tracking-wider text-primary mb-3">
                  Verified Diagnostic Parameters
                </h4>
                <div className="border border-light-outline/50 rounded-xl overflow-hidden divide-y divide-light-outline/40">
                  <div className="grid grid-cols-12 bg-light-surface-container py-2.5 px-4 text-[11px] font-bold text-light-on-surface-variant uppercase tracking-wider">
                    <div className="col-span-5">Investigation</div>
                    <div className="col-span-3">Result</div>
                    <div className="col-span-2">Reference</div>
                    <div className="col-span-2 text-right">Status</div>
                  </div>
                  {extractedParameters.map((param, idx) => {
                    const isAbnormal =
                      param.abnormal_flag && param.abnormal_flag.toLowerCase() !== "normal";
                    return (
                      <div
                        key={idx}
                        className={`grid grid-cols-12 py-2.5 px-4 text-xs font-medium items-center ${
                          isAbnormal ? "bg-error-container/20" : "hover:bg-slate-50"
                        }`}
                      >
                        <div className="col-span-5 font-semibold text-light-on-surface">
                          {param.parameter_name}
                        </div>
                        <div className="col-span-3 font-mono font-bold text-primary">
                          {param.measured_value} {param.unit}
                        </div>
                        <div className="col-span-2 text-[11px] text-light-on-surface-variant font-mono">
                          {param.reference_range || "—"}
                        </div>
                        <div className="col-span-2 text-right">
                          <span
                            className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-bold ${
                              isAbnormal
                                ? "bg-error text-white"
                                : "bg-success-container text-success font-semibold"
                            }`}
                          >
                            {param.abnormal_flag || "Normal"}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
