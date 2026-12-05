import { NextRequest, NextResponse } from "next/server";
import { mapRpcFailureStatus, resolvePortalActor } from "@/lib/server/admission-auth";
import { recalculateDoctorQueue } from "@/lib/server/opd-predictor";

export const dynamic = "force-dynamic";

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ doctorId: string }> }
) {
  const { doctorId } = await context.params;
  const resolved = await resolvePortalActor("hospital");
  if (!resolved.ok) {
    return NextResponse.json({ ok: false, error: resolved.error }, { status: resolved.status });
  }

  const { actor } = resolved;
  const body = await req.json().catch(() => null);
  if (!body) {
    return NextResponse.json({ ok: false, error: "Invalid request payload." }, { status: 400 });
  }

  const availabilityStatus = String(body.availability_status || "available").trim().toLowerCase();
  const breakDurationMinutes = Math.max(Number(body.break_duration_minutes || 0), 0);
  const manualDelayMinutes = Math.max(Number(body.manual_delay_minutes || 0), 0);
  const note = body.status_note ? String(body.status_note).trim() : null;
  const staffName = body.staff_name ? String(body.staff_name).trim() : actor.displayName;

  const { data, error } = await actor.supabase.rpc("update_doctor_availability", {
    p_doctor_id: doctorId,
    p_hospital_id: actor.actorId,
    p_availability_status: availabilityStatus,
    p_break_duration_minutes: Math.round(breakDurationMinutes),
    p_manual_delay_minutes: Math.round(manualDelayMinutes),
    p_note: note,
    p_staff_name: staffName,
  });

  if (error) {
    return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
  }

  const rpc = (data || {}) as {
    ok?: boolean;
    forbidden?: boolean;
    error?: string;
    availability?: Record<string, unknown>;
  };

  if (!rpc.ok) {
    return NextResponse.json(
      { ok: false, error: rpc.error || "Unable to update doctor availability." },
      { status: mapRpcFailureStatus(rpc.error || "", rpc) }
    );
  }

  const eventKey = `${availabilityStatus}-${Math.round(breakDurationMinutes)}-${Math.round(manualDelayMinutes)}-${Math.floor(Date.now() / 60000)}`;
  const prediction = await recalculateDoctorQueue({
    supabase: actor.supabase,
    doctorId,
    queueDate: new Date().toISOString().slice(0, 10),
    triggerReason: "availability",
    eventKey,
  });

  return NextResponse.json({
    ok: true,
    availability: rpc.availability,
    prediction,
  });
}
