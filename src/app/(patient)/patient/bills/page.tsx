"use client";

import { Suspense, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  ArrowLeft,
  Receipt,
  Building2,
  Calendar,
  FileText,
  Download,
  Eye,
  AlertCircle,
  ShieldCheck,
  FilterX,
} from "lucide-react";
import { formatDate, formatDateTime } from "@/lib/api";
import type {
  BillCategory,
  BillPaymentStatus,
  MedicalBill,
  MedicalBillAttachment,
} from "@/types";
import { Modal, Spinner } from "@/components/ui";
import { DocumentPreviewModal } from "@/components/ui/DocumentPreviewModal";

const BILL_CATEGORIES: BillCategory[] = [
  "Consultation",
  "Treatment",
  "Pharmacy/Medicines",
  "Laboratory",
  "Other medical services",
];

function formatINR(amount: number): string {
  return `₹${Number(amount || 0).toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function statusBadgeClass(status: BillPaymentStatus): string {
  if (status === "Paid") {
    return "bg-emerald-50 text-emerald-700 border-emerald-200";
  }
  if (status === "Partially Paid") {
    return "bg-amber-50 text-amber-800 border-amber-200";
  }
  return "bg-rose-50 text-rose-700 border-rose-200";
}

function PatientMedicalBillsContent() {
  const searchParams = useSearchParams();
  const initialBillId = searchParams.get("bill");

  const [bills, setBills] = useState<MedicalBill[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [statusTab, setStatusTab] = useState<"all" | "pending" | "paid">("all");
  const [hospitalFilter, setHospitalFilter] = useState<string>("all");
  const [categoryFilter, setCategoryFilter] = useState<string>("all");
  const [dateFrom, setDateFrom] = useState<string>("");
  const [dateTo, setDateTo] = useState<string>("");

  const [selectedBill, setSelectedBill] = useState<MedicalBill | null>(null);
  const [previewDoc, setPreviewDoc] = useState<{
    title: string;
    url: string;
    fileName: string;
    date: string;
    hospitalName: string;
  } | null>(null);

  const loadBills = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/billing?portal=patient", { cache: "no-store" });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        throw new Error(data?.error || "Unable to load your medical bills.");
      }
      const list: MedicalBill[] = data.bills || [];
      setBills(list);
      setError(null);

      if (initialBillId) {
        const match = list.find((b) => b.id === initialBillId);
        if (match) setSelectedBill(match);
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to load bills.");
    } finally {
      setLoading(false);
    }
  }, [initialBillId]);

  useEffect(() => {
    loadBills();
  }, [loadBills]);

  const uniqueHospitals = Array.from(
    new Map(bills.map((b) => [b.hospital_id, b.hospital_name])).entries()
  );

  const filteredBills = bills.filter((b) => {
    if (statusTab === "pending" && b.payment_status === "Paid") return false;
    if (statusTab === "paid" && b.payment_status !== "Paid") return false;
    if (hospitalFilter !== "all" && b.hospital_id !== hospitalFilter) return false;
    if (categoryFilter !== "all" && b.bill_category !== categoryFilter) return false;
    if (dateFrom && b.bill_date < dateFrom) return false;
    if (dateTo && b.bill_date > dateTo) return false;
    return true;
  });

  const pendingBills = bills.filter((b) => b.payment_status !== "Paid");
  const paidBills = bills.filter((b) => b.payment_status === "Paid");
  const totalPendingBalance = bills.reduce((s, b) => s + Number(b.balance_due || 0), 0);
  const totalPaidAmount = bills.reduce((s, b) => s + Number(b.amount_paid || 0), 0);

  const clearFilters = () => {
    setStatusTab("all");
    setHospitalFilter("all");
    setCategoryFilter("all");
    setDateFrom("");
    setDateTo("");
  };

  const openInvoicePreview = (bill: MedicalBill, att: MedicalBillAttachment) => {
    const url = `/api/billing/${encodeURIComponent(bill.id)}/invoice?portal=patient&attachmentId=${encodeURIComponent(att.id)}`;
    setPreviewDoc({
      title: `${bill.bill_number} — ${att.file_name}`,
      url,
      fileName: att.file_name,
      date: formatDate(bill.bill_date),
      hospitalName: bill.hospital_name,
    });
  };

  if (loading) {
    return (
      <div className="min-h-[60vh] flex flex-col items-center justify-center p-6">
        <Spinner className="w-8 h-8 text-[#2878C8]" />
        <p className="text-xs text-[#64748B] mt-2">Loading your medical bills...</p>
      </div>
    );
  }

  return (
    <div className="px-4 sm:px-6 pt-5 pb-8 space-y-5">
      {/* Header */}
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Link
            href="/patient/dashboard"
            aria-label="Back to dashboard"
            className="p-2 rounded-xl bg-[#FFFFFF] border border-[#DCE7F2] text-[#64748B] hover:text-[#2878C8] transition"
          >
            <ArrowLeft className="w-4 h-4" />
          </Link>
          <div>
            <h1 className="font-headline text-xl font-bold text-[#172B45]">Medical Bills</h1>
            <p className="text-xs text-[#64748B]">
              Itemized bills &amp; invoices across connected hospitals (preserved after discharge)
            </p>
          </div>
        </div>
        <span className="text-[11px] font-mono font-bold bg-[#EAF3FC] text-[#173B67] px-2.5 py-1 rounded-full border border-[#DCE7F2]">
          {bills.length} Bill{bills.length === 1 ? "" : "s"}
        </span>
      </div>

      {/* Info Banner */}
      <div className="bg-[#EAF3FC] border border-[#DCE7F2] rounded-2xl p-3.5 flex items-start gap-2.5 text-xs text-[#173B67]">
        <ShieldCheck className="w-4 h-4 text-[#2878C8] shrink-0 mt-0.5" />
        <p>
          MediRelay displays official hospital billing records and private invoice copies for your reference. Payment statuses are updated directly by each hospital&apos;s billing desk, and all historical bills remain accessible after discharge.
        </p>
      </div>

      {error && (
        <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 flex items-start gap-2.5 text-xs text-amber-900">
          <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {/* Summary Metrics */}
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
        <div className="bg-[#FFFFFF] border border-[#DCE7F2] rounded-2xl p-4 shadow-xs">
          <p className="text-[11px] font-semibold text-[#64748B]">Pending Balance</p>
          <p className="font-headline font-bold text-lg text-rose-700 mt-1">
            {formatINR(totalPendingBalance)}
          </p>
          <p className="text-[10px] text-[#64748B] mt-0.5">{pendingBills.length} pending bill(s)</p>
        </div>
        <div className="bg-[#FFFFFF] border border-[#DCE7F2] rounded-2xl p-4 shadow-xs">
          <p className="text-[11px] font-semibold text-[#64748B]">Total Settled</p>
          <p className="font-headline font-bold text-lg text-emerald-700 mt-1">
            {formatINR(totalPaidAmount)}
          </p>
          <p className="text-[10px] text-[#64748B] mt-0.5">{paidBills.length} paid bill(s)</p>
        </div>
        <div className="bg-[#FFFFFF] border border-[#DCE7F2] rounded-2xl p-4 shadow-xs col-span-2 sm:col-span-1">
          <p className="text-[11px] font-semibold text-[#64748B]">Hospitals</p>
          <p className="font-headline font-bold text-lg text-[#173B67] mt-1">
            {uniqueHospitals.length}
          </p>
          <p className="text-[10px] text-[#64748B] mt-0.5">Historical records preserved</p>
        </div>
      </div>

      {/* Paid vs Pending Tabs + Hospital/Date/Category Filters */}
      <div className="bg-[#FFFFFF] border border-[#DCE7F2] rounded-2xl p-3.5 shadow-xs space-y-3">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-1 bg-[#EAF3FC] p-1 rounded-xl border border-[#DCE7F2] text-xs">
            {[
              { key: "all", label: `All (${bills.length})` },
              { key: "pending", label: `Pending (${pendingBills.length})` },
              { key: "paid", label: `Paid (${paidBills.length})` },
            ].map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => setStatusTab(tab.key as "all" | "pending" | "paid")}
                className={`px-3 py-1.5 rounded-lg font-semibold transition ${
                  statusTab === tab.key
                    ? "bg-[#FFFFFF] text-[#173B67] shadow-xs"
                    : "text-[#64748B] hover:text-[#172B45]"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {(hospitalFilter !== "all" || categoryFilter !== "all" || dateFrom || dateTo || statusTab !== "all") && (
            <button
              type="button"
              onClick={clearFilters}
              className="inline-flex items-center gap-1 text-[11px] font-bold text-[#2878C8] hover:text-[#173B67]"
            >
              <FilterX className="w-3.5 h-3.5" />
              <span>Reset Filters</span>
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-2 text-xs">
          <select
            aria-label="Filter by hospital"
            value={hospitalFilter}
            onChange={(e) => setHospitalFilter(e.target.value)}
            className="bg-[#F5F9FE] border border-[#DCE7F2] rounded-xl px-3 py-2 text-[#172B45] focus:border-[#2878C8] focus:outline-none"
          >
            <option value="all">All Hospitals</option>
            {uniqueHospitals.map(([hId, hName]) => (
              <option key={hId} value={hId}>
                {hName} ({hId})
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by category"
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="bg-[#F5F9FE] border border-[#DCE7F2] rounded-xl px-3 py-2 text-[#172B45] focus:border-[#2878C8] focus:outline-none"
          >
            <option value="all">All Categories</option>
            {BILL_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>

          <input
            type="date"
            aria-label="From date"
            value={dateFrom}
            onChange={(e) => setDateFrom(e.target.value)}
            className="bg-[#F5F9FE] border border-[#DCE7F2] rounded-xl px-3 py-2 text-[#172B45] focus:border-[#2878C8] focus:outline-none"
          />

          <input
            type="date"
            aria-label="To date"
            value={dateTo}
            onChange={(e) => setDateTo(e.target.value)}
            className="bg-[#F5F9FE] border border-[#DCE7F2] rounded-xl px-3 py-2 text-[#172B45] focus:border-[#2878C8] focus:outline-none"
          />
        </div>
      </div>

      {/* Bills List */}
      {filteredBills.length === 0 ? (
        <div className="bg-[#FFFFFF] border border-[#DCE7F2] rounded-2xl p-8 text-center space-y-3 shadow-xs">
          <div className="w-12 h-12 rounded-2xl bg-[#EAF3FC] text-[#2878C8] flex items-center justify-center mx-auto">
            <Receipt className="w-6 h-6" />
          </div>
          <h2 className="font-headline font-bold text-sm text-[#172B45]">
            {bills.length === 0 ? "No Medical Bills Yet" : "No Bills Match Selected Filters"}
          </h2>
          <p className="text-xs text-[#64748B] max-w-sm mx-auto">
            {bills.length === 0
              ? "When connected hospitals issue digital medical bills or invoices for your MediRelay ID, they will appear here."
              : "Try clearing or adjusting your hospital, category, or date filters."}
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {filteredBills.map((bill) => (
            <div
              key={bill.id}
              onClick={() => setSelectedBill(bill)}
              className="bg-[#FFFFFF] border border-[#DCE7F2] hover:border-[#2878C8] rounded-2xl p-4 shadow-xs transition cursor-pointer flex flex-col sm:flex-row sm:items-center justify-between gap-3"
            >
              <div className="flex items-start gap-3 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-[#EAF3FC] text-[#2878C8] flex items-center justify-center shrink-0">
                  <Building2 className="w-5 h-5" />
                </div>
                <div className="space-y-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-mono text-[11px] font-bold text-[#173B67] bg-[#EAF3FC] px-2 py-0.5 rounded-full">
                      {bill.bill_number}
                    </span>
                    <span
                      className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${statusBadgeClass(
                        bill.payment_status
                      )}`}
                    >
                      {bill.payment_status}
                    </span>
                    <span className="text-[11px] font-semibold text-[#2878C8]">
                      {bill.bill_category}
                    </span>
                  </div>
                  <h3 className="font-headline font-bold text-sm text-[#172B45] truncate">
                    {bill.hospital_name}{" "}
                    <span className="font-mono text-[11px] font-normal text-[#64748B]">
                      ({bill.hospital_id})
                    </span>
                  </h3>
                  <div className="flex items-center gap-3 text-[11px] text-[#64748B] flex-wrap">
                    <span className="inline-flex items-center gap-1">
                      <Calendar className="w-3 h-3 text-[#2878C8]" />
                      {formatDate(bill.bill_date)}
                    </span>
                    <span>{bill.items?.length || 0} item(s)</span>
                    {(bill.attachments?.length || 0) > 0 && (
                      <span className="text-[#173B67] font-semibold">
                        {bill.attachments.length} invoice file(s)
                      </span>
                    )}
                  </div>
                </div>
              </div>

              <div className="flex sm:flex-col items-center sm:items-end justify-between gap-1 shrink-0 border-t sm:border-t-0 border-[#DCE7F2] pt-2 sm:pt-0">
                <span className="font-headline font-bold text-base text-[#172B45]">
                  {formatINR(bill.total_amount)}
                </span>
                <span className="text-[11px] text-[#64748B]">
                  {bill.payment_status === "Paid" ? (
                    <span className="text-emerald-700 font-semibold">
                      Paid {bill.payment_date ? formatDate(bill.payment_date) : ""}
                    </span>
                  ) : (
                    <span>
                      Due: <strong className="text-rose-700">{formatINR(bill.balance_due)}</strong>
                    </span>
                  )}
                </span>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Individual Bill Detail Modal */}
      <Modal
        open={Boolean(selectedBill)}
        onClose={() => setSelectedBill(null)}
        title={selectedBill ? `Medical Bill • ${selectedBill.bill_number}` : "Bill Details"}
      >
        {selectedBill && (
          <div className="space-y-4 text-xs max-h-[78vh] overflow-y-auto pr-1">
            <div className="bg-[#F5F9FE] border border-[#DCE7F2] rounded-xl p-3.5 space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h4 className="font-headline font-bold text-sm text-[#172B45]">
                    {selectedBill.hospital_name}
                  </h4>
                  <p className="text-[11px] font-mono text-[#64748B]">
                    Hospital ID: {selectedBill.hospital_id}
                  </p>
                </div>
                <span
                  className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full border ${statusBadgeClass(
                    selectedBill.payment_status
                  )}`}
                >
                  {selectedBill.payment_status}
                </span>
              </div>
              <div className="flex items-center gap-3 text-[11px] text-[#64748B] flex-wrap pt-1">
                <span>
                  Category: <strong className="text-[#173B67]">{selectedBill.bill_category}</strong>
                </span>
                <span>
                  Date: <strong className="text-[#172B45]">{formatDate(selectedBill.bill_date)}</strong>
                </span>
                {selectedBill.payment_date && (
                  <span>
                    Payment Date:{" "}
                    <strong className="text-emerald-700">
                      {formatDate(selectedBill.payment_date)}
                    </strong>
                  </span>
                )}
              </div>
              {selectedBill.notes && (
                <p className="text-[11px] text-[#173B67] pt-1">Notes: {selectedBill.notes}</p>
              )}
            </div>

            {/* Complete Itemized Charges */}
            <div className="border border-[#DCE7F2] rounded-xl overflow-hidden">
              <table className="w-full text-left border-collapse">
                <thead className="bg-[#EAF3FC] text-[#173B67] text-[10px] uppercase">
                  <tr>
                    <th className="px-3 py-2">Itemized Charge</th>
                    <th className="px-2 py-2 text-right">Qty</th>
                    <th className="px-2 py-2 text-right">Unit Price</th>
                    <th className="px-3 py-2 text-right">Subtotal</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#DCE7F2]">
                  {(selectedBill.items || []).map((it) => (
                    <tr key={it.id}>
                      <td className="px-3 py-2 text-[#172B45] font-medium">{it.description}</td>
                      <td className="px-2 py-2 text-right font-mono">{it.quantity}</td>
                      <td className="px-2 py-2 text-right font-mono">{formatINR(it.unit_price)}</td>
                      <td className="px-3 py-2 text-right font-mono font-bold text-[#172B45]">
                        {formatINR(it.line_total)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>

              <div className="bg-[#F5F9FE] px-3 py-2.5 border-t border-[#DCE7F2] space-y-1 text-[11px]">
                <div className="flex justify-between">
                  <span className="text-[#64748B]">Grand Total</span>
                  <span className="font-bold text-[#172B45] text-sm">
                    {formatINR(selectedBill.total_amount)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#64748B]">Amount Paid</span>
                  <span className="font-bold text-emerald-700">
                    {formatINR(selectedBill.amount_paid)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#64748B]">Remaining Balance</span>
                  <span className="font-bold text-rose-700">
                    {formatINR(selectedBill.balance_due)}
                  </span>
                </div>
              </div>
            </div>

            {/* Attached Invoices (PDF / Image) */}
            <div className="space-y-2">
              <h4 className="font-bold text-[#173B67]">Official Invoice Documents</h4>
              {(selectedBill.attachments || []).length === 0 ? (
                <p className="text-[11px] text-[#64748B] bg-[#F5F9FE] border border-[#DCE7F2] rounded-xl p-3">
                  No invoice file was attached to this bill.
                </p>
              ) : (
                <div className="space-y-2">
                  {selectedBill.attachments.map((att) => (
                    <div
                      key={att.id}
                      className="flex items-center justify-between gap-2 bg-[#F5F9FE] border border-[#DCE7F2] rounded-xl px-3 py-2.5"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <FileText className="w-4 h-4 text-[#2878C8] shrink-0" />
                        <div className="min-w-0">
                          <p className="truncate font-semibold text-[#172B45]">{att.file_name}</p>
                          <p className="text-[10px] text-[#64748B]">
                            {att.mime_type} • {(Number(att.file_size || 0) / 1024).toFixed(1)} KB
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => openInvoicePreview(selectedBill, att)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white border border-[#DCE7F2] text-[#2878C8] font-bold hover:bg-[#EAF3FC]"
                        >
                          <Eye className="w-3.5 h-3.5" /> View
                        </button>
                        <a
                          href={`/api/billing/${encodeURIComponent(selectedBill.id)}/invoice?portal=patient&attachmentId=${encodeURIComponent(att.id)}&download=1`}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#2878C8] text-white font-bold hover:bg-[#173B67]"
                        >
                          <Download className="w-3.5 h-3.5" /> Download
                        </a>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Payment Record History */}
            {(selectedBill.payments || []).length > 0 && (
              <div className="space-y-1.5">
                <h4 className="font-bold text-[#64748B] text-[11px]">Hospital Payment History</h4>
                <div className="space-y-1">
                  {selectedBill.payments.map((py) => (
                    <div
                      key={py.id}
                      className="text-[11px] bg-[#F5F9FE] border border-[#DCE7F2] rounded-lg px-2.5 py-1.5 flex items-center justify-between gap-2"
                    >
                      <span>
                        <strong>{py.payment_status}</strong> ({formatINR(py.amount_recorded)})
                        {py.payment_reference ? ` • Ref: ${py.payment_reference}` : ""}
                      </span>
                      <span className="text-[10px] text-[#64748B]">
                        {formatDateTime(py.created_at)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </Modal>

      <DocumentPreviewModal
        isOpen={Boolean(previewDoc)}
        onClose={() => setPreviewDoc(null)}
        title={previewDoc?.title || "Invoice Document"}
        documentUrl={previewDoc?.url || null}
        fileName={previewDoc?.fileName}
        date={previewDoc?.date}
        hospitalOrLabName={previewDoc?.hospitalName}
      />
    </div>
  );
}

export default function PatientMedicalBillsPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-[60vh] flex flex-col items-center justify-center p-6">
          <Spinner className="w-8 h-8 text-[#2878C8]" />
          <p className="text-xs text-[#64748B] mt-2">Loading medical bills...</p>
        </div>
      }
    >
      <PatientMedicalBillsContent />
    </Suspense>
  );
}
