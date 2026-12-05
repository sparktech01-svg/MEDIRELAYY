import { NextRequest, NextResponse } from "next/server";
import { mapRpcFailureStatus, resolvePortalActor } from "@/lib/server/admission-auth";
import { recalculateDoctorQueue } from "@/lib/server/opd-predictor";

export const dynamic = "force-dynamic";

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const resolved = await resolvePortalActor("hospital");
  if (!resolved.ok) {
    return NextResponse.json({ ok: false, error: resolved.error }, { status: resolved.status });
  }

  const { actor } = resolved;
  const body = await req.json().catch(() => null);
  const newStatus = String(body?.queue_status || "").trim();

  if (!newStatus) {
    return NextResponse.json({ ok: false, error: "Queue status is required." }, { status: 400 });
  }

  const { data, error } = await actor.supabase.rpc("update_opd_registration_status", {
    p_registration_id: id,
    p_hospital_id: actor.actorId,
    p_new_status: newStatus,
  });

  if (error) {
    return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
  }

  const rpc = (data || {}) as {
    ok?: boolean;
    forbidden?: boolean;
    error?: string;
    registration?: { id: string; doctor_id: string; queue_date: string };
  };

  if (!rpc.ok || !rpc.registration) {
    return NextResponse.json(
      { ok: false, error: rpc.error || "Unable to update consultation status." },
      { status: mapRpcFailureStatus(rpc.error || "", rpc) }
    );
  }

  const prediction = await recalculateDoctorQueue({
    supabase: actor.supabase,
    doctorId: rpc.registration.doctor_id,
    queueDate: rpc.registration.queue_date,
    triggerReason: "status_change",
  });

  return NextResponse.json({
    ok: true,
    registration: rpc.registration,
    prediction,
  });
}
