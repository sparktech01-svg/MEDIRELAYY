"use client";

import { Suspense, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  ArrowLeft,
  Plus,
  Search,
  Receipt,
  Trash2,
  Upload,
  CheckCircle2,
  AlertCircle,
  FileText,
  Download,
  Eye,
  CreditCard,
  ShieldCheck,
} from "lucide-react";
import { formatDate, formatDateTime, searchPatientByMR } from "@/lib/api";
import type {
  BillCategory,
  BillPaymentStatus,
  MedicalBill,
  MedicalBillAttachment,
  Patient,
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

interface DraftItem {
  description: string;
  quantity: string;
  unit_price: string;
}

function HospitalBillingContent() {
  const searchParams = useSearchParams();
  const initialBillId = searchParams.get("bill");

  const [hospitalId, setHospitalId] = useState("HOSP-001");
  const [hospitalName, setHospitalName] = useState("City Care Hospital");
  const [staffName, setStaffName] = useState("Dr. Arun");
  const [bills, setBills] = useState<MedicalBill[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [statusFilter, setStatusFilter] = useState<"all" | BillPaymentStatus>("all");
  const [categoryFilter, setCategoryFilter] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState("");

  // Create Bill Modal State
  const [createOpen, setCreateOpen] = useState(false);
  const [mriInput, setMriInput] = useState("");
  const [verifiedPatient, setVerifiedPatient] = useState<Patient | null>(null);
  const [lookupLoading, setLookupLoading] = useState(false);
  const [billNumber, setBillNumber] = useState("");
  const [billDate, setBillDate] = useState(new Date().toISOString().slice(0, 10));
  const [billCategory, setBillCategory] = useState<BillCategory>("Consultation");
  const [items, setItems] = useState<DraftItem[]>([
    { description: "", quantity: "1", unit_price: "" },
  ]);
  const [paymentStatus, setPaymentStatus] = useState<BillPaymentStatus>("Unpaid");
  const [amountPaid, setAmountPaid] = useState("0");
  const [paymentDate, setPaymentDate] = useState(new Date().toISOString().slice(0, 10));
  const [billNotes, setBillNotes] = useState("");
  const [invoiceFile, setInvoiceFile] = useState<File | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // Bill Detail / Payment Update Modal
  const [selectedBill, setSelectedBill] = useState<MedicalBill | null>(null);
  const [editStatus, setEditStatus] = useState<BillPaymentStatus>("Unpaid");
  const [editAmountPaid, setEditAmountPaid] = useState("0");
  const [editPayDate, setEditPayDate] = useState(new Date().toISOString().slice(0, 10));
  const [editRef, setEditRef] = useState("");
  const [editNotes, setEditNotes] = useState("");
  const [updatingPayment, setUpdatingPayment] = useState(false);
  const [updateError, setUpdateError] = useState<string | null>(null);
  const [uploadingAttachment, setUploadingAttachment] = useState(false);

  // Preview Modal
  const [previewDoc, setPreviewDoc] = useState<{
    title: string;
    url: string;
    fileName: string;
    date: string;
  } | null>(null);

  const loadBills = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/billing?portal=hospital", { cache: "no-store" });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        throw new Error(data?.error || "Unable to load hospital bills.");
      }
      const list: MedicalBill[] = data.bills || [];
      setBills(list);
      setError(null);

      if (initialBillId) {
        const match = list.find((b) => b.id === initialBillId);
        if (match) openBillDetail(match);
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to load bills.");
    } finally {
      setLoading(false);
    }
  }, [initialBillId]);

  useEffect(() => {
    try {
      const stored = localStorage.getItem("medirelay_current_hospital");
      if (stored) {
        const parsed = JSON.parse(stored);
        if (parsed.hospital_id) setHospitalId(parsed.hospital_id.toUpperCase());
        if (parsed.name) setHospitalName(parsed.name);
        if (parsed.staff_name) setStaffName(parsed.staff_name);
      }
    } catch {}
    loadBills();
  }, [loadBills]);

  const openBillDetail = (bill: MedicalBill) => {
    setSelectedBill(bill);
    setEditStatus(bill.payment_status);
    setEditAmountPaid(String(bill.amount_paid || 0));
    setEditPayDate(bill.payment_date || new Date().toISOString().slice(0, 10));
    setEditRef("");
    setEditNotes("");
    setUpdateError(null);
  };

  const handlePatientLookup = async (raw: string) => {
    const clean = raw.trim().toUpperCase();
    if (!clean) {
      setVerifiedPatient(null);
      return;
    }
    setLookupLoading(true);
    try {
      const p = await searchPatientByMR(clean);
      setVerifiedPatient(p);
    } catch {
      setVerifiedPatient(null);
    } finally {
      setLookupLoading(false);
    }
  };

  const addItemRow = () => {
    setItems((prev) => [...prev, { description: "", quantity: "1", unit_price: "" }]);
  };

  const removeItemRow = (index: number) => {
    if (items.length <= 1) return;
    setItems((prev) => prev.filter((_, idx) => idx !== index));
  };

  const updateItemRow = (index: number, field: keyof DraftItem, value: string) => {
    setItems((prev) =>
      prev.map((row, idx) => (idx === index ? { ...row, [field]: value } : row))
    );
  };

  const computedSubtotal = items.reduce((sum, item) => {
    const q = Number(item.quantity) || 0;
    const p = Number(item.unit_price) || 0;
    return sum + Math.max(q, 0) * Math.max(p, 0);
  }, 0);

  const computedPaid =
    paymentStatus === "Paid"
      ? computedSubtotal
      : paymentStatus === "Unpaid"
      ? 0
      : Math.max(Number(amountPaid) || 0, 0);

  const computedBalance = Math.max(computedSubtotal - computedPaid, 0);

  const handleCreateBill = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const parsedItems = items.map((it) => ({
      description: it.description.trim(),
      quantity: Number(it.quantity),
      unit_price: Number(it.unit_price),
    }));

    if (
      parsedItems.some(
        (it) => !it.description || !Number.isFinite(it.quantity) || it.quantity <= 0 || !Number.isFinite(it.unit_price) || it.unit_price < 0
      )
    ) {
      setFormError("Please enter valid description, quantity (> 0), and unit price (>= 0) for all items.");
      return;
    }

    if (invoiceFile) {
      const validTypes = ["application/pdf", "image/png", "image/jpeg", "image/webp"];
      const nameLower = invoiceFile.name.toLowerCase();
      const validExt =
        nameLower.endsWith(".pdf") ||
        nameLower.endsWith(".png") ||
        nameLower.endsWith(".jpg") ||
        nameLower.endsWith(".jpeg") ||
        nameLower.endsWith(".webp");
      if (!validTypes.includes(invoiceFile.type) && !validExt) {
        setFormError("Invoice attachment must be PDF, PNG, JPG, or WEBP.");
        return;
      }
      if (invoiceFile.size > 10 * 1024 * 1024) {
        setFormError("Invoice attachment must be 10 MB or smaller.");
        return;
      }
    }

    setSubmitting(true);
    try {
      let attachmentMeta: Record<string, unknown> | null = null;
      const cleanMri = mriInput.trim().toUpperCase();

      if (invoiceFile) {
        const fd = new FormData();
        fd.append("file", invoiceFile);
        fd.append("medi_relay_id", cleanMri);

        const upRes = await fetch("/api/billing/upload", {
          method: "POST",
          body: fd,
        });
        const upData = await upRes.json();
        if (!upRes.ok || !upData.ok) {
          throw new Error(upData?.error || "Invoice file upload failed.");
        }
        attachmentMeta = upData.attachment;
      }

      const res = await fetch("/api/billing", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          hospital_id: hospitalId,
          medi_relay_id: cleanMri,
          bill_number: billNumber.trim() || undefined,
          bill_date: billDate,
          bill_category: billCategory,
          payment_status: paymentStatus,
          amount_paid: computedPaid,
          payment_date: paymentStatus === "Unpaid" ? null : paymentDate,
          notes: billNotes.trim() || null,
          created_by_staff: staffName,
          items: parsedItems,
          attachment: attachmentMeta,
        }),
      });

      const data = await res.json();
      if (!res.ok || !data.ok) {
        throw new Error(data?.error || "Failed to generate medical bill.");
      }

      setCreateOpen(false);
      setMriInput("");
      setVerifiedPatient(null);
      setBillNumber("");
      setItems([{ description: "", quantity: "1", unit_price: "" }]);
      setPaymentStatus("Unpaid");
      setAmountPaid("0");
      setBillNotes("");
      setInvoiceFile(null);

      await loadBills();
    } catch (err: unknown) {
      setFormError(err instanceof Error ? err.message : "Could not create medical bill.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleUpdatePayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedBill) return;
    setUpdateError(null);
    setUpdatingPayment(true);
    try {
      const numericPaid =
        editStatus === "Paid"
          ? selectedBill.total_amount
          : editStatus === "Unpaid"
          ? 0
          : Number(editAmountPaid);

      const res = await fetch(`/api/billing/${encodeURIComponent(selectedBill.id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          payment_status: editStatus,
          amount_paid: numericPaid,
          payment_date: editStatus === "Unpaid" ? null : editPayDate,
          payment_reference: editRef.trim() || null,
          notes: editNotes.trim() || null,
          staff_name: staffName,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        throw new Error(data?.error || "Unable to update payment status.");
      }

      await loadBills();
      const refreshed = await fetch(
        `/api/billing/${encodeURIComponent(selectedBill.id)}?portal=hospital`,
        { cache: "no-store" }
      ).then((r) => r.json());
      if (refreshed?.ok && refreshed.bill) {
        openBillDetail(refreshed.bill);
      }
    } catch (err: unknown) {
      setUpdateError(err instanceof Error ? err.message : "Update failed.");
    } finally {
      setUpdatingPayment(false);
    }
  };

  const handleAttachAdditionalInvoice = async (file: File) => {
    if (!selectedBill) return;
    setUpdateError(null);
    setUploadingAttachment(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      fd.append("medi_relay_id", selectedBill.medi_relay_id);
      fd.append("bill_id", selectedBill.id);

      const res = await fetch("/api/billing/upload", {
        method: "POST",
        body: fd,
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        throw new Error(data?.error || "Upload failed.");
      }
      await loadBills();
      const refreshed = await fetch(
        `/api/billing/${encodeURIComponent(selectedBill.id)}?portal=hospital`,
        { cache: "no-store" }
      ).then((r) => r.json());
      if (refreshed?.ok && refreshed.bill) {
        openBillDetail(refreshed.bill);
      }
    } catch (err: unknown) {
      setUpdateError(err instanceof Error ? err.message : "Failed to attach file.");
    } finally {
      setUploadingAttachment(false);
    }
  };

  const openInvoicePreview = (bill: MedicalBill, att: MedicalBillAttachment) => {
    const url = `/api/billing/${encodeURIComponent(bill.id)}/invoice?portal=hospital&attachmentId=${encodeURIComponent(att.id)}`;
    setPreviewDoc({
      title: `${bill.bill_number} — ${att.file_name}`,
      url,
      fileName: att.file_name,
      date: formatDate(bill.bill_date),
    });
  };

  const filteredBills = bills.filter((b) => {
    if (statusFilter !== "all" && b.payment_status !== statusFilter) return false;
    if (categoryFilter !== "all" && b.bill_category !== categoryFilter) return false;
    if (searchQuery.trim()) {
      const q = searchQuery.trim().toLowerCase();
      return (
        b.bill_number.toLowerCase().includes(q) ||
        b.medi_relay_id.toLowerCase().includes(q) ||
        b.patient_name.toLowerCase().includes(q)
      );
    }
    return true;
  });

  const totalBilled = bills.reduce((sum, b) => sum + Number(b.total_amount || 0), 0);
  const totalCollected = bills.reduce((sum, b) => sum + Number(b.amount_paid || 0), 0);
  const totalOutstanding = bills.reduce((sum, b) => sum + Number(b.balance_due || 0), 0);

  if (loading) {
    return (
      <div className="min-h-[50vh] flex flex-col items-center justify-center">
        <Spinner className="w-8 h-8 text-[#2878C8]" />
        <p className="text-xs text-[#64748B] mt-2">Loading hospital billing records...</p>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Link
            href="/hospital/dashboard"
            aria-label="Back to dashboard"
            className="p-2 rounded-xl bg-[#FFFFFF] border border-[#DCE7F2] text-[#64748B] hover:text-[#2878C8] transition"
          >
            <ArrowLeft className="w-4 h-4" />
          </Link>
          <div>
            <h1 className="font-headline text-xl font-bold text-[#172B45]">Billing Management</h1>
            <p className="text-xs text-[#64748B]">
              {hospitalName} ({hospitalId}) • Itemized bills &amp; private invoice attachments
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => {
            setFormError(null);
            setCreateOpen(true);
          }}
          className="inline-flex items-center justify-center gap-1.5 bg-[#2878C8] hover:bg-[#173B67] text-white font-bold px-4 py-2.5 rounded-xl text-xs shadow-xs transition shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>Create Medical Bill</span>
        </button>
      </div>

      {/* Policy Notice */}
      <div className="bg-[#EAF3FC] border border-[#DCE7F2] rounded-2xl p-3.5 flex items-start gap-2.5 text-xs text-[#173B67]">
        <ShieldCheck className="w-4 h-4 text-[#2878C8] shrink-0 mt-0.5" />
        <p>
          MediRelay reflects official hospital billing records. Payment statuses must only be updated by authorized{" "}
          <strong>{hospitalName}</strong> staff based on verified billing settlements.
        </p>
      </div>

      {error && (
        <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 flex items-start gap-2.5 text-xs text-amber-900">
          <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {/* Summary Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <div className="bg-[#FFFFFF] border border-[#DCE7F2] rounded-2xl p-4 shadow-xs">
          <p className="text-[11px] font-semibold text-[#64748B]">Total Billed</p>
          <p className="font-headline font-bold text-lg text-[#172B45] mt-1">{formatINR(totalBilled)}</p>
        </div>
        <div className="bg-[#FFFFFF] border border-[#DCE7F2] rounded-2xl p-4 shadow-xs">
          <p className="text-[11px] font-semibold text-[#64748B]">Recorded Paid</p>
          <p className="font-headline font-bold text-lg text-emerald-700 mt-1">{formatINR(totalCollected)}</p>
        </div>
        <div className="bg-[#FFFFFF] border border-[#DCE7F2] rounded-2xl p-4 shadow-xs">
          <p className="text-[11px] font-semibold text-[#64748B]">Pending Balance</p>
          <p className="font-headline font-bold text-lg text-rose-700 mt-1">{formatINR(totalOutstanding)}</p>
        </div>
        <div className="bg-[#FFFFFF] border border-[#DCE7F2] rounded-2xl p-4 shadow-xs">
          <p className="text-[11px] font-semibold text-[#64748B]">Issued Bills</p>
          <p className="font-headline font-bold text-lg text-[#173B67] mt-1">{bills.length}</p>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-col md:flex-row gap-2.5 items-stretch md:items-center justify-between">
        <div className="flex flex-wrap gap-2 flex-1">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="w-4 h-4 text-[#2878C8] absolute left-3 top-2.5" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search Bill #, Patient Name, or MR-ID..."
              className="w-full bg-[#FFFFFF] border border-[#DCE7F2] rounded-xl pl-9 pr-3 py-2 text-xs text-[#172B45] focus:border-[#2878C8] focus:outline-none"
            />
          </div>
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="bg-[#FFFFFF] border border-[#DCE7F2] rounded-xl px-3 py-2 text-xs text-[#172B45] focus:border-[#2878C8] focus:outline-none"
          >
            <option value="all">All Categories</option>
            {BILL_CATEGORIES.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-1 bg-[#EAF3FC] p-1 rounded-xl border border-[#DCE7F2] text-xs overflow-x-auto">
          {(["all", "Unpaid", "Partially Paid", "Paid"] as const).map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`px-3 py-1.5 rounded-lg font-semibold whitespace-nowrap transition ${
                statusFilter === st
                  ? "bg-[#FFFFFF] text-[#173B67] shadow-xs"
                  : "text-[#64748B] hover:text-[#172B45]"
              }`}
            >
              {st === "all" ? "All" : st}
            </button>
          ))}
        </div>
      </div>

      {/* Bills List */}
      {filteredBills.length === 0 ? (
        <div className="bg-[#FFFFFF] border border-[#DCE7F2] rounded-2xl p-8 text-center space-y-3 shadow-xs">
          <div className="w-12 h-12 rounded-2xl bg-[#EAF3FC] text-[#2878C8] flex items-center justify-center mx-auto">
            <Receipt className="w-6 h-6" />
          </div>
          <h2 className="font-headline font-bold text-sm text-[#172B45]">No Medical Bills Found</h2>
          <p className="text-xs text-[#64748B] max-w-sm mx-auto">
            Create an itemized bill with invoice attachments to share verified billing details with a registered patient.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {filteredBills.map((bill) => (
            <div
              key={bill.id}
              onClick={() => openBillDetail(bill)}
              className="bg-[#FFFFFF] border border-[#DCE7F2] hover:border-[#2878C8] rounded-2xl p-4 shadow-xs transition cursor-pointer flex flex-col sm:flex-row sm:items-center justify-between gap-3"
            >
              <div className="space-y-1 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-mono text-xs font-bold text-[#173B67] bg-[#EAF3FC] px-2.5 py-0.5 rounded-full">
                    {bill.bill_number}
                  </span>
                  <span
                    className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full border ${statusBadgeClass(
                      bill.payment_status
                    )}`}
                  >
                    {bill.payment_status}
                  </span>
                  <span className="text-[11px] font-semibold text-[#2878C8]">
                    {bill.bill_category}
                  </span>
                </div>
                <h3 className="font-headline font-bold text-sm text-[#172B45]">
                  {bill.patient_name}{" "}
                  <span className="font-mono text-xs font-normal text-[#64748B]">
                    ({bill.medi_relay_id})
                  </span>
                </h3>
                <p className="text-[11px] text-[#64748B]">
                  Bill Date: {formatDate(bill.bill_date)} • {bill.items?.length || 0} item(s) •{" "}
                  {bill.attachments?.length || 0} attachment(s)
                </p>
              </div>

              <div className="flex sm:flex-col items-center sm:items-end justify-between gap-1 shrink-0">
                <span className="font-headline font-bold text-base text-[#172B45]">
                  {formatINR(bill.total_amount)}
                </span>
                <span className="text-[11px] text-[#64748B]">
                  Balance:{" "}
                  <strong className={bill.balance_due > 0 ? "text-rose-700" : "text-emerald-700"}>
                    {formatINR(bill.balance_due)}
                  </strong>
                </span>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Create Medical Bill Modal */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Create Itemized Medical Bill"
      >
        <form onSubmit={handleCreateBill} className="space-y-3.5 text-xs max-h-[75vh] overflow-y-auto pr-1">
          {formError && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 font-medium">
              {formError}
            </div>
          )}

          <div className="space-y-1">
            <label className="font-semibold text-[#64748B]">Patient MediRelay ID *</label>
            <div className="flex gap-2">
              <input
                type="text"
                required
                value={mriInput}
                onChange={(e) => setMriInput(e.target.value.toUpperCase())}
                onBlur={() => handlePatientLookup(mriInput)}
                placeholder="e.g. MR-1001"
                className="flex-1 bg-[#F5F9FE] border border-[#DCE7F2] rounded-xl px-3 py-2 font-mono uppercase text-[#172B45] focus:border-[#2878C8] focus:outline-none"
              />
              <button
                type="button"
                onClick={() => handlePatientLookup(mriInput)}
                disabled={lookupLoading || !mriInput.trim()}
                className="px-3 py-2 rounded-xl bg-[#EAF3FC] hover:bg-[#DCE7F2] text-[#173B67] font-bold transition disabled:opacity-50"
              >
                {lookupLoading ? "Checking..." : "Verify"}
              </button>
            </div>
            {verifiedPatient && (
              <div className="flex items-center gap-1.5 text-[11px] text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg px-2.5 py-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                <span>
                  Patient: <strong>{verifiedPatient.full_name}</strong> ({verifiedPatient.medi_relay_id})
                </span>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <div className="space-y-1">
              <label className="font-semibold text-[#64748B]">Bill Number (unique)</label>
              <input
                type="text"
                value={billNumber}
                onChange={(e) => setBillNumber(e.target.value.toUpperCase())}
                placeholder="Auto BILL-YYYY-XXXX"
                className="w-full bg-[#F5F9FE] border border-[#DCE7F2] rounded-xl px-3 py-2 font-mono uppercase text-[#172B45] focus:border-[#2878C8] focus:outline-none"
              />
            </div>

            <div className="space-y-1">
              <label className="font-semibold text-[#64748B]">Bill Date *</label>
              <input
                type="date"
                required
                value={billDate}
                onChange={(e) => setBillDate(e.target.value)}
                className="w-full bg-[#F5F9FE] border border-[#DCE7F2] rounded-xl px-3 py-2 text-[#172B45] focus:border-[#2878C8] focus:outline-none"
              />
            </div>

            <div className="space-y-1">
              <label className="font-semibold text-[#64748B]">Bill Category *</label>
              <select
                value={billCategory}
                onChange={(e) => setBillCategory(e.target.value as BillCategory)}
                className="w-full bg-[#F5F9FE] border border-[#DCE7F2] rounded-xl px-3 py-2 text-[#172B45] focus:border-[#2878C8] focus:outline-none"
              >
                {BILL_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Itemized Charges */}
          <div className="space-y-2 pt-1">
            <div className="flex items-center justify-between">
              <label className="font-bold text-[#173B67]">Itemized Charges *</label>
              <button
                type="button"
                onClick={addItemRow}
                className="inline-flex items-center gap-1 text-[11px] font-bold text-[#2878C8] hover:text-[#173B67]"
              >
                <Plus className="w-3.5 h-3.5" /> Add Item
              </button>
            </div>

            <div className="space-y-2">
              {items.map((it, idx) => {
                const rowSub =
                  Math.max(Number(it.quantity) || 0, 0) * Math.max(Number(it.unit_price) || 0, 0);
                return (
                  <div
                    key={idx}
                    className="bg-[#F5F9FE] border border-[#DCE7F2] rounded-xl p-2.5 space-y-2"
                  >
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        required
                        value={it.description}
                        onChange={(e) => updateItemRow(idx, "description", e.target.value)}
                        placeholder="Item description (e.g. Specialist Consultation)"
                        className="flex-1 bg-white border border-[#DCE7F2] rounded-lg px-2.5 py-1.5 text-xs focus:border-[#2878C8] focus:outline-none"
                      />
                      {items.length > 1 && (
                        <button
                          type="button"
                          onClick={() => removeItemRow(idx)}
                          aria-label="Remove item"
                          className="p-1.5 text-rose-600 hover:bg-rose-50 rounded-lg"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                    <div className="grid grid-cols-3 gap-2 items-center">
                      <div>
                        <span className="text-[10px] text-[#64748B] block">Qty</span>
                        <input
                          type="number"
                          step="0.01"
                          min="0.01"
                          required
                          value={it.quantity}
                          onChange={(e) => updateItemRow(idx, "quantity", e.target.value)}
                          className="w-full bg-white border border-[#DCE7F2] rounded-lg px-2 py-1 text-xs"
                        />
                      </div>
                      <div>
                        <span className="text-[10px] text-[#64748B] block">Unit Price (₹)</span>
                        <input
                          type="number"
                          step="0.01"
                          min="0"
                          required
                          value={it.unit_price}
                          onChange={(e) => updateItemRow(idx, "unit_price", e.target.value)}
                          placeholder="0.00"
                          className="w-full bg-white border border-[#DCE7F2] rounded-lg px-2 py-1 text-xs"
                        />
                      </div>
                      <div className="text-right">
                        <span className="text-[10px] text-[#64748B] block">Subtotal</span>
                        <span className="font-mono font-bold text-[#172B45]">
                          {formatINR(rowSub)}
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Totals & Payment Status */}
          <div className="bg-[#EAF3FC] border border-[#DCE7F2] rounded-xl p-3 space-y-2.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-[#173B67]">Auto-Calculated Grand Total</span>
              <span className="font-headline font-bold text-base text-[#173B67]">
                {formatINR(computedSubtotal)}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <div className="space-y-1">
                <label className="text-[11px] font-semibold text-[#64748B]">Payment Status</label>
                <select
                  value={paymentStatus}
                  onChange={(e) => setPaymentStatus(e.target.value as BillPaymentStatus)}
                  className="w-full bg-white border border-[#DCE7F2] rounded-lg px-2.5 py-1.5 text-xs"
                >
                  <option value="Unpaid">Unpaid</option>
                  <option value="Partially Paid">Partially Paid</option>
                  <option value="Paid">Paid</option>
                </select>
              </div>

              {paymentStatus === "Partially Paid" && (
                <div className="space-y-1">
                  <label className="text-[11px] font-semibold text-[#64748B]">Amount Paid (₹)</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    required
                    value={amountPaid}
                    onChange={(e) => setAmountPaid(e.target.value)}
                    className="w-full bg-white border border-[#DCE7F2] rounded-lg px-2.5 py-1.5 text-xs"
                  />
                </div>
              )}

              {paymentStatus !== "Unpaid" && (
                <div className="space-y-1">
                  <label className="text-[11px] font-semibold text-[#64748B]">Payment Date</label>
                  <input
                    type="date"
                    required
                    value={paymentDate}
                    onChange={(e) => setPaymentDate(e.target.value)}
                    className="w-full bg-white border border-[#DCE7F2] rounded-lg px-2.5 py-1.5 text-xs"
                  />
                </div>
              )}
            </div>

            <div className="flex items-center justify-between text-[11px] pt-1 border-t border-[#DCE7F2]">
              <span className="text-[#64748B]">
                Amount Paid: <strong className="text-emerald-700">{formatINR(computedPaid)}</strong>
              </span>
              <span className="text-[#64748B]">
                Remaining Balance: <strong className="text-rose-700">{formatINR(computedBalance)}</strong>
              </span>
            </div>
          </div>

          {/* Private Invoice Upload */}
          <div className="space-y-1">
            <label className="font-semibold text-[#64748B]">
              Invoice Attachment (PDF or Image, max 10 MB)
            </label>
            <label className="flex items-center justify-between gap-2 bg-[#F5F9FE] border border-dashed border-[#2878C8]/50 rounded-xl px-3 py-2.5 cursor-pointer hover:bg-[#EAF3FC] transition">
              <div className="flex items-center gap-2 text-[#173B67] min-w-0">
                <Upload className="w-4 h-4 text-[#2878C8] shrink-0" />
                <span className="truncate">
                  {invoiceFile ? invoiceFile.name : "Choose invoice PDF, PNG, JPG, or WEBP..."}
                </span>
              </div>
              <input
                type="file"
                accept="application/pdf,image/png,image/jpeg,image/webp"
                className="hidden"
                onChange={(e) => setInvoiceFile(e.target.files?.[0] || null)}
              />
            </label>
          </div>

          <div className="space-y-1">
            <label className="font-semibold text-[#64748B]">Billing Notes</label>
            <textarea
              rows={2}
              value={billNotes}
              onChange={(e) => setBillNotes(e.target.value)}
              placeholder="Optional billing or insurance reference notes..."
              className="w-full bg-[#F5F9FE] border border-[#DCE7F2] rounded-xl px-3 py-2 text-[#172B45] focus:border-[#2878C8] focus:outline-none"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full bg-[#2878C8] hover:bg-[#173B67] text-white font-bold py-3 rounded-xl flex items-center justify-center gap-2 transition disabled:opacity-60"
          >
            <Receipt className="w-4 h-4" />
            <span>{submitting ? "Generating Bill..." : "Generate Medical Bill"}</span>
          </button>
        </form>
      </Modal>

      {/* Bill Detail & Payment Update Modal */}
      <Modal
        open={Boolean(selectedBill)}
        onClose={() => setSelectedBill(null)}
        title={selectedBill ? `Bill ${selectedBill.bill_number}` : "Bill Details"}
      >
        {selectedBill && (
          <div className="space-y-4 text-xs max-h-[78vh] overflow-y-auto pr-1">
            <div className="bg-[#F5F9FE] border border-[#DCE7F2] rounded-xl p-3 space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="font-bold text-[#172B45]">
                  {selectedBill.patient_name} ({selectedBill.medi_relay_id})
                </span>
                <span
                  className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full border ${statusBadgeClass(
                    selectedBill.payment_status
                  )}`}
                >
                  {selectedBill.payment_status}
                </span>
              </div>
              <p className="text-[11px] text-[#64748B]">
                {selectedBill.hospital_name} ({selectedBill.hospital_id}) • {selectedBill.bill_category} •{" "}
                {formatDate(selectedBill.bill_date)}
              </p>
              {selectedBill.notes && (
                <p className="text-[11px] text-[#173B67]">Notes: {selectedBill.notes}</p>
              )}
            </div>

            {/* Itemized Table */}
            <div className="border border-[#DCE7F2] rounded-xl overflow-hidden">
              <table className="w-full text-left border-collapse">
                <thead className="bg-[#EAF3FC] text-[#173B67] text-[10px] uppercase">
                  <tr>
                    <th className="px-3 py-2">Description</th>
                    <th className="px-2 py-2 text-right">Qty</th>
                    <th className="px-2 py-2 text-right">Unit</th>
                    <th className="px-3 py-2 text-right">Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#DCE7F2]">
                  {(selectedBill.items || []).map((it) => (
                    <tr key={it.id}>
                      <td className="px-3 py-2 text-[#172B45]">{it.description}</td>
                      <td className="px-2 py-2 text-right font-mono">{it.quantity}</td>
                      <td className="px-2 py-2 text-right font-mono">{formatINR(it.unit_price)}</td>
                      <td className="px-3 py-2 text-right font-mono font-bold">
                        {formatINR(it.line_total)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <div className="bg-[#F5F9FE] px-3 py-2.5 border-t border-[#DCE7F2] space-y-1 text-[11px]">
                <div className="flex justify-between">
                  <span className="text-[#64748B]">Grand Total</span>
                  <span className="font-bold text-[#172B45]">{formatINR(selectedBill.total_amount)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#64748B]">Amount Paid</span>
                  <span className="font-bold text-emerald-700">{formatINR(selectedBill.amount_paid)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#64748B]">Remaining Balance</span>
                  <span className="font-bold text-rose-700">{formatINR(selectedBill.balance_due)}</span>
                </div>
              </div>
            </div>

            {/* Private Invoice Attachments */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <h4 className="font-bold text-[#173B67]">Invoice Attachments</h4>
                <label className="inline-flex items-center gap-1 text-[11px] font-bold text-[#2878C8] hover:text-[#173B67] cursor-pointer">
                  <Upload className="w-3.5 h-3.5" />
                  <span>{uploadingAttachment ? "Uploading..." : "Attach File"}</span>
                  <input
                    type="file"
                    accept="application/pdf,image/png,image/jpeg,image/webp"
                    className="hidden"
                    disabled={uploadingAttachment}
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) handleAttachAdditionalInvoice(f);
                    }}
                  />
                </label>
              </div>
              {(selectedBill.attachments || []).length === 0 ? (
                <p className="text-[11px] text-[#64748B]">No invoice file attached yet.</p>
              ) : (
                <div className="space-y-1.5">
                  {selectedBill.attachments.map((att) => (
                    <div
                      key={att.id}
                      className="flex items-center justify-between gap-2 bg-[#F5F9FE] border border-[#DCE7F2] rounded-xl px-3 py-2"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <FileText className="w-4 h-4 text-[#2878C8] shrink-0" />
                        <span className="truncate font-medium text-[#172B45]">{att.file_name}</span>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => openInvoicePreview(selectedBill, att)}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-white border border-[#DCE7F2] text-[#2878C8] font-bold hover:bg-[#EAF3FC]"
                        >
                          <Eye className="w-3 h-3" /> View
                        </button>
                        <a
                          href={`/api/billing/${encodeURIComponent(selectedBill.id)}/invoice?portal=hospital&attachmentId=${encodeURIComponent(att.id)}&download=1`}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-[#2878C8] text-white font-bold hover:bg-[#173B67]"
                        >
                          <Download className="w-3 h-3" /> Download
                        </a>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Hospital Staff Payment Status Update */}
            <form
              onSubmit={handleUpdatePayment}
              className="border border-[#DCE7F2] rounded-xl p-3 space-y-2.5 bg-[#FFFFFF]"
            >
              <div className="flex items-center gap-1.5 font-bold text-[#173B67]">
                <CreditCard className="w-4 h-4 text-[#2878C8]" />
                <span>Update Official Payment Status</span>
              </div>

              {updateError && (
                <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-[11px]">
                  {updateError}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <div>
                  <label className="text-[10px] font-semibold text-[#64748B] block mb-1">Status</label>
                  <select
                    value={editStatus}
                    onChange={(e) => setEditStatus(e.target.value as BillPaymentStatus)}
                    className="w-full bg-[#F5F9FE] border border-[#DCE7F2] rounded-lg px-2.5 py-1.5 text-xs"
                  >
                    <option value="Unpaid">Unpaid</option>
                    <option value="Partially Paid">Partially Paid</option>
                    <option value="Paid">Paid</option>
                  </select>
                </div>

                {editStatus === "Partially Paid" && (
                  <div>
                    <label className="text-[10px] font-semibold text-[#64748B] block mb-1">
                      Total Amount Paid (₹)
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      min="0.01"
                      required
                      value={editAmountPaid}
                      onChange={(e) => setEditAmountPaid(e.target.value)}
                      className="w-full bg-[#F5F9FE] border border-[#DCE7F2] rounded-lg px-2.5 py-1.5 text-xs"
                    />
                  </div>
                )}

                {editStatus !== "Unpaid" && (
                  <div>
                    <label className="text-[10px] font-semibold text-[#64748B] block mb-1">
                      Payment Date
                    </label>
                    <input
                      type="date"
                      required
                      value={editPayDate}
                      onChange={(e) => setEditPayDate(e.target.value)}
                      className="w-full bg-[#F5F9FE] border border-[#DCE7F2] rounded-lg px-2.5 py-1.5 text-xs"
                    />
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <input
                  type="text"
                  value={editRef}
                  onChange={(e) => setEditRef(e.target.value)}
                  placeholder="Receipt / HMS Transaction Ref (optional)"
                  className="bg-[#F5F9FE] border border-[#DCE7F2] rounded-lg px-2.5 py-1.5 text-xs"
                />
                <input
                  type="text"
                  value={editNotes}
                  onChange={(e) => setEditNotes(e.target.value)}
                  placeholder="Verification note (optional)"
                  className="bg-[#F5F9FE] border border-[#DCE7F2] rounded-lg px-2.5 py-1.5 text-xs"
                />
              </div>

              <button
                type="submit"
                disabled={updatingPayment}
                className="w-full bg-[#173B67] hover:bg-[#2878C8] text-white font-bold py-2.5 rounded-xl text-xs transition disabled:opacity-50"
              >
                {updatingPayment ? "Saving Payment Record..." : "Save Payment Status & Notify Patient"}
              </button>
            </form>

            {/* Payment Audit Log */}
            {(selectedBill.payments || []).length > 0 && (
              <div className="space-y-1.5">
                <h4 className="font-bold text-[#64748B] text-[11px]">Payment Update Audit Log</h4>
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
        title={previewDoc?.title || "Invoice Preview"}
        documentUrl={previewDoc?.url || null}
        fileName={previewDoc?.fileName}
        date={previewDoc?.date}
        hospitalOrLabName={hospitalName}
      />
    </div>
  );
}

export default function HospitalBillingPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-[50vh] flex flex-col items-center justify-center">
          <Spinner className="w-8 h-8 text-[#2878C8]" />
          <p className="text-xs text-[#64748B] mt-2">Loading billing management...</p>
        </div>
      }
    >
      <HospitalBillingContent />
    </Suspense>
  );
}
