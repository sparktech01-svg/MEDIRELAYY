"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { fetchNotifications, markNotificationRead, markAllNotificationsRead, formatDateTime } from "@/lib/api";
import type { Notification } from "@/types";
import { Spinner } from "@/components/ui";

export default function NotificationsCenterPage() {
  const [items, setItems] = useState<Notification[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<string>("all");

  const loadNotifications = async () => {
    try {
      const mri = localStorage.getItem("medirelay_current_mri") || "MR-1001";
      const notifs = await fetchNotifications(mri);
      setItems(notifs);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadNotifications();
  }, []);

  const handleMarkRead = async (id: string) => {
    await markNotificationRead(id);
    setItems(items.map((n) => (n.id === id ? { ...n, is_read: true } : n)));
  };

  const handleMarkAllRead = async () => {
    const mri = localStorage.getItem("medirelay_current_mri") || "MR-1001";
    await markAllNotificationsRead(mri);
    setItems(items.map((n) => ({ ...n, is_read: true })));
  };

  const filtered = filter === "all" ? items : items.filter((n) => n.category === filter);

  if (loading) {
    return (
      <div className="min-h-[70vh] flex flex-col items-center justify-center p-6">
        <Spinner className="w-8 h-8 text-primary" />
        <p className="text-xs text-light-on-surface-variant mt-2 font-medium">Checking alerts...</p>
      </div>
    );
  }

  const categoryIcons: Record<string, string> = {
    medicine_reminder: "alarm",
    prescription: "pill",
    appointment: "calendar_today",
    lab_report: "biotech",
    medical_record: "vital_signs",
    admission_chat: "forum",
    billing: "receipt_long",
    opd_queue: "schedule",
  };

  return (
    <div className="px-4 sm:px-6 pt-5 pb-6 space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="font-headline font-bold text-xl text-light-on-surface leading-tight">Notifications Center</h1>
          <p className="text-xs text-light-on-surface-variant">Alerts &amp; Health Reminders</p>
        </div>
        {items.some((n) => !n.is_read) && (
          <button onClick={handleMarkAllRead} className="text-xs font-semibold text-primary hover:underline">
            Mark All Read
          </button>
        )}
      </div>

      {/* Category Filter Chips */}
      <div className="overflow-x-auto no-scrollbar flex items-center gap-2 pb-1">
        {[
          { key: "all", label: `All (${items.length})` },
          { key: "admission_chat", label: "Admission Chat" },
          { key: "billing", label: "Medical Bills" },
          { key: "opd_queue", label: "OPD Queue" },
          { key: "prescription", label: "Medicine Reminders" },
          { key: "appointment", label: "Appointments" },
          { key: "medical_record", label: "Medical Records" },
        ].map((f) => (
          <button
            key={f.key}
            onClick={() => setFilter(f.key)}
            className={`px-3.5 py-1.5 rounded-full text-xs whitespace-nowrap transition-all ${
              filter === f.key
                ? "bg-primary text-on-primary font-semibold shadow-sm"
                : "bg-light-surface text-light-on-surface-variant border border-light-outline/70 font-medium hover:border-primary"
            }`}
          >
            {f.label}
          </button>
        ))}
      </div>

      {/* Notifications List */}
      {filtered.length === 0 ? (
        <div className="bg-light-surface border border-light-outline/70 rounded-2xl p-8 text-center text-xs text-light-on-surface-variant">
          No notifications in this category.
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((item) => (
            <div
              key={item.id}
              onClick={() => !item.is_read && handleMarkRead(item.id)}
              className={`bg-light-surface border rounded-2xl p-4 shadow-sm flex items-start gap-3.5 transition-colors cursor-pointer ${
                !item.is_read ? "border-primary/40 bg-primary-container/20 ring-1 ring-primary/20" : "border-light-outline/70"
              }`}
            >
              <div
                className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                  item.category === "prescription"
                    ? "bg-secondary-container text-on-secondary-container"
                    : item.category === "appointment"
                    ? "bg-warning-container text-on-warning-container"
                    : "bg-primary-container text-primary"
                }`}
              >
                <span className="material-symbols-outlined text-[20px]">
                  {categoryIcons[item.category] || "notifications"}
                </span>
              </div>

              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between">
                  <h4 className="font-headline font-bold text-xs text-light-on-surface truncate">{item.title}</h4>
                  <span className="text-[10px] font-mono text-light-on-surface-variant shrink-0">
                    {formatDateTime(item.created_at)}
                  </span>
                </div>
                <p className="text-xs text-light-on-surface-variant mt-1 leading-relaxed">{item.body}</p>

                {item.is_urgent && (
                  <span className="inline-block mt-2 bg-error-container text-error text-[10px] font-bold px-2 py-0.5 rounded-full">
                    Urgent Clinical Follow-up
                  </span>
                )}
                {item.conversation_id && (
                  <div className="mt-2">
                    <Link
                      href={`/patient/chat?conversation=${item.conversation_id}`}
                      onClick={(e) => e.stopPropagation()}
                      className="inline-flex items-center gap-1 text-[11px] font-bold text-[#2878C8] hover:text-[#173B67] hover:underline"
                    >
                      <span>Open Admission Chat →</span>
                    </Link>
                  </div>
                )}
                {item.bill_id && (
                  <div className="mt-2">
                    <Link
                      href={`/patient/bills?bill=${item.bill_id}`}
                      onClick={(e) => e.stopPropagation()}
                      className="inline-flex items-center gap-1 text-[11px] font-bold text-[#2878C8] hover:text-[#173B67] hover:underline"
                    >
                      <span>View Medical Bill →</span>
                    </Link>
                  </div>
                )}
                {item.opd_registration_id && (
                  <div className="mt-2">
                    <Link
                      href="/patient/opd"
                      onClick={(e) => e.stopPropagation()}
                      className="inline-flex items-center gap-1 text-[11px] font-bold text-[#2878C8] hover:text-[#173B67] hover:underline"
                    >
                      <span>Track OPD Queue →</span>
                    </Link>
                  </div>
                )}
              </div>

              {!item.is_read && (
                <span className="w-2 h-2 rounded-full bg-primary mt-1 shrink-0" />
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
