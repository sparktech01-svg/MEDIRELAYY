"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Bell, FileText, Pill, Calendar, MessageSquare, Receipt, Clock } from "lucide-react";
import { createClient } from "@/utils/supabase/client";
import { formatDateTime } from "@/lib/api";
import { Spinner, EmptyState, Badge } from "@/components/ui";

export default function HospitalNotificationsPage() {
  const supabase = createClient();
  const [items, setItems] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function load() {
      try {
        let hId = "HOSP-001";
        try {
          const stored = localStorage.getItem("medirelay_current_hospital");
          if (stored) {
            const parsed = JSON.parse(stored);
            if (parsed.hospital_id) hId = parsed.hospital_id.toUpperCase();
          }
        } catch {}

        const { data } = await supabase
          .from("notifications")
          .select("*")
          .order("created_at", { ascending: false })
          .limit(40);

        const scoped = (data || []).filter((n: any) => {
          if (n.target_role === "hospital") {
            return String(n.hospital_id || "").toUpperCase() === hId;
          }
          if (n.hospital_id && String(n.hospital_id).toUpperCase() !== hId) {
            return false;
          }
          return true;
        });
        setItems(scoped);
      } finally {
        setLoading(false);
      }
    }
    load();
  }, [supabase]);

  if (loading) {
    return (
      <div className="min-h-[50vh] flex flex-col items-center justify-center">
        <Spinner className="w-8 h-8 text-accent-600" />
        <p className="text-xs text-slate-500 mt-2">Loading facility notifications...</p>
      </div>
    );
  }

  return (
    <div className="space-y-6 max-w-3xl mx-auto">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Facility Activity &amp; Alerts</h1>
          <p className="text-xs text-slate-500">Live feed of patient admissions, clinical entries &amp; reminders</p>
        </div>
        <span className="text-xs font-mono font-bold bg-accent-50 text-accent-700 px-3 py-1 rounded-full border border-accent-200">
          Live Audit Feed
        </span>
      </div>

      {items.length === 0 ? (
        <EmptyState
          icon={<Bell className="w-8 h-8 text-slate-300" />}
          title="No alerts logged"
          description="Facility updates and encounter logs will appear here."
        />
      ) : (
        <div className="card p-5 divide-y divide-slate-100">
          {items.map((n) => (
            <div key={n.id} className="py-3.5 flex items-start gap-3">
              <div className="w-9 h-9 rounded-xl bg-accent-50 text-accent-700 flex items-center justify-center shrink-0 mt-0.5">
                {n.category === "admission_chat" ? (
                  <MessageSquare className="w-4 h-4" />
                ) : n.category === "billing" ? (
                  <Receipt className="w-4 h-4" />
                ) : n.category === "opd_queue" ? (
                  <Clock className="w-4 h-4" />
                ) : n.category === "prescription" ? (
                  <Pill className="w-4 h-4" />
                ) : n.category === "appointment" ? (
                  <Calendar className="w-4 h-4" />
                ) : (
                  <FileText className="w-4 h-4" />
                )}
              </div>
              <div className="flex-1 min-w-0 text-xs">
                <div className="flex items-center justify-between">
                  <h4 className="font-bold text-slate-900 truncate">{n.title}</h4>
                  <span className="text-[10px] text-slate-400 shrink-0">{formatDateTime(n.created_at)}</span>
                </div>
                <p className="text-slate-600 mt-0.5">{n.body}</p>
                <div className="mt-1 flex items-center gap-2 flex-wrap">
                  <span className="font-mono text-[10px] text-accent-700 font-semibold bg-slate-50 px-1.5 py-0.5 rounded">
                    Patient {n.medi_relay_id}
                  </span>
                  <Badge variant={n.is_urgent ? "error" : "default"}>
                    {n.is_urgent ? "Urgent Action" : n.category.replace("_", " ")}
                  </Badge>
                  {n.conversation_id && n.target_role === "hospital" && (
                    <Link
                      href={`/hospital/chat?conversation=${n.conversation_id}`}
                      className="text-[11px] font-bold text-[#2878C8] hover:underline"
                    >
                      Open Admission Chat →
                    </Link>
                  )}
                  {n.bill_id && (
                    <Link
                      href={`/hospital/billing?bill=${n.bill_id}`}
                      className="text-[11px] font-bold text-[#2878C8] hover:underline"
                    >
                      Open Bill →
                    </Link>
                  )}
                  {n.opd_registration_id && (
                    <Link
                      href="/hospital/opd"
                      className="text-[11px] font-bold text-[#2878C8] hover:underline"
                    >
                      Open OPD Queue →
                    </Link>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
