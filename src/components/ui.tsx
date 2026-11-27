"use client";

import React, { type ReactNode } from "react";
import { Loader2, AlertCircle, X } from "lucide-react";

export function Spinner({ className = "w-5 h-5" }: { className?: string }) {
  return <Loader2 className={`animate-spin text-primary-600 ${className}`} />;
}

export function FullScreenSpinner({ label = "Loading MediRelay..." }: { label?: string }) {
  return (
    <div className="flex-1 min-h-[50vh] flex flex-col items-center justify-center gap-3 p-6">
      <Loader2 className="w-8 h-8 animate-spin text-primary-600" />
      <p className="text-sm text-slate-500 font-medium">{label}</p>
    </div>
  );
}

export function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon?: ReactNode;
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <div className="card text-center py-10 px-6 flex flex-col items-center justify-center">
      {icon && <div className="text-slate-400 mb-3">{icon}</div>}
      <h3 className="text-base font-semibold text-slate-800">{title}</h3>
      {description && <p className="text-sm text-slate-500 mt-1 max-w-xs">{description}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function ErrorState({
  message,
  onRetry,
}: {
  message: string;
  onRetry?: () => void;
}) {
  return (
    <div className="card border-error-100 bg-error-50/50 p-6 text-center flex flex-col items-center">
      <AlertCircle className="w-8 h-8 text-error-500 mb-2" />
      <h4 className="text-sm font-semibold text-error-700">Something went wrong</h4>
      <p className="text-xs text-error-600 mt-1 max-w-sm">{message}</p>
      {onRetry && (
        <button onClick={onRetry} className="btn-secondary mt-3 text-xs py-1.5 px-3">
          Try again
        </button>
      )}
    </div>
  );
}

export function Modal({
  open,
  onClose,
  title,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
}) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-slate-900/45 backdrop-blur-sm animate-fade-in"
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div className="w-full max-w-lg bg-white rounded-t-3xl sm:rounded-2xl p-6 shadow-2xl animate-slide-up max-h-[90vh] flex flex-col border border-light-outline/60">
        <div className="flex items-center justify-between pb-4 border-b border-slate-100">
          <h3 className="text-base font-headline font-bold text-slate-900">{title}</h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-400 hover:text-slate-600 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="overflow-y-auto flex-1 pt-4">{children}</div>
      </div>
    </div>
  );
}

export function Toast({
  message,
  type = "success",
}: {
  message: string;
  type?: "success" | "error" | "info";
}) {
  const bg =
    type === "error"
      ? "bg-error-600 text-white"
      : type === "info"
      ? "bg-slate-900 text-white"
      : "bg-success-600 text-white";

  return (
    <div
      className={`fixed bottom-20 left-1/2 -translate-x-1/2 z-50 px-4 py-2.5 rounded-xl shadow-lg text-sm font-medium animate-slide-up ${bg}`}
    >
      {message}
    </div>
  );
}

export function StatCard({
  icon,
  label,
  value,
  color = "blue",
}: {
  icon: ReactNode;
  label: string;
  value: string | number;
  color?: "blue" | "green" | "amber" | "red" | "cyan";
}) {
  const colorMap = {
    blue: "bg-primary-50 text-primary-600",
    green: "bg-success-50 text-success-600",
    amber: "bg-warning-50 text-warning-600",
    red: "bg-error-50 text-error-600",
    cyan: "bg-accent-50 text-accent-600",
  };

  return (
    <div className="card p-4">
      <div className="flex items-center gap-3">
        <div className={`p-2.5 rounded-xl ${colorMap[color]}`}>{icon}</div>
        <div>
          <p className="text-xs font-medium text-slate-500 uppercase tracking-wider">{label}</p>
          <p className="text-xl font-bold text-slate-900 mt-0.5">{value}</p>
        </div>
      </div>
    </div>
  );
}

export function Badge({
  children,
  variant = "default",
}: {
  children: ReactNode;
  variant?: "default" | "success" | "warning" | "error" | "accent";
}) {
  const variantMap = {
    default: "bg-slate-100 text-slate-700",
    success: "bg-success-50 text-success-700 border border-success-200",
    warning: "bg-warning-50 text-warning-700 border border-warning-200",
    error: "bg-error-50 text-error-700 border border-error-200",
    accent: "bg-accent-50 text-accent-700 border border-accent-200",
  };

  return <span className={`chip ${variantMap[variant]}`}>{children}</span>;
}
